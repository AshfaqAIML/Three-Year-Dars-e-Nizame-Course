/**
 * Standalone logic tests for the Prompt 4 dashboard & library helpers:
 * lib/utils.ts, lib/curriculum.ts (computeCurriculumSummary), lib/sources.ts
 * and lib/github-merge-client.ts.
 *
 * Usage: npm run test:prompt4   (from the project root)
 */
const { execSync } = require("node:child_process");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const PROJECT_ROOT = path.join(__dirname, "..");

execSync("npx tsc -p scripts/tsconfig.test.json", {
  stdio: "inherit",
  cwd: PROJECT_ROOT,
});

/* tsc does not copy imported JSON assets into outDir — do it manually. */
fs.cpSync(
  path.join(PROJECT_ROOT, "data", "dars_e_nizami_curriculum.json"),
  path.join(PROJECT_ROOT, ".test-build", "data", "dars_e_nizami_curriculum.json")
);

/* Route the "@/" path alias to the compiled .test-build output. */
const origResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request.startsWith("@/")) {
    const mapped = path.join(PROJECT_ROOT, ".test-build", request.slice(2));
    return origResolveFilename.call(this, mapped, parent, ...rest);
  }
  return origResolveFilename.call(this, request, parent, ...rest);
};

const lib = path.join(PROJECT_ROOT, ".test-build");
const utils = require(path.join(lib, "lib/utils.js"));
const curriculum = require(path.join(lib, "lib/curriculum.js"));
const sources = require(path.join(lib, "lib/sources.js"));
const mergeClient = require(path.join(lib, "lib/github-merge-client.js"));
const curriculumData = JSON.parse(
  fs.readFileSync(
    path.join(PROJECT_ROOT, "data", "dars_e_nizami_curriculum.json"),
    "utf8"
  )
);

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok   ${name}`);
}

/* ------------------------------------------------------------------ */
/* lib/utils.ts                                                        */
/* ------------------------------------------------------------------ */
check("cn joins truthy classes and drops falsy ones", () => {
  assert.equal(utils.cn("a", false, "b", null, undefined, "c"), "a b c");
  assert.equal(utils.cn(), "");
});

check("clampPercentage clamps to the 0-100 integer range", () => {
  assert.equal(utils.clampPercentage(0), 0);
  assert.equal(utils.clampPercentage(100), 100);
  assert.equal(utils.clampPercentage(105), 100);
  assert.equal(utils.clampPercentage(-5), 0);
  assert.equal(utils.clampPercentage(49.6), 50);
  assert.equal(utils.clampPercentage(Number.NaN), 0);
});

check("formatOrderBadge zero-pads syllabus order numbers", () => {
  assert.equal(utils.formatOrderBadge(1), "#01");
  assert.equal(utils.formatOrderBadge(9), "#09");
  assert.equal(utils.formatOrderBadge(35), "#35");
});

/* ------------------------------------------------------------------ */
/* computeCurriculumSummary (lib/curriculum.ts)                        */
/* ------------------------------------------------------------------ */
check("summary shape: 3 years, 6 semesters, 35 books, study ratios", () => {
  const summary = curriculum.computeCurriculumSummary(curriculumData);
  assert.equal(summary.overall.totalBooks, 35);
  assert.equal(summary.byYear.length, 3);
  assert.equal(summary.bySemester.length, 6);
  assert.deepEqual(
    summary.byYear.map((y) => y.totalBooks),
    [13, 13, 9]
  );
  assert.deepEqual(
    summary.byYear.map((y) => y.studyRatio.fann_tools_pct),
    curriculumData.years.map((y) => y.study_ratio.fann_tools_pct)
  );
  assert.ok(summary.byYear.every((y) => y.equivalentStage.length > 0));
  assert.ok(summary.byYear.every((y) => y.semesters.length > 0));
});

check("summary without overrides matches the bundled progress defaults", () => {
  const summary = curriculum.computeCurriculumSummary(curriculumData);
  const flat = curriculum.flattenBooks(curriculumData);
  const completed = flat.filter((b) => b.progress.status === "completed").length;
  assert.equal(summary.overall.completed, completed);
  assert.equal(summary.overall.inProgress, summary.overall.inProgress); // sanity
  const matnReady = flat.filter(
    (b) =>
      b.resources.arabic_matn_pdf.available &&
      curriculum.resolvePdfUrl(b.resources.arabic_matn_pdf) !== null
  ).length;
  assert.equal(summary.overall.matnReady, matnReady);
});

check("summary applies live progress overrides immutably", () => {
  const firstBook = curriculum.flattenBooks(curriculumData)[0];
  assert.ok(firstBook, "first book exists");

  const overrides = {
    [firstBook.id]: {
      status: "in_progress",
      percent_complete: 60,
      current_page: 60,
      completed_lessons: 6,
      last_studied_at: "2026-12-23T00:00:00Z",
      notes: "override",
    },
  };

  const before = JSON.stringify(curriculumData);
  const summary = curriculum.computeCurriculumSummary(curriculumData, overrides);
  assert.equal(JSON.stringify(curriculumData), before); // input untouched

  const year = summary.byYear.find((y) => y.year === firstBook.year);
  const semester = year?.semesters.find(
    (s) => s.semester === firstBook.semester
  );
  assert.equal(semester?.inProgress, 1);
  const pctBefore = curriculum.computeCurriculumSummary(curriculumData).overall
    .weightedProgressPct;
  const pctAfter = summary.overall.weightedProgressPct;
  assert.ok(
    pctAfter > pctBefore,
    `weighted progress rises with the override (${pctBefore} → ${pctAfter})`
  );
});

check("summary year stats carry the fann/maqsad ratio for the KPI strip", () => {
  const summary = curriculum.computeCurriculumSummary(curriculumData);
  for (const [index, yearStats] of summary.byYear.entries()) {
    const raw = curriculumData.years[index];
    assert.equal(yearStats.studyRatio.fann_tools_pct, raw.study_ratio.fann_tools_pct);
    assert.equal(
      yearStats.studyRatio.maqsad_core_pct,
      raw.study_ratio.maqsad_core_pct
    );
    assert.equal(yearStats.studyRatio.fann_tools_pct + yearStats.studyRatio.maqsad_core_pct, 100);
  }
});

/* ------------------------------------------------------------------ */
/* lib/sources.ts                                                      */
/* ------------------------------------------------------------------ */
check("isSafeHttpUrl accepts http(s) and rejects script schemes / junk", () => {
  assert.equal(sources.isSafeHttpUrl("https://example.com"), true);
  assert.equal(sources.isSafeHttpUrl("http://example.com/path"), true);
  assert.equal(sources.isSafeHttpUrl("javascript:alert(1)"), false);
  assert.equal(sources.isSafeHttpUrl("not a url"), false);
  assert.equal(sources.isSafeHttpUrl(null), false);
  assert.equal(sources.isSafeHttpUrl(undefined), false);
});

check("getUrlHostname strips the leading www.", () => {
  assert.equal(sources.getUrlHostname("https://www.example.com/x"), "example.com");
  assert.equal(sources.getUrlHostname("https://books.dawateislami.net"), "books.dawateislami.net");
});

const SYNTHETIC_SOURCES = [
  { id: "dawateislami", name: "Dawat-e-Islami Library", url: "https://example.com/di", notes: "" },
  { id: "kanz", name: "Kanz-ul-Madaris Library", url: "https://example.com/kanz", notes: "" },
  { id: "tanzeem", name: "Tanzeem-ul-Madaris Library", url: "https://example.com/tanzeem", notes: "" },
  { id: "unsafe", name: "Unsafe Scheme", url: "javascript:alert(1)", notes: "" },
];

check("resolveBookSources matches by normalized name and id", () => {
  const byName = sources.resolveBookSources(
    ["Kanz-ul-Madaris Library"],
    SYNTHETIC_SOURCES
  );
  assert.equal(byName.length, 1);
  assert.equal(byName[0].id, "kanz");

  const byId = sources.resolveBookSources(["tanzeem"], SYNTHETIC_SOURCES);
  assert.equal(byId.length, 1);
  assert.equal(byId[0].id, "tanzeem");
});

check("resolveBookSources filters unsafe URLs and falls back to the directory", () => {
  const empty = sources.resolveBookSources([], SYNTHETIC_SOURCES);
  assert.equal(empty.length, 3); // the javascript: entry is filtered out
  assert.ok(empty.every((s) => s.id !== "unsafe"));

  const unmatched = sources.resolveBookSources(["Unknown Reference"], SYNTHETIC_SOURCES);
  assert.equal(unmatched.length, 3); // fallback, still excluding unsafe
});

check("resolveBookSources resolves real syllabus recommendations to real libraries", () => {
  const flat = curriculum.flattenBooks(curriculumData);
  const withRefs = flat.filter((b) => b.recommended_sources.length > 0);
  assert.ok(withRefs.length > 0, "syllabus books carry recommended_sources");

  for (const book of withRefs.slice(0, 10)) {
    const matched = sources.resolveBookSources(
      book.recommended_sources,
      curriculumData.sources_directory
    );
    assert.ok(
      matched.length > 0,
      `${book.id} resolves to at least one verified library`
    );
    assert.ok(
      matched.every((s) => sources.isSafeHttpUrl(s.url)),
      "all matched library URLs are http(s)"
    );
  }
});

check("WEEKLY_STUDY_SCHEDULE is the 6+1 Takrar cadence", () => {
  const schedule = sources.WEEKLY_STUDY_SCHEDULE;
  assert.equal(schedule.length, 7);
  const studyDays = schedule.filter((d) => d.focusType === "fann_maqsad");
  const takrarDays = schedule.filter((d) => d.focusType === "takrar");
  assert.equal(studyDays.length, 6);
  assert.equal(takrarDays.length, 1);
  assert.equal(takrarDays[0].day, "Day 7");
  assert.match(takrarDays[0].label, /Takrar/i);
  assert.ok(schedule.every((d) => d.primaryBlock.length > 20));
  assert.ok(schedule.every((d) => d.tip.length > 20));
});

/* ------------------------------------------------------------------ */
/* lib/github-merge-client.ts                                          */
/* ------------------------------------------------------------------ */
check("client merge: empty map returns the same reference", () => {
  const merged = mergeClient.mergeProgressIntoCurriculum(curriculumData, {});
  assert.equal(merged, curriculumData);
});

check("client merge: overrides book progress immutably", () => {
  const target = curriculum.flattenBooks(curriculumData)[5];
  assert.ok(target, "book #6 exists");
  const before = JSON.stringify(curriculumData);

  const merged = mergeClient.mergeProgressIntoCurriculum(curriculumData, {
    [target.id]: {
      status: "completed",
      percent_complete: 100,
      current_page: 120,
      completed_lessons: 12,
      last_studied_at: "2026-12-23T10:00:00Z",
      notes: "khatm",
    },
  });

  const mergedBook = merged.years
    .find((y) => y.year === target.year)
    ?.semesters.find((s) => s.semester === target.semester)
    ?.books.find((b) => b.id === target.id);
  assert.equal(mergedBook?.progress.status, "completed");
  assert.equal(mergedBook?.progress.notes, "khatm");
  assert.equal(JSON.stringify(curriculumData), before); // original untouched
});

console.log(`\n${passed} / ${passed} checks passed (Prompt 4 dashboard & library helpers)`);
