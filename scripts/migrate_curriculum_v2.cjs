#!/usr/bin/env node
/**
 * Curriculum schema migration CLI (Prompt 10).
 *
 * Migrates a curriculum JSON document to schema v2.0.0 — adding the derived
 * subject catalog and the chapter/lesson hierarchy fields with honest empty
 * defaults — while preserving every existing identifier, resource link and
 * progress record. Nothing is invented: subjects are derived from the real
 * book placements, and books start with zero chapters until catalogued.
 *
 * Usage (from the project root):
 *   node scripts/migrate_curriculum_v2.cjs                       # dry-run on the bundled file
 *   node scripts/migrate_curriculum_v2.cjs --write                # migrate the bundled file in place
 *   node scripts/migrate_curriculum_v2.cjs --input x.json --output y.json
 *
 * The script compiles lib/curriculum-migration.ts via scripts/tsconfig.test.json
 * (into .test-build/) and requires the compiled module, so the migration logic
 * always runs from the same source as the application and the unit tests.
 */
const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const PROJECT_ROOT = path.join(__dirname, "..");
const args = process.argv.slice(2);

function argValue(flag) {
  const index = args.indexOf(flag);
  return index >= 0 && index + 1 < args.length ? args[index + 1] : null;
}

const write = args.includes("--write");
const inputPath = path.resolve(
  PROJECT_ROOT,
  argValue("--input") ?? "data/dars_e_nizami_curriculum.json"
);
const outputPath = path.resolve(
  PROJECT_ROOT,
  argValue("--output") ?? (write ? inputPath : "")
);

if (!fs.existsSync(inputPath)) {
  console.error(`Input file not found: ${inputPath}`);
  process.exit(1);
}

/* Compile the TypeScript libs (same pipeline as the unit test suites). */
execSync("npx tsc -p scripts/tsconfig.test.json", {
  stdio: "inherit",
  cwd: PROJECT_ROOT,
});

const migration = require(path.join(
  PROJECT_ROOT,
  ".test-build",
  "lib",
  "curriculum-migration.js"
));
const curriculumLib = require(path.join(
  PROJECT_ROOT,
  ".test-build",
  "lib",
  "curriculum.js"
));

const raw = JSON.parse(fs.readFileSync(inputPath, "utf8"));
const before = JSON.stringify(raw);
const beforeBooks = countBooks(raw);
const beforeVersion = raw.$schema_version ?? "(none)";

const { data, warnings } = migration.migrateCurriculumToV2(raw);
/* validateCurriculum runs the full v1 checks + the v2.0 hierarchy checks. */
const problems = curriculumLib.validateCurriculum(data);

/* Integrity guarantees, verified on the migrated document. */
const after = JSON.stringify(data);
const afterBooks = countBooks(data);
const idsPreserved = bookIds(raw).join("|") === bookIds(data).join("|");
const resourcesPreserved =
  JSON.stringify(resourceSnapshot(raw)) === JSON.stringify(resourceSnapshot(data));
const progressPreserved =
  JSON.stringify(progressSnapshot(raw)) === JSON.stringify(progressSnapshot(data));

console.log(`Schema version : ${beforeVersion}  ->  ${data.$schema_version}`);
console.log(`Books           : ${beforeBooks} -> ${afterBooks} (ids preserved: ${idsPreserved})`);
console.log(
  `Resources       : preserved ${resourcesPreserved ? "✓" : "✗"}   Progress: preserved ${
    progressPreserved ? "✓" : "✗"
  }`
);
console.log(`Subjects        : ${data.subjects.length} catalog entries`);
for (const subject of data.subjects) {
  console.log(
    `  ${subject.id.padEnd(16)} ${subject.english_title.padEnd(20)} years [${subject.years.join(", ")}] books ${subject.book_ids.length}`
  );
}
if (warnings.length > 0) {
  console.log(`Warnings (${warnings.length}):`);
  for (const warning of warnings) console.log(`  - ${warning}`);
}
if (problems.length > 0) {
  console.error(`\nValidation FAILED (${problems.length}):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log("\nValidation: PASSED (v1 checks + v2.0 hierarchy checks)");

if (write || args.includes("--output")) {
  if (after === before) {
    console.log("No changes — document already at schema 2.0.0.");
  } else {
    fs.writeFileSync(outputPath, JSON.stringify(data, null, 2) + "\n", "utf8");
    console.log(`Written: ${outputPath}`);
  }
} else {
  console.log("Dry run only — re-run with --write to apply in place.");
}

/* ---------------- helpers ---------------- */

function countBooks(doc) {
  return (doc.years ?? []).reduce(
    (sum, y) =>
      sum +
      (y.semesters ?? []).reduce((s, sem) => s + (sem.books ?? []).length, 0),
    0
  );
}

function bookIds(doc) {
  const ids = [];
  for (const y of doc.years ?? []) {
    for (const sem of y.semesters ?? []) {
      for (const book of sem.books ?? []) ids.push(book.id);
    }
  }
  return ids;
}

function resourceSnapshot(doc) {
  /* The stable parts of every resource slot — availability, paths, URLs. */
  return bookIds(doc).map((id) => {
    for (const y of doc.years) {
      for (const sem of y.semesters) {
        for (const book of sem.books) {
          if (book.id !== id) continue;
          return {
            id,
            matn: [
              book.resources?.arabic_matn_pdf?.available ?? null,
              book.resources?.arabic_matn_pdf?.file_path ?? null,
              book.resources?.arabic_matn_pdf?.external_url ?? null,
            ],
            sharh: [
              book.resources?.urdu_sharh_pdf?.available ?? null,
              book.resources?.urdu_sharh_pdf?.file_path ?? null,
              book.resources?.urdu_sharh_pdf?.external_url ?? null,
            ],
            lectures: (book.resources?.lectures ?? []).map((l) => l.url),
            past_papers: book.resources?.past_papers_pdf ?? null,
          };
        }
      }
    }
    return null;
  });
}

function progressSnapshot(doc) {
  return bookIds(doc).map((id) => {
    for (const y of doc.years) {
      for (const sem of y.semesters) {
        for (const book of sem.books) {
          if (book.id === id) return book.progress ?? null;
        }
      }
    }
    return null;
  });
}
