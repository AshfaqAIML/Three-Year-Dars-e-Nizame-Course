import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { loadCurriculum, redactCurriculumNotes, redactProgressNotes } from "@/lib/curriculum";
import { ensureCurriculumV2 } from "@/lib/curriculum-migration";
import {
  CURRICULUM_FILE_PATH,
  PROGRESS_FILE_PATH,
  getGitHubConfig,
  getRepoJsonFile,
  getRepoJsonFileOrNull,
  isGitHubConfigured,
  mergeProgressIntoCurriculum,
  normalizeProgressFile,
} from "@/lib/github";
import type { BookProgress, CurriculumData } from "@/types/curriculum";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/curriculum
 * Reads live data/dars_e_nizami_curriculum.json from GitHub (with short edge cache
 * or local bundled fallback in dev) and merges user progress from data/progress.json.
 * Pass ?fresh=1 to bypass GitHub fetch cache immediately after an edit.
 *
 * Takrar notes are personal: they are only included when the request carries
 * a valid administrator session; anonymous readers receive them redacted (TD-02).
 */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const forceFresh = url.searchParams.get("fresh") === "1";

  const cacheHeaders: HeadersInit = forceFresh
    ? { "Cache-Control": "no-store" }
    : { "Cache-Control": "private, max-age=30, stale-while-revalidate=60" };

  const isAdmin = (await getAdminSession(request)) !== null;

  if (!isGitHubConfigured()) {
    const localCurriculum = isAdmin
      ? loadCurriculum()
      : redactCurriculumNotes(loadCurriculum());
    return NextResponse.json(
      {
        curriculum: localCurriculum,
        progress: {} as Record<string, BookProgress>,
        source: "local",
        branch: null,
        dataBranch: null,
        updatedAt: null,
      },
      { status: 200, headers: cacheHeaders }
    );
  }

  try {
    const config = getGitHubConfig();
    const curriculumRevalidate = forceFresh ? 0 : 60;

    const [curriculumResult, progressResult] = await Promise.all([
      getRepoJsonFile<CurriculumData>(CURRICULUM_FILE_PATH, {
        branch: config.branch,
        revalidateSeconds: curriculumRevalidate,
      }),
      getRepoJsonFileOrNull<unknown>(PROGRESS_FILE_PATH, {
        branch: config.dataBranch,
        revalidateSeconds: 0,
      }),
    ]);

    const normalizedProgress = progressResult
      ? normalizeProgressFile(progressResult.data)
      : { schema_version: "1.0", updated_at: null, books: {} };

    /* The remote file may still be schema v1 — normalize on read so every
       consumer (dashboard, admin, public API) always receives v2.0. */
    const curriculumV2 = ensureCurriculumV2(curriculumResult.data);

    const mergedCurriculum = mergeProgressIntoCurriculum(
      curriculumV2,
      normalizedProgress.books
    );

    return NextResponse.json(
      {
        curriculum: isAdmin ? mergedCurriculum : redactCurriculumNotes(mergedCurriculum),
        progress: isAdmin
          ? normalizedProgress.books
          : redactProgressNotes(normalizedProgress.books),
        source: "github",
        branch: config.branch,
        dataBranch: config.dataBranch,
        updatedAt: normalizedProgress.updated_at,
      },
      { status: 200, headers: cacheHeaders }
    );
  } catch {
    // Graceful fallback to local bundled syllabus if GitHub is unreachable in dev/outage
    const localCurriculum = isAdmin
      ? loadCurriculum()
      : redactCurriculumNotes(loadCurriculum());
    return NextResponse.json(
      {
        curriculum: localCurriculum,
        progress: {} as Record<string, BookProgress>,
        source: "local_fallback",
        branch: null,
        dataBranch: null,
        updatedAt: null,
        warning:
          "Loaded local syllabus fallback because GitHub could not be reached.",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }
}
