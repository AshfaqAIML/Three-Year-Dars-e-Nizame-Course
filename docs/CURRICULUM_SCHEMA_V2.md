# Curriculum Schema v2.0.0 — Data Architecture Reference

> **Prompt 10 deliverable.** The versioned, data-driven hierarchy:
> Programme → Year → Semester → Subject → Book → Chapter → Lesson.
> Types live in `types/curriculum.ts`; migration and validation in
> `lib/curriculum-migration.ts`; the migration CLI is
> `scripts/migrate_curriculum_v2.cjs` (`npm run migrate:curriculum-v2`).

![Curriculum data architecture](curriculum_architecture_v2.png)

---

## 1. Versioning

| Version | Meaning |
| --- | --- |
| `1.0.0` | The original document: years/semesters/books with per-book resources and progress. Still the shape of the live GitHub file until the owner commits the migration. |
| `2.0.0` | Adds the subject catalog, the chapter/lesson hierarchy and the extended book fields. **Every v1 field, identifier, resource link and progress record is preserved verbatim.** |

- Reads are version-safe: `ensureCurriculumV2(raw)` at every boundary
  migrates v1 documents in flight, so consumers always receive v2.0.
- Writes preserve the source version (a book-metadata PATCH onto a v1
  remote file stays v1 until the migration CLI is run).
- `loadCurriculum()` (the bundled SSG source) runs the full validator —
  v1 documents are rejected with the concrete problem list.

## 2. The hierarchy

### 2.1 Programme → Year → Semester (unchanged from v1)

`program` (id `dars-e-nizami-3yr-hanafi-barelvi`), 3 years with
`equivalent_stage` and the tool/core `study_ratio`, 6 semesters.

### 2.2 Subject — the v2 catalog

```ts
interface Subject {
  id: string;                    // unique slug, matches book.subject_slug
  arabic_title: string;          // الصرف — the science's own name
  urdu_title: string;            // صرف
  english_title: string;         // the display name used across the app
  description: string;          // editorial — starts empty
  learning_objectives: string[]; // editorial — starts empty
  programme_id: string;          // parent programme
  years: number[];               // years the subject is taught in (derived)
  book_ids: string[];            // associated books (derived)
  prerequisite_subject_ids: string[]; // empty — never invented
  display_order: number;         // order of first appearance
}
```

17 subjects are derived from the real book placements. Arabic/Urdu titles are
the sciences' standard names; descriptions, objectives and prerequisites are
**empty by design** — they are filled by the content studio (Prompt 11), never
by the migration. One identifier changed with cause: the v1 document mapped
both "Aqeedah" (Year 1) and "Aqeedah & Kalam" (Year 3) to the slug `aqeedah`;
v2 gives the Year 3 subject its own `aqeedah-kalam` id (the CLI warning
documents the single affected book, `y3-s5-aqeedah-nasafiyyah`).

### 2.3 Book — extended fields

All additions are optional in TypeScript and present with honest defaults in
the data: `description` (`""`), `academic_level` (the year's equivalent
stage), `learning_objectives` (`[]`), `prerequisite_book_ids` (`[]`),
`publication_edition` (`""`), `chapters` (`[]`), `chapter_refs` (`[]`).

### 2.4 Chapter

```ts
interface CurriculumChapter {
  id: string;            // globally unique across all books
  order: number;         // positive, duplicate-free within the book
  title: string;
  arabic_title?: string;
  urdu_title?: string;
  english_title?: string;
  introduction?: string;
  learning_objectives?: string[];
  lessons?: CurriculumLesson[];   // nested — chapters own their lessons
  references?: ChapterReference[]; // source_id → sources_directory
}
```

### 2.5 Lesson — stable IDs, structured content

```ts
interface CurriculumLesson {
  id: string;      // globally unique across all books and chapters
  order: number;
  title: string;
  arabic_title?: string;
  urdu_title?: string;
  summary?: string;
  blocks?: LessonBlock[];
}
```

`LessonBlock` is a discriminated union built for bilingual scholarship —
`heading`, `paragraph`, `arabic_quote`, `urdu_translation`, `list`,
`table`, `footnote`, `reference` — which is exactly the block set the
Prompt 11 lesson editor writes.

## 3. Validation invariants

`validateCurriculumHierarchy` (also appended to `validateCurriculum`) enforces:

1. Schema version is `2.x`; the subject catalog exists.
2. Subject IDs are unique; every book's `subject_slug` has a catalog entry.
3. Subject `book_ids` and `years` match the actual placements exactly
   (no stale catalog after a syllabus edit).
4. Chapter IDs and lesson IDs are globally unique across the document.
5. Chapter orders are positive and duplicate-free within each book.
6. Every reference `source_id` (book `chapter_refs` and chapter
   `references`) resolves into `sources_directory`.
7. Book prerequisites reference known books; subject prerequisites
   reference catalog subjects.

## 4. Migration

```bash
npm run migrate:curriculum-v2            # dry-run report on the bundled file
npm run migrate:curriculum-v2 -- --write # migrate in place
npm run migrate:curriculum-v2 -- --input old.json --output new.json
```

The CLI compiles the TypeScript libs (the same pipeline as the test
suites), runs the migration, prints the derived catalog, verifies the
integrity guarantees (book ids preserved, resources preserved, progress
preserved) and refuses to write anything that fails validation. Migration
is idempotent — v2 documents pass through untouched.

**Upgrading the live GitHub file:** the remote `main` branch still carries
v1; reads are normalized in flight, so nothing breaks. When the owner
publishes this work, the migrated file lands on `main` and the in-flight
migration simply becomes a no-op.

## 5. What was deliberately NOT done

- No chapters, lessons, subject descriptions, objectives or prerequisites
  were invented for the 35 classical books — the prompt forbids it, and the
  schema's empty-by-design defaults keep that honest until the editorial
  studio fills them.
- No route, API shape or progress semantics changed — book-level progress
  stays keyed by the same 35 identifiers with the same fields.
