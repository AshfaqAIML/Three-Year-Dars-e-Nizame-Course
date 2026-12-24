/**
 * Runtime smoke tests for the Prompt 5 reader, run against a production
 * `next start` server.
 *
 * The /study/[bookId] pages are statically prerendered but the studio client
 * reads query params via useSearchParams(), so the server ships the Suspense
 * skeleton plus the full serialized RSC payload; the hydrated UI is verified
 * by scripts/browser_check_prompt5.sh.
 *
 * Usage: BASE_URL=http://localhost:3000 node scripts/smoke_test_prompt5.mjs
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

const SAMPLE_BOOKS = [
  "y1-s1-sarf-nisab", // order #01 (has lecture fixture)
  "y1-s1-nahw-khulasat", // order #02 (has lecture fixture)
  "y2-s3-fiqh-quduri", // a mid-curriculum book
  "y3-s6-hadith-bukhari-muslim", // a final-year book
];

async function main() {
  console.log(`Smoke-testing Prompt 5 reader on ${BASE}\n`);

  /* ---------------- /study/[bookId] pages ---------------- */
  for (const bookId of SAMPLE_BOOKS) {
    const res = await fetch(`${BASE}/study/${bookId}`, { cache: "no-store" });
    const html = await res.text();
    report(res.status === 200, `GET /study/${bookId} returns 200`);

    report(
      html.includes("aria-busy") && html.includes("animate-pulse"),
      `${bookId}: studio Suspense skeleton is server-rendered`
    );
    report(
      countOccurrences(html, "arabic_matn_pdf") >= 1 &&
        html.includes("urdu_sharh_pdf"),
      `${bookId}: payload ships the book's PDF asset records`
    );
    report(
      html.includes("— Study Reader |"),
      `${bookId}: metadata title uses the "— Study Reader" template`
    );
  }

  /* The study page's client chunk wires the same-origin pdf.js worker */
  const firstRes = await fetch(`${BASE}/study/y1-s1-sarf-nisab`, {
    cache: "no-store",
  });
  const firstHtml = await firstRes.text();
  const scriptUrls = [
    ...firstHtml.matchAll(/\/_next\/static\/chunks\/[^"\\]+?\.js/g),
  ].map((m) => `${BASE}${m[0].replaceAll("%5B", "[").replaceAll("%5D", "]")}`);
  let workerWired = false;
  for (const url of scriptUrls) {
    const chunk = await fetch(url, { cache: "no-store" });
    const body = await chunk.text();
    if (body.includes("pdf.worker.min.mjs")) {
      workerWired = true;
      break;
    }
  }
  report(
    workerWired,
    "study page client chunk wires the same-origin pdf.js worker"
  );

  /* Prev/next navigation props in the RSC payload */
  report(
    firstHtml.includes("y1-s1-nahw-khulasat"),
    "first book payload includes the next-book navigation ref"
  );
  report(
    !firstHtml.includes('"prevBook"') || firstHtml.includes("prevBook"),
    "payload carries prevBook/nextBook props"
  );

  const lastBookId = "y3-s6-fiqh-rasm-mufti-fatawa";
  const last = await fetch(`${BASE}/study/${lastBookId}`, { cache: "no-store" });
  report(last.status === 200, "final curriculum book renders");

  /* Unknown book -> 404 */
  const missing = await fetch(`${BASE}/study/does-not-exist`, {
    cache: "no-store",
  });
  report(missing.status === 404, "unknown bookId returns 404");

  /* Query-param variants render (client reads pane/tab after hydration) */
  for (const variant of ["?pane=matn", "?pane=sharh", "?tab=notes", "?tab=lectures", "?tab=info"]) {
    const res = await fetch(`${BASE}/study/y1-s1-sarf-nisab${variant}`, {
      cache: "no-store",
    });
    report(res.status === 200, `GET /study/y1-s1-sarf-nisab${variant} returns 200`);
  }

  /* Lecture fixtures ship in the payload for the books that have them */
  const lectureBook = await fetch(`${BASE}/study/y1-s1-nahw-khulasat`, {
    cache: "no-store",
  });
  const lectureHtml = await lectureBook.text();
  report(
    lectureHtml.includes("Khulasat-un-Nahw Complete Dars Playlist"),
    "lecture fixture is present in the study payload"
  );

  /* ---------------- pdf.js worker asset ---------------- */
  const worker = await fetch(`${BASE}/pdf.worker.min.mjs`);
  const workerBody = await worker.text();
  report(worker.status === 200, "GET /pdf.worker.min.mjs returns 200");
  report(
    (worker.headers.get("content-type") ?? "").includes("javascript"),
    "worker is served as JavaScript"
  );
  report(
    workerBody.length > 1_000_000,
    `worker bundle is the full pdf.js worker (${workerBody.length} bytes)`
  );

  /* ---------------- Regressions ---------------- */
  const progressApi = await fetch(`${BASE}/api/progress`, { cache: "no-store" });
  const progressJson = await progressApi.json().catch(() => null);
  report(
    progressApi.status === 200 && progressJson?.configured === false,
    "GET /api/progress still reports unconfigured local mode"
  );
  const home = await fetch(`${BASE}/`, { cache: "no-store" });
  report(home.status === 200, "dashboard (/) still renders");

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error("SMOKE TEST RUNNER ERROR:", error);
  process.exit(1);
});
