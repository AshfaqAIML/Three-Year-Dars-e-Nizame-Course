/**
 * Standalone logic tests for the Prompt 9 public website:
 * lib/site.ts (program facts, featured books, FAQ, methodology) and the
 * Takrar-notes redaction helpers in lib/curriculum.ts (TD-02).
 *
 * Usage: npm run test:prompt9   (from the project root)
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
const curriculum = require(path.join(lib, "lib/curriculum.js"));
const site = require(path.join(lib, "lib/site.js"));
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
/* lib/site.ts — navigation & constants                                */
/* ------------------------------------------------------------------ */

check("SITE_NAV lists the six public sections with unique root-relative hrefs", () => {
  assert.equal(site.SITE_NAV.length, 6);
  const hrefs = new Set(site.SITE_NAV.map((item) => item.href));
  assert.equal(hrefs.size, site.SITE_NAV.length);
  for (const item of site.SITE_NAV) {
    assert.ok(item.href.startsWith("/"), `href must be root-relative: ${item.href}`);
    assert.ok(item.label.length > 0);
  }
  for (const expected of ["/about", "/programmes", "/curriculum", "/methodology", "/library", "/faq"]) {
    assert.ok(hrefs.has(expected), `SITE_NAV must include ${expected}`);
  }
});

check("WORKSPACE_URL points at the relocated dashboard", () => {
  assert.equal(site.WORKSPACE_URL, "/dashboard");
});

check("CONTACT_REPO_URL is a real https GitHub URL for this project", () => {
  assert.ok(site.CONTACT_REPO_URL.startsWith("https://github.com/"));
  assert.ok(site.CONTACT_REPO_URL.includes("Three-Year-Dars-e-Nizame-Course"));
});

/* ------------------------------------------------------------------ */
/* lib/site.ts — programme facts derived from the real curriculum      */
/* ------------------------------------------------------------------ */

check("buildProgramFacts derives true programme facts from the curriculum JSON", () => {
  const facts = site.buildProgramFacts(curriculumData);
  assert.equal(facts.title, curriculumData.program.title);
  assert.equal(facts.tradition, curriculumData.program.tradition);
  assert.equal(facts.durationYears, 3);
  assert.equal(facts.totalSemesters, 6);
  assert.equal(facts.totalBooks, 35);
  assert.equal(facts.weeklyHours, curriculumData.program.recommended_weekly_hours);
  assert.deepEqual(facts.referenceBoards, curriculumData.program.reference_boards);
  assert.equal(facts.referenceBoards.length, 4);
});

check("buildProgramFacts collects the sorted unique subject list", () => {
  const facts = site.buildProgramFacts(curriculumData);
  const expectedSubjects = new Set();
  for (const year of curriculumData.years) {
    for (const semester of year.semesters) {
      for (const book of semester.books) expectedSubjects.add(book.subject);
    }
  }
  assert.equal(facts.subjects.length, expectedSubjects.size);
  assert.deepEqual(facts.subjects, Array.from(expectedSubjects).sort());
  assert.ok(facts.subjects.includes("Sarf"));
  assert.ok(facts.subjects.includes("Tafsir"));
});

/* ------------------------------------------------------------------ */
/* lib/site.ts — featured books                                        */
/* ------------------------------------------------------------------ */

check("getFeaturedBooks resolves six real syllabus books covering all three years", () => {
  const books = curriculum.flattenBooks(curriculumData);
  const featured = site.getFeaturedBooks(books);
  assert.equal(featured.length, 6);

  const years = new Set(featured.map((book) => book.year));
  assert.deepEqual(Array.from(years).sort(), [1, 2, 3]);

  const allIds = new Set(books.map((book) => book.id));
  for (const book of featured) {
    assert.ok(allIds.has(book.id), `featured id must exist in syllabus: ${book.id}`);
    assert.ok(book.title.length > 0);
    assert.ok(book.author.length > 0);
    assert.ok(book.arabicTitle.length > 0);
    assert.ok(book.subject.length > 0);
  }
});

check("getFeaturedBooks never fabricates a missing syllabus id", () => {
  const empty = [];
  assert.deepEqual(site.getFeaturedBooks(empty), []);

  const partial = curriculum
    .flattenBooks(curriculumData)
    .filter((book) => book.id === "y1-s1-fiqh-bahar");
  const featured = site.getFeaturedBooks(partial);
  assert.equal(featured.length, 1);
  assert.equal(featured[0].id, "y1-s1-fiqh-bahar");
});

/* ------------------------------------------------------------------ */
/* lib/site.ts — FAQ & methodology copy                               */
/* ------------------------------------------------------------------ */

check("FAQ_ITEMS carry at least ten unique, non-empty question/answer pairs", () => {
  assert.ok(site.FAQ_ITEMS.length >= 10);
  const questions = new Set(site.FAQ_ITEMS.map((item) => item.question));
  assert.equal(questions.size, site.FAQ_ITEMS.length);
  for (const item of site.FAQ_ITEMS) {
    assert.ok(item.question.trim().length > 0);
    assert.ok(item.answer.trim().length >= 80, "answers must be substantive");
  }
});

check("getFaqTeaser returns the first three FAQ items in order", () => {
  const teaser = site.getFaqTeaser(3);
  assert.equal(teaser.length, 3);
  assert.equal(teaser[0].question, site.FAQ_ITEMS[0].question);
  assert.equal(teaser[2].question, site.FAQ_ITEMS[2].question);
});

check("METHODOLOGY_STEPS describe the classical cycle Matn → Sharh → Dars → Takrar", () => {
  assert.equal(site.METHODOLOGY_STEPS.length, 4);
  assert.deepEqual(
    site.METHODOLOGY_STEPS.map((step) => step.urdu),
    ["متن", "شرح", "درس", "تکرار"]
  );
  for (const step of site.METHODOLOGY_STEPS) {
    assert.ok(step.title.length > 0);
    assert.ok(step.summary.length > 0);
    assert.ok(step.detail.length > 0);
    assert.ok(step.arabic.length > 0);
  }
});

/* ------------------------------------------------------------------ */
/* lib/curriculum.ts — Takrar notes redaction (TD-02)                  */
/* ------------------------------------------------------------------ */

check("redactProgressNotes empties every note without mutating the input map", () => {
  const input = {
    "book-a": {
      status: "in_progress",
      percent_complete: 40,
      current_page: 12,
      completed_lessons: 3,
      last_studied_at: "2026-12-24T00:00:00.000Z",
      notes: "Private takrar notes",
    },
    "book-b": {
      status: "not_started",
      percent_complete: 0,
      current_page: 0,
      completed_lessons: 0,
      last_studied_at: null,
      notes: "",
    },
  };

  const output = curriculum.redactProgressNotes(input);
  assert.equal(output["book-a"].notes, "");
  assert.equal(output["book-b"].notes, "");
  assert.equal(output["book-a"].status, "in_progress");
  assert.equal(output["book-a"].current_page, 12);
  /* The original map is untouched. */
  assert.equal(input["book-a"].notes, "Private takrar notes");
});

check("redactCurriculumNotes empties book notes across the whole tree, preserving everything else", () => {
  const withNotes = curriculum.redactCurriculumNotes(curriculumData); // baseline: all empty
  const seeded = JSON.parse(JSON.stringify(curriculumData));
  seeded.years[0].semesters[0].books[0].progress.notes = "مرکب کا تکرار";
  seeded.years[2].semesters[0].books[0].progress.notes = "Revision list";

  const redacted = curriculum.redactCurriculumNotes(seeded);

  for (const year of redacted.years) {
    for (const semester of year.semesters) {
      for (const book of semester.books) {
        assert.equal(book.progress.notes, "");
      }
    }
  }
  /* Non-note fields survive intact. */
  assert.equal(redacted.years[0].semesters[0].books[0].title, seeded.years[0].semesters[0].books[0].title);
  assert.equal(redacted.years[0].semesters[0].books[0].progress.status, seeded.years[0].semesters[0].books[0].progress.status);
  /* And the seed itself is not mutated. */
  assert.equal(seeded.years[0].semesters[0].books[0].progress.notes, "مرکب کا تکرار");
  /* Already-empty curricula round-trip unchanged. */
  assert.deepEqual(
    curriculum.redactCurriculumNotes(withNotes).years.length,
    curriculumData.years.length
  );
});

console.log(`\n${passed} / ${passed} checks passed (Prompt 9 public website helpers)`);
