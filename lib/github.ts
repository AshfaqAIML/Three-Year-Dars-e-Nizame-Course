import type { BookProgress, CurriculumData } from "@/types/curriculum";

export const CURRICULUM_FILE_PATH = "data/dars_e_nizami_curriculum.json";
export const PROGRESS_FILE_PATH = "data/progress.json";
export const GITHUB_API_BASE = "https://api.github.com";

const GITHUB_API_VERSION = "2022-11-28";
const USER_AGENT = "dars-e-nizami-lms";
const VALID_OWNER_REPO = /^[a-zA-Z0-9._-]+$/;
const VALID_BRANCH = /^[a-zA-Z0-9._/-]+$/;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: false });

export interface GitHubConfig {
  owner: string;
  repo: string;
  /** Primary code & syllabus branch (default: "main") */
  branch: string;
  /** Branch storing mutable progress.json (defaults to GITHUB_BRANCH; recommended: "study-data") */
  dataBranch: string;
  token: string;
}

export interface RepoFileResult<T> {
  data: T;
  sha: string;
  branch: string;
}

export interface UpdateRepoFileResult<T> {
  data: T;
  /** New Git blob SHA of the updated file */
  sha: string;
  commitSha: string | null;
  commitUrl: string | null;
  branch: string;
  retriedOnConflict: boolean;
}

export interface GetRepoFileOptions {
  branch?: string;
  /** Next.js edge cache revalidate window in seconds; omit or set 0 for no-store */
  revalidateSeconds?: number;
}

export interface UpdateRepoFileOptions<T> {
  branch?: string;
  /**
   * Called if GitHub responds with 409 SHA conflict (or 422 on concurrent first creation).
   * Receives the freshly fetched remote JSON and returns the merged document to retry once.
   */
  mergeOnConflict?: (latestData: T) => T;
}

export interface ProgressFileData {
  schema_version: string;
  updated_at: string | null;
  books: Record<string, BookProgress>;
}

export class GitHubConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GitHubConfigError";
  }
}

export class GitHubApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "GitHubApiError";
    this.status = status;
  }
}

function assertServerOnly(): void {
  if (typeof window !== "undefined") {
    throw new Error("lib/github.ts must only be imported in server-side runtime code.");
  }
}

/**
 * Returns true if the core GitHub backend environment variables are present.
 * Useful in GET routes that gracefully fall back to local bundled JSON during dev.
 */
export function isGitHubConfigured(): boolean {
  assertServerOnly();
  return Boolean(
    process.env.GITHUB_OWNER?.trim() &&
      process.env.GITHUB_REPO?.trim() &&
      process.env.GITHUB_TOKEN?.trim()
  );
}

/**
 * Reads and validates server-side GitHub repository configuration.
 * Never expose GITHUB_TOKEN to client bundles.
 */
export function getGitHubConfig(): GitHubConfig {
  assertServerOnly();

  const owner = process.env.GITHUB_OWNER?.trim() ?? "";
  const repo = process.env.GITHUB_REPO?.trim() ?? "";
  const branch = process.env.GITHUB_BRANCH?.trim() || "main";
  const dataBranch = process.env.GITHUB_DATA_BRANCH?.trim() || branch;
  const token = process.env.GITHUB_TOKEN?.trim() ?? "";

  const missing: string[] = [];
  if (!owner) missing.push("GITHUB_OWNER");
  if (!repo) missing.push("GITHUB_REPO");
  if (!token) missing.push("GITHUB_TOKEN");

  if (missing.length > 0) {
    throw new GitHubConfigError(
      `Missing GitHub environment variable(s): ${missing.join(", ")}`
    );
  }

  if (!VALID_OWNER_REPO.test(owner) || !VALID_OWNER_REPO.test(repo)) {
    throw new GitHubConfigError(
      "GITHUB_OWNER or GITHUB_REPO contains invalid characters."
    );
  }

  if (!VALID_BRANCH.test(branch) || branch.includes("..")) {
    throw new GitHubConfigError("GITHUB_BRANCH contains invalid characters.");
  }

  if (!VALID_BRANCH.test(dataBranch) || dataBranch.includes("..")) {
    throw new GitHubConfigError(
      "GITHUB_DATA_BRANCH contains invalid characters."
    );
  }

  return { owner, repo, branch, dataBranch, token };
}

/**
 * Encodes any UTF-8 string (including Arabic & Urdu Unicode) to Base64 safely
 * without using Node Buffer or raw btoa(text).
 */
export function encodeUtf8ToBase64(text: string): string {
  const bytes = textEncoder.encode(text);
  const chunkSize = 8192;
  const parts: string[] = [];

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    let chunk = "";
    for (let j = 0; j < slice.length; j += 1) {
      const byte = slice[j];
      if (byte !== undefined) {
        chunk += String.fromCharCode(byte);
      }
    }
    parts.push(chunk);
  }

  return btoa(parts.join(""));
}

/**
 * Decodes Base64 returned by GitHub Contents API back into a UTF-8 string,
 * preserving multi-byte Arabic and Nastaliq Urdu characters.
 */
export function decodeBase64ToUtf8(base64Content: string): string {
  const sanitized = base64Content.replace(/\s+/g, "");
  const binary = atob(sanitized);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return textDecoder.decode(bytes);
}

function encodeRepoPath(filePath: string): string {
  const cleaned = filePath.trim().replace(/^\/+/, "");
  if (!cleaned || cleaned.includes("..") || cleaned.includes("\\")) {
    throw new Error("Invalid repository file path.");
  }
  return cleaned
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function encodeGitRefPath(branch: string): string {
  return branch
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function buildGitHubHeaders(token: string, hasJsonBody = false): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": GITHUB_API_VERSION,
    "User-Agent": USER_AGENT,
  };
  if (hasJsonBody) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
}

function buildContentsUrl(config: GitHubConfig, filePath: string): string {
  const encodedPath = encodeRepoPath(filePath);
  return `${GITHUB_API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${encodedPath}`;
}

async function readGitHubErrorMessage(response: Response): Promise<string> {
  try {
    const raw: unknown = await response.json();
    if (typeof raw === "object" && raw !== null) {
      const msg = (raw as Record<string, unknown>).message;
      if (typeof msg === "string" && msg.trim().length > 0) {
        // Strip accidental token echoes if any upstream proxy reflects headers
        return msg.trim().slice(0, 240);
      }
    }
  } catch {
    // Ignore JSON parsing failure on non-JSON error responses
  }
  return `GitHub API request failed with status ${response.status}.`;
}

/**
 * Ensures a dedicated data branch (such as "study-data") exists by creating it
 * from the primary branch HEAD commit if missing.
 */
export async function ensureBranchExists(
  targetBranch: string,
  config: GitHubConfig = getGitHubConfig()
): Promise<void> {
  const baseUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`;
  const checkResponse = await fetch(
    `${baseUrl}/git/ref/heads/${encodeGitRefPath(targetBranch)}`,
    {
      method: "GET",
      headers: buildGitHubHeaders(config.token),
      cache: "no-store",
    }
  );

  if (checkResponse.ok) return;
  if (checkResponse.status !== 404) {
    const message = await readGitHubErrorMessage(checkResponse);
    throw new GitHubApiError(message, checkResponse.status);
  }

  const baseRefResponse = await fetch(
    `${baseUrl}/git/ref/heads/${encodeGitRefPath(config.branch)}`,
    {
      method: "GET",
      headers: buildGitHubHeaders(config.token),
      cache: "no-store",
    }
  );

  if (!baseRefResponse.ok) {
    const message = await readGitHubErrorMessage(baseRefResponse);
    throw new GitHubApiError(
      `Could not read base branch "${config.branch}" to initialize "${targetBranch}": ${message}`,
      baseRefResponse.status
    );
  }

  const baseRefJson: unknown = await baseRefResponse.json();
  const baseSha =
    typeof baseRefJson === "object" &&
    baseRefJson !== null &&
    typeof (baseRefJson as Record<string, unknown>).object === "object" &&
    (baseRefJson as Record<string, unknown>).object !== null
      ? ((baseRefJson as { object: Record<string, unknown> }).object.sha as unknown)
      : null;

  if (typeof baseSha !== "string" || baseSha.length === 0) {
    throw new GitHubApiError(
      `Base branch "${config.branch}" did not return a valid commit SHA.`,
      500
    );
  }

  const createResponse = await fetch(`${baseUrl}/git/refs`, {
    method: "POST",
    headers: buildGitHubHeaders(config.token, true),
    body: JSON.stringify({
      ref: `refs/heads/${targetBranch}`,
      sha: baseSha,
    }),
  });

  // 422 means another concurrent request created the branch first
  if (!createResponse.ok && createResponse.status !== 422) {
    const message = await readGitHubErrorMessage(createResponse);
    throw new GitHubApiError(
      `Failed to create branch "${targetBranch}": ${message}`,
      createResponse.status
    );
  }
}

/**
 * Fetches and decodes a JSON file from the GitHub repository via Contents API.
 */
export async function getRepoJsonFile<T>(
  path: string,
  options: GetRepoFileOptions = {}
): Promise<RepoFileResult<T>> {
  const config = getGitHubConfig();
  const branch = options.branch ?? config.branch;
  const url = `${buildContentsUrl(config, path)}?ref=${encodeURIComponent(branch)}`;

  const fetchInit: RequestInit & { next?: { revalidate: number } } = {
    method: "GET",
    headers: buildGitHubHeaders(config.token),
  };

  if (options.revalidateSeconds && options.revalidateSeconds > 0) {
    fetchInit.next = { revalidate: options.revalidateSeconds };
  } else {
    fetchInit.cache = "no-store";
  }

  const response = await fetch(url, fetchInit);
  if (!response.ok) {
    const message = await readGitHubErrorMessage(response);
    throw new GitHubApiError(message, response.status);
  }

  const payload: unknown = await response.json();
  if (typeof payload !== "object" || payload === null) {
    throw new GitHubApiError("Unexpected GitHub Contents API response.", 502);
  }

  const record = payload as Record<string, unknown>;
  const sha = record.sha;
  const content = record.content;
  const encoding = record.encoding;

  if (typeof sha !== "string" || sha.length === 0) {
    throw new GitHubApiError("GitHub response did not include a file SHA.", 502);
  }

  if (encoding !== "base64" || typeof content !== "string") {
    throw new GitHubApiError(
      "File content is not base64-encoded (files over 1 MB require the Git Blobs API).",
      502
    );
  }

  let parsed: T;
  try {
    const decoded = decodeBase64ToUtf8(content);
    parsed = JSON.parse(decoded) as T;
  } catch {
    throw new GitHubApiError(`Failed to parse JSON in repository file "${path}".`, 502);
  }

  return { data: parsed, sha, branch };
}

/**
 * Same as getRepoJsonFile, except returns null when the file (or branch) returns 404.
 */
export async function getRepoJsonFileOrNull<T>(
  path: string,
  options: GetRepoFileOptions = {}
): Promise<RepoFileResult<T> | null> {
  try {
    return await getRepoJsonFile<T>(path, options);
  } catch (error) {
    if (error instanceof GitHubApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

interface GitHubPutResponse {
  content?: { sha?: unknown } | null;
  commit?: { sha?: unknown; html_url?: unknown } | null;
}

async function putRepoJsonOnce<T>(
  config: GitHubConfig,
  path: string,
  data: T,
  sha: string | null,
  commitMessage: string,
  branch: string
): Promise<Response> {
  const serialized = `${JSON.stringify(data, null, 2)}\n`;
  const bodyPayload: Record<string, string> = {
    message: commitMessage,
    content: encodeUtf8ToBase64(serialized),
    branch,
  };

  if (sha) {
    bodyPayload.sha = sha;
  }

  return fetch(buildContentsUrl(config, path), {
    method: "PUT",
    headers: buildGitHubHeaders(config.token, true),
    body: JSON.stringify(bodyPayload),
    cache: "no-store",
  });
}

function parsePutSuccess<T>(
  payload: unknown,
  data: T,
  branch: string,
  retriedOnConflict: boolean
): UpdateRepoFileResult<T> {
  const parsed =
    typeof payload === "object" && payload !== null
      ? (payload as GitHubPutResponse)
      : {};

  const newBlobSha =
    typeof parsed.content?.sha === "string" ? parsed.content.sha : "";
  const commitSha =
    typeof parsed.commit?.sha === "string" ? parsed.commit.sha : null;
  const commitUrl =
    typeof parsed.commit?.html_url === "string" ? parsed.commit.html_url : null;

  return {
    data,
    sha: newBlobSha,
    commitSha,
    commitUrl,
    branch,
    retriedOnConflict,
  };
}

/**
 * Commits an updated JSON file to GitHub with UTF-8-safe Base64 encoding and
 * automatic 409 SHA conflict retry (re-fetches latest SHA, merges targeted update, retries once).
 * Also auto-initializes a dedicated data branch (e.g. "study-data") on first write.
 */
export async function updateRepoJsonFile<T>(
  path: string,
  data: T,
  sha: string | null,
  commitMessage: string,
  options: UpdateRepoFileOptions<T> = {}
): Promise<UpdateRepoFileResult<T>> {
  const config = getGitHubConfig();
  const branch = options.branch ?? config.branch;
  const safeMessage = commitMessage.replace(/[\r\n]+/g, " ").trim().slice(0, 200);
  const effectiveMessage = safeMessage || `chore(data): update ${path}`;

  let response = await putRepoJsonOnce(
    config,
    path,
    data,
    sha,
    effectiveMessage,
    branch
  );

  // If writing to a dedicated data branch (e.g. "study-data") that does not exist yet
  if (response.status === 404 && branch !== config.branch) {
    const errText = await readGitHubErrorMessage(response);
    if (/branch/i.test(errText) || /not found/i.test(errText)) {
      await ensureBranchExists(branch, config);
      response = await putRepoJsonOnce(
        config,
        path,
        data,
        sha,
        effectiveMessage,
        branch
      );
    } else {
      throw new GitHubApiError(errText, 404);
    }
  }

  // Handle 409 SHA mismatch OR 422 when creating a file that another request created first
  const shouldRetryConflict =
    response.status === 409 || (response.status === 422 && sha === null);

  if (shouldRetryConflict) {
    const latest = await getRepoJsonFile<T>(path, {
      branch,
      revalidateSeconds: 0,
    });
    const mergedData = options.mergeOnConflict
      ? options.mergeOnConflict(latest.data)
      : data;

    const retryResponse = await putRepoJsonOnce(
      config,
      path,
      mergedData,
      latest.sha,
      effectiveMessage,
      branch
    );

    if (!retryResponse.ok) {
      const retryError = await readGitHubErrorMessage(retryResponse);
      throw new GitHubApiError(retryError, retryResponse.status);
    }

    const retryJson: unknown = await retryResponse.json();
    return parsePutSuccess(retryJson, mergedData, branch, true);
  }

  if (!response.ok) {
    const errorMessage = await readGitHubErrorMessage(response);
    throw new GitHubApiError(errorMessage, response.status);
  }

  const responseJson: unknown = await response.json();
  return parsePutSuccess(responseJson, data, branch, false);
}

/**
 * Normalizes data/progress.json whether stored in the versioned envelope format
 * ({ schema_version, updated_at, books: {...} }) or as a flat Record<bookId, BookProgress>.
 */
export function normalizeProgressFile(raw: unknown): ProgressFileData {
  if (typeof raw !== "object" || raw === null) {
    return { schema_version: "1.0", updated_at: null, books: {} };
  }

  const record = raw as Record<string, unknown>;
  if (typeof record.books === "object" && record.books !== null && !Array.isArray(record.books)) {
    return {
      schema_version:
        typeof record.schema_version === "string" ? record.schema_version : "1.0",
      updated_at: typeof record.updated_at === "string" ? record.updated_at : null,
      books: record.books as Record<string, BookProgress>,
    };
  }

  // Backward-compatible fallback for flat { [bookId]: BookProgress } files
  const flatBooks: Record<string, BookProgress> = {};
  for (const [key, value] of Object.entries(record)) {
    if (
      key !== "schema_version" &&
      key !== "updated_at" &&
      typeof value === "object" &&
      value !== null &&
      "status" in value
    ) {
      flatBooks[key] = value as BookProgress;
    }
  }

  return { schema_version: "1.0", updated_at: null, books: flatBooks };
}

/**
 * Immutably merges user progress records from data/progress.json into a CurriculumData tree.
 */
export function mergeProgressIntoCurriculum(
  curriculum: CurriculumData,
  progressMap: Record<string, BookProgress>
): CurriculumData {
  if (Object.keys(progressMap).length === 0) return curriculum;

  return {
    ...curriculum,
    years: curriculum.years.map((yearItem) => ({
      ...yearItem,
      semesters: yearItem.semesters.map((semesterItem) => ({
        ...semesterItem,
        books: semesterItem.books.map((book) => {
          const override = progressMap[book.id];
          if (!override) return book;
          return {
            ...book,
            progress: override,
          };
        }),
      })),
    })),
  };
}
