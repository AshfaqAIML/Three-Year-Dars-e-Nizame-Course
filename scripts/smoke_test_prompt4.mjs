/**
 * Runtime smoke tests for the Prompt 4 pages, run against a production
 * `next start` server.
 *
 * The dashboard ("/") is a client component behind a Suspense boundary
 * (useSearchParams), so the server ships the AppShell + skeleton + the full
 * serialized curriculum payload; the interactive DOM is verified separately by
 * scripts/browser_check_prompt4.sh (agent-browser). The /library page is fully
 * server-rendered and asserted here end-to-end.
 *
 * Usage: BASE_URL=http://localhost:3000 node scripts/smoke_test_prompt4.mjs
 */
const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");

let passed = 0;
let failed = 0;

function report(ok, name, detail) {
  if (ok) {
    passed += 1;
    console.log(`ok   ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function countOccurrences(haystack, needle) {
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

async function main() {
  console.log(`Smoke-testing Prompt 4 pages on ${BASE}\n`);

  /* ---------------- Dashboard (/) — SSR shell + payload ---------------- */
  const home = await fetch(`${BASE}/`, { cache: "no-store" });
  const homeHtml = await home.text();
  report(home.status === 200, "GET / returns 200");

  report(
    homeHtml.includes("aria-busy") && homeHtml.includes("animate-pulse"),
    "dashboard Suspense skeleton is server-rendered (CSR bailout boundary)"
  );
  report(
    homeHtml.includes("Search books") &&
      homeHtml.includes("Open navigation menu"),
    "AppShell (TopBar/sidebar triggers) is server-rendered"
  );

  // The RSC flight payload must carry the full curriculum to hydrate the dashboard
  const payloadBooks = countOccurrences(homeHtml, "arabic_matn_pdf");
  report(
    payloadBooks >= 35,
    `serialized curriculum payload ships all 35 books (${payloadBooks} book resource objects)`
  );
  report(
    homeHtml.includes("y1-s1-sarf-nisab") &&
      homeHtml.includes("sources_directory"),
    "payload includes book IDs and the sources directory"
  );
  report(
    homeHtml.includes("3-Year Intensive Dars-e-Nizami"),
    "program title is present (TopBar metadata / payload)"
  );

  const yearFiltered = await fetch(`${BASE}/?year=2`, { cache: "no-store" });
  report(yearFiltered.status === 200, "GET /?year=2 renders (dynamic route)");

  /* ---------------- Library (/library) — fully server-rendered ---------------- */
  const library = await fetch(`${BASE}/library`, { cache: "no-store" });
  const libraryHtml = await library.text();
  report(library.status === 200, "GET /library returns 200");
  report(
    libraryHtml.includes("Resource Library &amp; Weekly Schedule") ||
      libraryHtml.includes("Resource Library & Weekly Schedule"),
    "library page heading renders"
  );
  report(
    libraryHtml.includes("Free Hanafi-Barelvi PDF Libraries"),
    "sources directory section renders"
  );
  report(
    libraryHtml.includes("Dawat-e-Islami") &&
      libraryHtml.includes("Kanz-ul-Madaris") &&
      libraryHtml.includes("Tanzeem-ul-Madaris"),
    "all canonical source libraries are listed"
  );
  report(
    countOccurrences(libraryHtml, "Open Library") >= 4,
    "all four source cards expose open-library links"
  );
  report(
    libraryHtml.includes("3-Year Fann vs. Maqsad Progression"),
    "fann/maqsad progression strip renders"
  );
  report(
    libraryHtml.includes("Weekly 15–18 Hour Study") &&
      libraryHtml.includes("Day 7") &&
      libraryHtml.includes("Takrar"),
    "weekly schedule + Day 7 Takrar methodology render"
  );
  report(
    countOccurrences(libraryHtml, "Block 1:") >= 7 &&
      countOccurrences(libraryHtml, "Block 2:") >= 7,
    "all seven day cards render with both study blocks"
  );
  report(
    libraryHtml.includes("Downloadable JSON Snapshots"),
    "backup export card renders"
  );
  report(
    libraryHtml.includes("Export Syllabus JSON") &&
      libraryHtml.includes("Full Backup (Syllabus + Progress)") &&
      libraryHtml.includes("Progress Only (progress.json)") &&
      libraryHtml.includes("Copy Progress JSON"),
    "all four backup export actions render"
  );
  report(
    libraryHtml.includes("Back to Curriculum Dashboard"),
    "back-link to the dashboard renders"
  );
  report(
    libraryHtml.includes("<title>Resource Library &amp; Study Schedule |") ||
      libraryHtml.includes("<title>Resource Library & Study Schedule |"),
    "library page metadata title is set (with the layout title template)"
  );

  /* ---------------- Regression: Prompt 3 API still healthy ---------------- */
  const progressApi = await fetch(`${BASE}/api/progress`, { cache: "no-store" });
  const progressJson = await progressApi.json().catch(() => null);
  report(
    progressApi.status === 200 && progressJson?.configured === false,
    "GET /api/progress still reports unconfigured local mode"
  );

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error("SMOKE TEST RUNNER ERROR:", error);
  process.exit(1);
});
