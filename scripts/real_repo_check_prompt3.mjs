#!/usr/bin/env node
/**
 * Real-repo engine verification for Prompt 3 (run against the server that has
 * real GITHUB_* credentials): reads /api/curriculum, performs an authenticated
 * PATCH /api/progress round-trip, then re-reads /api/progress.
 *
 * Usage: node scripts/real_repo_check_prompt3.mjs [baseUrl]
 */
const BASE = (process.argv[2] ?? "http://localhost:3113").replace(/\/+$/, "");
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "test-admin-password-2026";

function summarizeCurriculum(j) {
  const years = j.curriculum?.years ?? [];
  const books = years.reduce(
    (sum, y) => sum + y.semesters.reduce((i, s) => i + s.books.length, 0),
    0
  );
  return {
    source: j.source,
    branch: j.branch,
    dataBranch: j.dataBranch,
    schema: j.curriculum?.["$schema_version"],
    totalBooks: books,
    progressKeys: Object.keys(j.progress ?? {}).length,
    warning: j.warning ?? null,
  };
}

async function main() {
  /* 1. Read the live curriculum from the real repository. */
  const curriculumRes = await fetch(`${BASE}/api/curriculum`);
  const curriculumJson = await curriculumRes.json();
  const summary = summarizeCurriculum(curriculumJson);
  console.log("GET /api/curriculum →", JSON.stringify(summary, null, 1));
  if (summary.source !== "github" || summary.totalBooks !== 35) {
    console.error("FAILED: expected source=github with 35 books");
    process.exit(1);
  }

  /* 2. Login and perform a real progress PATCH on the temp data branch. */
  const loginRes = await fetch(`${BASE}/api/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  const sessionCookie = loginRes.headers.get("set-cookie")?.split(";")[0];
  if (loginRes.status !== 200 || !sessionCookie) {
    console.error("FAILED: login", loginRes.status);
    process.exit(1);
  }

  const patchRes = await fetch(`${BASE}/api/progress`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie: sessionCookie },
    body: JSON.stringify({
      bookId: "smoke-test-book",
      progress: {
        status: "in_progress",
        current_page: 7,
        percent_complete: 7,
        completed_lessons: 1,
        notes: "engine verification write — safe to delete",
      },
    }),
  });
  const patchJson = await patchRes.json();
  console.log(
    "PATCH /api/progress →",
    JSON.stringify(
      {
        status: patchRes.status,
        saved: patchJson.saved,
        branch: patchJson.branch,
        commitSha: patchJson.commitSha,
        retriedOnConflict: patchJson.retriedOnConflict,
      },
      null,
      1
    )
  );
  if (patchRes.status !== 200 || !patchJson.saved || !patchJson.commitSha) {
    console.error("FAILED: progress write did not produce a commit");
    process.exit(1);
  }

  /* 3. Read progress back — must contain the book just written. */
  const progressRes = await fetch(`${BASE}/api/progress`);
  const progressJson = await progressRes.json();
  const stored = progressJson.books?.["smoke-test-book"];
  console.log(
    "GET /api/progress →",
    JSON.stringify(
      {
        status: progressRes.status,
        configured: progressJson.configured,
        exists: progressJson.exists,
        branch: progressJson.branch,
        storedBook: stored
          ? {
              status: stored.status,
              current_page: stored.current_page,
              notes: stored.notes,
            }
          : null,
      },
      null,
      1
    )
  );
  if (!stored || stored.current_page !== 7) {
    console.error("FAILED: written progress entry not returned by GET");
    process.exit(1);
  }

  console.log("\nREAL-REPO ENGINE VERIFICATION PASSED");
}

main().catch((error) => {
  console.error("RUNNER ERROR:", error);
  process.exit(1);
});
