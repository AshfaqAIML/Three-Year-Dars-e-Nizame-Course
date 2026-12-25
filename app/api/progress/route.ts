import { NextResponse } from "next/server";
import { getAdminSession, requireAdminSession } from "@/lib/auth";
import { redactProgressNotes } from "@/lib/curriculum";
import {
  GitHubApiError,
  GitHubConfigError,
  PROGRESS_FILE_PATH,
  getGitHubConfig,
  getRepoJsonFileOrNull,
  isGitHubConfigured,
  normalizeProgressFile,
  updateRepoJsonFile,
  type ProgressFileData,
} from "@/lib/github";
import type { BookProgress, ProgressStatus } from "@/types/curriculum";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const VALID_BOOK_ID = /^[a-zA-Z0-9_-]{1,120}$/;
const MAX_BATCH_SIZE = 50;
const MAX_NOTES_LENGTH = 100000;

const VALID_STATUSES: ReadonlySet<string> = new Set<ProgressStatus>([
  "not_started",
  "in_progress",
  "revision",
  "completed",
]);

const DEFAULT_BOOK_PROGRESS: BookProgress = {
  status: "not_started",
  percent_complete: 0,
  current_page: 0,
  completed_lessons: 0,
  last_studied_at: null,
  notes: "",
};

interface NormalizedProgressUpdate {
  bookId: string;
  patch: Partial<BookProgress>;
}

function validateSingleProgressEntry(
  raw: unknown,
  label: string
):
  | { ok: true; value: NormalizedProgressUpdate }
  | { ok: false; error: string } {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, error: `${label} must be an object.` };
  }

  const record = raw as Record<string, unknown>;
  const bookId = typeof record.bookId === "string" ? record.bookId.trim() : "";
  if (!VALID_BOOK_ID.test(bookId)) {
    return { ok: false, error: `Invalid or missing ${label}.bookId.` };
  }

  // Accept either flat fields ({ bookId, status, ... }) or nested ({ bookId, progress: { ... } })
  const source =
    typeof record.progress === "object" && record.progress !== null
      ? (record.progress as Record<string, unknown>)
      : record;

  const patch: Partial<BookProgress> = {};

  if ("status" in source && source.status !== undefined) {
    if (typeof source.status !== "string" || !VALID_STATUSES.has(source.status)) {
      return {
        ok: false,
        error: `${label}.status must be one of not_started, in_progress, revision, or completed.`,
      };
    }
    patch.status = source.status as ProgressStatus;
  }

  if ("percent_complete" in source && source.percent_complete !== undefined) {
    if (
      typeof source.percent_complete !== "number" ||
      !Number.isFinite(source.percent_complete)
    ) {
      return {
        ok: false,
        error: `${label}.percent_complete must be a finite number.`,
      };
    }
    patch.percent_complete = Math.min(
      100,
      Math.max(0, Math.round(source.percent_complete))
    );
  }

  if ("current_page" in source && source.current_page !== undefined) {
    if (
      typeof source.current_page !== "number" ||
      !Number.isFinite(source.current_page) ||
      source.current_page < 0
    ) {
      return {
        ok: false,
        error: `${label}.current_page must be a non-negative number.`,
      };
    }
    patch.current_page = Math.floor(source.current_page);
  }

  if ("completed_lessons" in source && source.completed_lessons !== undefined) {
    if (
      typeof source.completed_lessons !== "number" ||
      !Number.isFinite(source.completed_lessons) ||
      source.completed_lessons < 0
    ) {
      return {
        ok: false,
        error: `${label}.completed_lessons must be a non-negative number.`,
      };
    }
    patch.completed_lessons = Math.floor(source.completed_lessons);
  }

  if ("last_studied_at" in source && source.last_studied_at !== undefined) {
    if (source.last_studied_at === null) {
      patch.last_studied_at = null;
    } else if (typeof source.last_studied_at === "string") {
      const trimmed = source.last_studied_at.trim();
      if (trimmed.length === 0) {
        patch.last_studied_at = null;
      } else if (Number.isNaN(Date.parse(trimmed))) {
        return {
          ok: false,
          error: `${label}.last_studied_at must be a valid ISO date string or null.`,
        };
      } else {
        patch.last_studied_at = trimmed;
      }
    } else {
      return {
        ok: false,
        error: `${label}.last_studied_at must be a string or null.`,
      };
    }
  }

  if ("notes" in source && source.notes !== undefined) {
    if (typeof source.notes !== "string") {
      return { ok: false, error: `${label}.notes must be a string.` };
    }
    if (source.notes.length > MAX_NOTES_LENGTH) {
      return {
        ok: false,
        error: `${label}.notes exceeds maximum length of ${MAX_NOTES_LENGTH} characters.`,
      };
    }
    patch.notes = source.notes;
  }

  if (Object.keys(patch).length === 0) {
    return {
      ok: false,
      error: `${label} must include at least one progress field to update.`,
    };
  }

  return { ok: true, value: { bookId, patch } };
}

function parsePatchPayload(raw: unknown):
  | { ok: true; updates: NormalizedProgressUpdate[] }
  | { ok: false; error: string } {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const record = raw as Record<string, unknown>;

  if (Array.isArray(record.updates)) {
    if (record.updates.length === 0) {
      return { ok: false, error: "updates array must not be empty." };
    }
    if (record.updates.length > MAX_BATCH_SIZE) {
      return {
        ok: false,
        error: `Cannot sync more than ${MAX_BATCH_SIZE} books in a single request.`,
      };
    }

    const updates: NormalizedProgressUpdate[] = [];
    for (let i = 0; i < record.updates.length; i += 1) {
      const result = validateSingleProgressEntry(
        record.updates[i],
        `updates[${i}]`
      );
      if (!result.ok) return result;
      updates.push(result.value);
    }
    return { ok: true, updates };
  }

  const single = validateSingleProgressEntry(raw, "request");
  if (!single.ok) return single;
  return { ok: true, updates: [single.value] };
}

function applyProgressUpdates(
  currentFile: ProgressFileData,
  updates: readonly NormalizedProgressUpdate[],
  nowIso: string
): { nextFile: ProgressFileData; updatedBooks: Record<string, BookProgress> } {
  const nextBooks: Record<string, BookProgress> = { ...currentFile.books };
  const updatedBooks: Record<string, BookProgress> = {};

  for (const item of updates) {
    const existing = nextBooks[item.bookId] ?? DEFAULT_BOOK_PROGRESS;
    const merged: BookProgress = {
      ...existing,
      ...item.patch,
      last_studied_at: item.patch.last_studied_at ?? nowIso,
    };
    nextBooks[item.bookId] = merged;
    updatedBooks[item.bookId] = merged;
  }

  return {
    nextFile: {
      schema_version: currentFile.schema_version || "1.0",
      updated_at: nowIso,
      books: nextBooks,
    },
    updatedBooks,
  };
}

/**
 * GET /api/progress
 * Reads mutable user progress from data/progress.json on GITHUB_DATA_BRANCH.
 * Gracefully handles missing data/progress.json and unconfigured local dev environments.
 *
 * Takrar notes are personal: only an administrator session receives them;
 * anonymous readers get every book's notes field redacted (TD-02).
 */
export async function GET(request: Request): Promise<NextResponse> {
  const isAdmin = (await getAdminSession(request)) !== null;

  if (!isGitHubConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        exists: false,
        branch: null,
        updatedAt: null,
        books: {} as Record<string, BookProgress>,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const config = getGitHubConfig();
    const file = await getRepoJsonFileOrNull<unknown>(PROGRESS_FILE_PATH, {
      branch: config.dataBranch,
      revalidateSeconds: 0,
    });

    if (!file) {
      return NextResponse.json(
        {
          configured: true,
          exists: false,
          branch: config.dataBranch,
          updatedAt: null,
          books: {} as Record<string, BookProgress>,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const normalized = normalizeProgressFile(file.data);
    return NextResponse.json(
      {
        configured: true,
        exists: true,
        branch: config.dataBranch,
        updatedAt: normalized.updated_at,
        books: isAdmin ? normalized.books : redactProgressNotes(normalized.books),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    if (error instanceof GitHubApiError) {
      const status = error.status >= 400 && error.status < 600 ? error.status : 502;
      return NextResponse.json(
        { error: `Failed to read study progress from GitHub: ${error.message}` },
        { status, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { error: "Failed to load study progress." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * PATCH /api/progress (Admin Protected)
 * Updates one or more book progress entries in data/progress.json on GITHUB_DATA_BRANCH
 * (set GITHUB_DATA_BRANCH=study-data to avoid triggering Vercel production rebuilds on
 * every page turn). Automatically initializes the branch and data/progress.json on
 * first write, and retries once on 409 SHA conflicts with conflict-safe merging.
 */
export async function PATCH(request: Request): Promise<NextResponse> {
  const auth = await requireAdminSession(request);
  if (!auth.ok) return auth.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = parsePatchPayload(rawBody);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const config = getGitHubConfig();
    const nowIso = new Date().toISOString();

    const existingFile = await getRepoJsonFileOrNull<unknown>(PROGRESS_FILE_PATH, {
      branch: config.dataBranch,
      revalidateSeconds: 0,
    });

    const currentProgressData = existingFile
      ? normalizeProgressFile(existingFile.data)
      : { schema_version: "1.0", updated_at: null, books: {} };

    const initialApply = applyProgressUpdates(
      currentProgressData,
      parsed.updates,
      nowIso
    );
    let finalUpdatedBooks = initialApply.updatedBooks;

    const firstBookId = parsed.updates[0]?.bookId ?? "books";
    const commitMessage =
      parsed.updates.length === 1
        ? `chore(progress): sync ${firstBookId}`
        : `chore(progress): sync ${parsed.updates.length} books`;

    const result = await updateRepoJsonFile<ProgressFileData>(
      PROGRESS_FILE_PATH,
      initialApply.nextFile,
      existingFile?.sha ?? null,
      commitMessage,
      {
        branch: config.dataBranch,
        mergeOnConflict: (latestRaw) => {
          const latestNormalized = normalizeProgressFile(latestRaw);
          const reapplied = applyProgressUpdates(
            latestNormalized,
            parsed.updates,
            nowIso
          );
          finalUpdatedBooks = reapplied.updatedBooks;
          return reapplied.nextFile;
        },
      }
    );

    return NextResponse.json(
      {
        saved: true,
        branch: result.branch,
        commitSha: result.commitSha,
        updatedBooks: finalUpdatedBooks,
        syncedAt: nowIso,
        retriedOnConflict: result.retriedOnConflict,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    if (error instanceof GitHubConfigError) {
      return NextResponse.json(
        { error: error.message },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }
    if (error instanceof GitHubApiError) {
      const status = error.status >= 400 && error.status < 600 ? error.status : 502;
      return NextResponse.json(
        { error: `GitHub progress sync failed: ${error.message}` },
        { status, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { error: "Failed to sync study progress to GitHub." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
