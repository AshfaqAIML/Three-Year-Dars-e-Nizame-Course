/**
 * Standalone logic tests for the Prompt 10 curriculum hierarchy:
 * lib/curriculum-migration.ts (v1→v2 migration, subject catalog derivation,
 * ensureCurriculumV2, validateCurriculumHierarchy) and its integration with
 * lib/curriculum.ts (validateCurriculum on a v2 document).
 *
 * Usage: npm run test:prompt10  (from the project root)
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

fs.cpSync(
  path.join(PROJECT_ROOT, "data", "dars_e_nizami_curriculum.json"),
  path.join(PROJECT_ROOT, ".test-build", "data", "dars_e_nizami_curriculum.json")
);

const origResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request.startsWith("@/")) {
    const mapped = path.join(PROJECT_ROOT, ".test-build", request.slice(2));
    return origResolveFilename.call(this, mapped, parent, ...rest);
  }
  return origResolveFilename.call(this, request, parent, ...rest);
};

const lib = path.join(PROJECT_ROOT, ".test-build");
const migration = require(path.join(lib, "lib/curriculum-migration.js"));
const curriculum = require(path.join(lib, "lib/curriculum.js"));
const migratedData = JSON.parse(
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
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Rebuilds the true v1.0.0 shape from the migrated document. */
function toV1(v2Data) {
  const v1 = JSON.parse(JSON.stringify(v2Data));
  v1.$schema_version = "1.0.0";
  delete v1.subjects;
  for (const year of v1.years) {
    for (const semester of year.semesters) {
      for (const book of semester.books) {
        delete book.description;
        delete book.academic_level;
        delete book.learning_objectives;
        delete book.prerequisite_book_ids;
        delete book.publication_edition;
        delete book.chapters;
        delete book.chapter_refs;
        /* Restore the pre-v2 collision the migration disambiguates. */
        if (book.subject === "Aqeedah & Kalam") book.subject_slug = "aqeedah";
      }
    }
  }
  return v1;
}

function allBooks(data) {
  const books = [];
  for (const year of data.years) {
    for (const semester of year.semesters) {
      for (const book of semester.books) {
        /* The year lives on the enclosing node — annotate for the checks. */
        books.push({ ...book, year: year.year });
      }
    }
  }
  return books;
}

/* ------------------------------------------------------------------ */
/* Subject slug canonicalisation                                        */
/* ------------------------------------------------------------------ */

check("subjectSlug preserves the 16 existing slugs and disambiguates the one v1 collision", () => {
  const expected = {
    Sarf: "sarf",
    Nahw: "nahw",
    Arabic: "arabic",
    Fiqh: "fiqh",
    Aqeedah: "aqeedah",
    Tajweed: "tajweed",
    Mantiq: "mantiq",
    Seerah: "seerah",
    Tafsir: "tafsir",
    "Usul al-Fiqh": "usul-al-fiqh",
    Balaghah: "balaghah",
    "Usul al-Hadith": "usul-al-hadith",
    "Fiqh (Fara'id)": "faraid",
    "Aqeedah & Kalam": "aqeedah-kalam",
    "Usul al-Tafsir": "usul-al-tafsir",
    "Applied Fiqh & Ifta": "applied-fiqh",
  };
  for (const [name, slug] of Object.entries(expected)) {
    assert.equal(migration.subjectSlug(name), slug, `slug for "${name}"`);
  }
  /* Future subjects get a deterministic slug without a code change. */
  assert.equal(migration.subjectSlug("Adab & Insha"), "adab-insha");
});

/* ------------------------------------------------------------------ */
/* Migration: preservation, derivation, idempotence                     */
/* ------------------------------------------------------------------ */

check("migration preserves every book id, order, resource link and progress record", () => {
  const v1 = toV1(migratedData);
  const { data } = migration.migrateCurriculumToV2(v1);

  assert.equal(data.$schema_version, "2.0.0");
  const before = allBooks(v1);
  const after = allBooks(data);
  assert.equal(after.length, 35);

  for (let i = 0; i < before.length; i += 1) {
    const a = before[i];
    const b = after[i];
    assert.equal(b.id, a.id, `book id at position ${i}`);
    assert.equal(b.order, a.order);
    assert.equal(b.title, a.title);
    assert.equal(b.author, a.author);
    assert.deepEqual(b.resources, a.resources, `resources for ${a.id}`);
    assert.deepEqual(b.progress, a.progress, `progress for ${a.id}`);
    assert.deepEqual(b.recommended_sources, a.recommended_sources);
  }
});

check("migration derives a complete, consistent 17-subject catalog from real placements", () => {
  const v1 = toV1(migratedData);
  const { data, warnings } = migration.migrateCurriculumToV2(v1);

  assert.equal(data.subjects.length, 17);
  const ids = data.subjects.map((s) => s.id);
  assert.equal(new Set(ids).size, 17, "subject ids must be unique");

  /* Placement consistency, verified independently from the document. */
  const bySubject = new Map();
  for (const book of allBooks(data)) {
    const entry = bySubject.get(book.subject_slug) ?? { years: new Set(), books: [] };
    entry.years.add(book.year);
    entry.books.push(book.id);
    bySubject.set(book.subject_slug, entry);
  }
  for (const subject of data.subjects) {
    const entry = bySubject.get(subject.id);
    assert.ok(entry, `subject ${subject.id} must map to a real placement`);
    assert.deepEqual(
      subject.book_ids,
      entry.books,
      `book_ids for ${subject.id}`
    );
    assert.deepEqual(
      subject.years,
      Array.from(entry.years).sort((x, y) => x - y),
      `years for ${subject.id}`
    );
    assert.equal(subject.programme_id, data.program.id);
    assert.equal(subject.arabic_title.length > 0, true, `${subject.id} arabic title`);
    assert.equal(subject.urdu_title.length > 0, true, `${subject.id} urdu title`);
    assert.deepEqual(subject.learning_objectives, []);
    assert.deepEqual(subject.prerequisite_subject_ids, []);
  }

  /* Exactly one disambiguation — the v1 aqeedah collision. */
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /aqeedah-kalam/);
});

check("migration adds honest empty book fields and never invents chapters", () => {
  const v1 = toV1(migratedData);
  const { data } = migration.migrateCurriculumToV2(v1);

  for (const book of allBooks(data)) {
    assert.equal(book.description, "");
    assert.equal(book.publication_edition, "");
    assert.deepEqual(book.learning_objectives, []);
    assert.deepEqual(book.prerequisite_book_ids, []);
    assert.deepEqual(book.chapters, []);
    assert.deepEqual(book.chapter_refs, []);
    assert.ok(book.academic_level.length > 0, "academic level defaults to the year stage");
  }
});

check("migration is idempotent — a v2 document passes through untouched", () => {
  const first = migration.migrateCurriculumToV2(toV1(migratedData));
  const second = migration.migrateCurriculumToV2(first.data);
  assert.equal(second.warnings.length, 0);
  assert.deepEqual(second.data, first.data);

  const untouched = migration.migrateCurriculumToV2(migratedData);
  assert.equal(untouched.warnings.length, 0);
  assert.deepEqual(untouched.data, migratedData);
});

/* ------------------------------------------------------------------ */
/* ensureCurriculumV2 — the runtime boundary guard                      */
/* ------------------------------------------------------------------ */

check("ensureCurriculumV2 migrates v1, passes v2 through and rejects garbage", () => {
  const v1 = toV1(migratedData);
  const normalized = migration.ensureCurriculumV2(v1);
  assert.equal(normalized.$schema_version, "2.0.0");
  assert.equal(normalized.subjects.length, 17);

  assert.deepEqual(
    migration.ensureCurriculumV2(migratedData),
    migratedData,
    "v2 input passes through unchanged"
  );

  assert.throws(() => migration.ensureCurriculumV2(null), /not an object/);
  assert.throws(() => migration.ensureCurriculumV2({ nope: 1 }), /program\/years/);
  assert.throws(
    () => migration.ensureCurriculumV2({ ...toV1(migratedData), years: [], program: migratedData.program }),
    /missing or empty program\/years/
  );
});

/* ------------------------------------------------------------------ */
/* validateCurriculumHierarchy — uniqueness & integrity                  */
/* ------------------------------------------------------------------ */

function seedChapterBook(data, mutate) {
  const doc = JSON.parse(JSON.stringify(data));
  const book = doc.years[0].semesters[0].books[0];
  book.chapters = [
    {
      id: `${book.id}--ch-1`,
      order: 1,
      title: "Chapter One",
      arabic_title: "الباب الأول",
      urdu_title: "پہلا باب",
      introduction: "An introduction.",
      learning_objectives: ["Objective one"],
      lessons: [
        {
          id: `${book.id}--lsn-1-1`,
          order: 1,
          title: "Lesson One",
          arabic_title: "الدرس الأول",
          urdu_title: "پہلا درس",
          blocks: [
            { type: "heading", text: "متن", level: 1 },
            { type: "arabic_quote", text: "المتن", source: "Al-Matn, p. 3" },
            { type: "urdu_translation", text: "متن کا اردو ترجمہ" },
            { type: "paragraph", text: "Explanation.", language: "en" },
            { type: "list", ordered: true, items: ["First", "Second"] },
            { type: "table", headers: ["Arabic", "Urdu"], rows: [["الف", "الف"]] },
            { type: "footnote", marker: "1", text: "A footnote." },
            { type: "reference", source_id: doc.sources_directory[0].id, pages: "3-5" },
          ],
        },
      ],
      references: [{ source_id: doc.sources_directory[0].id, pages: "1-20" }],
    },
  ];
  if (mutate) mutate(doc, book);
  return doc;
}

check("a fully populated chapter/lesson hierarchy validates cleanly (future data, no code change)", () => {
  const doc = seedChapterBook(migratedData);
  assert.deepEqual(migration.validateCurriculumHierarchy(doc), []);
});

check("duplicate subject, chapter and lesson ids are each rejected", () => {
  const duplicateSubject = JSON.parse(JSON.stringify(migratedData));
  duplicateSubject.subjects.push({ ...duplicateSubject.subjects[0] });
  assert.match(
    migration.validateCurriculumHierarchy(duplicateSubject).join(" "),
    /subject: duplicate id "sarf"/
  );

  /* Same chapter id on two different books — caught globally. */
  const duplicateChapter = seedChapterBook(migratedData, (doc, book) => {
    doc.years[0].semesters[0].books[1].chapters = [
      { ...book.chapters[0], lessons: [] },
    ];
  });
  assert.match(
    migration.validateCurriculumHierarchy(duplicateChapter).join(" "),
    /chapter: duplicate id .* \(global\)/
  );

  /* Same lesson id in two chapters of one book. */
  const duplicateLesson = seedChapterBook(migratedData, (doc, book) => {
    book.chapters.push({
      id: `${book.id}--ch-2`,
      order: 2,
      title: "Chapter Two",
      lessons: [{ ...book.chapters[0].lessons[0] }],
    });
  });
  assert.match(
    migration.validateCurriculumHierarchy(duplicateLesson).join(" "),
    /lesson: duplicate id .* \(global\)/
  );
});

check("broken orders, unknown references and placement mismatches are rejected", () => {
  const badOrder = seedChapterBook(migratedData, (doc, book) => {
    book.chapters.push({ id: `${book.id}--ch-2`, order: 1, title: "Second" });
  });
  assert.match(
    migration.validateCurriculumHierarchy(badOrder).join(" "),
    /duplicate chapter order 1/
  );

  const badReference = seedChapterBook(migratedData, (doc, book) => {
    book.chapters[0].references = [{ source_id: "no-such-library" }];
  });
  assert.match(
    migration.validateCurriculumHierarchy(badReference).join(" "),
    /not in sources_directory/
  );

  const badPlacement = JSON.parse(JSON.stringify(migratedData));
  badPlacement.subjects[0].book_ids.push("y9-s9-nope");
  assert.match(
    migration.validateCurriculumHierarchy(badPlacement).join(" "),
    /book_ids lists "y9-s9-nope"/
  );

  const missingCatalogEntry = JSON.parse(JSON.stringify(migratedData));
  missingCatalogEntry.years[0].semesters[0].books[0].subject_slug = "totally-new";
  assert.match(
    migration.validateCurriculumHierarchy(missingCatalogEntry).join(" "),
    /has no catalog entry/
  );

  const badPrerequisite = JSON.parse(JSON.stringify(migratedData));
  badPrerequisite.years[0].semesters[0].books[0].prerequisite_book_ids = ["ghost-book"];
  assert.match(
    migration.validateCurriculumHierarchy(badPrerequisite).join(" "),
    /unknown book "ghost-book"/
  );

  const badSubjectPrerequisite = JSON.parse(JSON.stringify(migratedData));
  badSubjectPrerequisite.subjects[0].prerequisite_subject_ids = ["also-ghost"];
  assert.match(
    migration.validateCurriculumHierarchy(badSubjectPrerequisite).join(" "),
    /prerequisite "also-ghost" is not a catalog subject/
  );
});

/* ------------------------------------------------------------------ */
/* Integration with lib/curriculum.ts                                   */
/* ------------------------------------------------------------------ */

check("the migrated bundled document passes the full validateCurriculum battery", () => {
  assert.deepEqual(curriculum.validateCurriculum(migratedData), []);
});

check("loadCurriculum serves the v2 document and every legacy consumer still works", () => {
  const data = curriculum.loadCurriculum();
  assert.equal(data.$schema_version, "2.0.0");
  assert.equal(data.subjects.length, 17);

  /* The core legacy projections used across the workspace and public site. */
  const flattened = curriculum.flattenBooks(data);
  assert.equal(flattened.length, 35);
  const summary = curriculum.computeCurriculumSummary(data);
  assert.equal(summary.overall.totalBooks, 35);
  const searchIndex = curriculum.buildSearchIndex(data);
  assert.equal(searchIndex.length, 35);
  const navYears = curriculum.buildNavYears(data);
  assert.equal(navYears.length, 3);
});

check("v1 documents are rejected by the strict validator (versioned schema)", () => {
  const v1 = toV1(migratedData);
  const problems = curriculum.validateCurriculum(v1);
  assert.ok(
    problems.some((p) => p.includes("expected 2.x")),
    `must report the unsupported schema version: ${problems.join("; ")}`
  );
  assert.ok(problems.some((p) => p.includes("subjects: catalog missing")));
});

console.log(`\n${passed} / ${passed} checks passed (Prompt 10 hierarchy & migration)`);
