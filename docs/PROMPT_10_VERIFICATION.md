# Prompt 10 Verification — Advanced Curriculum Hierarchy & Data Architecture

> **Advanced Development Series — Prompt 10 implementation & verification.**
> Date: 2026-12-25. Baseline: Prompt 9 restored (`c9af2ab`).
>
> **Published:** the owner authorised the push on 2026-12-25 — `main` at
> `d6af5eb` is live on GitHub and (via the GitHub-connected Vercel project) in
> production at three-year-dars-e-nizame-course.vercel.app: all ten public
> pages, `/dashboard`, the 308 legacy redirect, anonymous notes redaction,
> the security-header suite and the live `2.0.0` / 17-subject API all
> verified against the production URL.

---

## 1. What was built

### 1.1 Versioned schema v2.0.0 (`types/curriculum.ts`)

The full required hierarchy — Programme → Year → Semester → Subject → Book →
Chapter → Lesson — with strict TypeScript interfaces:

- **`Subject`** catalog: unique id, Arabic/Urdu/English titles, description,
  learning objectives, parent `programme_id`, derived `years[]` and
  `book_ids[]`, `prerequisite_subject_ids` (empty — never invented) and
  `display_order`.
- **`CurriculumBook`** extended with `description`, `academic_level`,
  `learning_objectives`, `prerequisite_book_ids`, `publication_edition`,
  `chapters`, `chapter_refs` — all optional, filled with honest defaults.
- **`CurriculumChapter`**: ordered, trilingual titles, introduction,
  objectives, nested lessons, references into `sources_directory`.
- **`CurriculumLesson`** with stable unique ids and **`LessonBlock`** — the
  discriminated block union (heading / paragraph / arabic_quote /
  urdu_translation / list / table / footnote / reference) designed for the
  Prompt 11 bilingual lesson editor.

### 1.2 Migration & validation (`lib/curriculum-migration.ts`)

- `migrateCurriculumToV2` — idempotent v1→v2 migration. Derives the subject
  catalog from the real book placements (17 subjects with correct year spans
  and book lists); preserves every book identifier, resource link, order and
  progress record verbatim; never invents chapters, sequences or editorial
  content.
- `ensureCurriculumV2` — the runtime boundary guard: migrates remote v1
  documents in flight, rejects garbage, always serves v2. Wired into
  `GET /api/curriculum`.
- `validateCurriculumHierarchy` — deep validation appended to
  `validateCurriculum`: subject/chapter/lesson global ID uniqueness,
  placement consistency, order integrity, reference and prerequisite
  integrity.
- One documented identifier disambiguation: "Aqeedah & Kalam" gets its own
  `aqeedah-kalam` subject id (v1 collided with "Aqeedah" on `aqeedah`) —
  reported as a CLI warning, single affected book.

### 1.3 Migration CLI (`scripts/migrate_curriculum_v2.cjs`)

`npm run migrate:curriculum-v2` — dry-run report with the derived catalog and
integrity verification; `--write` migrates in place (refusing to write
anything invalid); `--input/--output` for arbitrary documents. The bundled
`data/dars_e_nizami_curriculum.json` is now at **2.0.0**.

### 1.4 Documentation

- `docs/CURRICULUM_SCHEMA_V2.md` — the schema reference: interfaces,
  invariants, migration guide, and what was deliberately not done.
- `docs/curriculum_architecture_v2.png` — the curriculum architecture
  diagram (hierarchy chain, sources → normalization → API pipeline,
  consumers, invariants), rendered via headless Chromium and verified
  programmatically for zero element overflow.

## 2. Verification results (executed 2026-12-25)

| Check | Result |
| --- | --- |
| `tsc --noEmit` (strict) | ✅ clean |
| `next lint` | ✅ no warnings or errors |
| Unit suites p2–p10 | ✅ 25+33+15+13+15+9+12+**12** = **134/134** (no regressions + the new Prompt 10 suite) |
| **New suite `test_prompt10_hierarchy.cjs`** | ✅ **12/12** — slug canonicalisation (16 preserved + 1 disambiguation + deterministic fallback), full id/order/resource/progress preservation, 17-subject catalog consistency (book_ids & years independently re-derived), honest empty defaults, idempotence, `ensureCurriculumV2` (migrate / passthrough / reject garbage), populated chapter+lesson fixture with every block type validates cleanly, duplicate subject/chapter/lesson IDs each rejected, broken orders / unknown references / placement mismatches / unknown prerequisites each rejected, strict rejection of v1 by `validateCurriculum`, legacy consumers (`flattenBooks`, `computeCurriculumSummary`, `buildSearchIndex`, `buildNavYears`) unchanged |
| Migration CLI dry-run + write on the bundled file | ✅ 35/35 books, resources preserved, progress preserved, 17 subjects, validation PASSED |
| Production build | ✅ 51 pages (unchanged route map) |
| **Live in-flight migration** (real GitHub backend, remote file still v1.0.0) | ✅ `GET /api/curriculum` returns `$schema_version 2.0.0` with 17 subjects; anonymous notes redaction intact |
| Browser suite p9 (regression) | ✅ 30/30 |
| Browser suites p4 / p5 / p6 (regression) | ✅ 10/10 · 13/13 · 22/22 |
| Architecture diagram | ✅ 2880×2604 px, non-blank (0.352 non-white), zero element overflow, no horizontal scroll |

### Technical-requirement checklist (from the prompt)

| Requirement | Status |
| --- | --- |
| Programme → Year → Semester → Subject → Book → Chapter → Lesson, data-driven | ✅ full interfaces; all counts render from the JSON |
| Subject: id / Arabic / Urdu / English titles / description / objectives / parent programme & year / books / prerequisites / display order | ✅ all fields present (editorial fields empty by design) |
| Book: description / academic level / objectives / prerequisites / resources / chapter references / publication & edition metadata | ✅ all fields present |
| Chapter: ordered / trilingual titles / introductions / objectives / linked lessons / references | ✅ all fields present |
| Lesson: stable unique IDs, structured content | ✅ + validated global uniqueness |
| Versioned schema / strict interfaces / validated imports / safe migration | ✅ 2.0.0 / strict / validator / idempotent + boundary guard |
| Maintain all existing book identifiers | ✅ 35/35 preserved (tested) |
| Preserve all existing resource links | ✅ deep-compared (tested) |
| Keep original book-level progress functional | ✅ untouched + verified live |
| Prevent duplicate subject/chapter/lesson IDs | ✅ validator + tests |
| Existing GitHub CMS retained | ✅ unchanged; remote v1 normalized in flight |
| No invented chapters or subject sequences | ✅ empty by design, enforced |
| Future expansion without code changes | ✅ new books/subjects auto-derive; future subjects slug deterministically; chapter fixtures validate without code changes |

**Deliverables:** updated schema ✅ · migration scripts ✅ (`lib/curriculum-migration.ts` + CLI) · schema validation tests ✅ (12-check suite) · updated documentation ✅ (schema reference + this report) · curriculum architecture diagram ✅ (PNG, embedded in the schema reference).

## 3. Note on the aqeedah-kalam disambiguation

The only identifier change in the entire migration, made because v1 itself
was inconsistent: two different subjects shared one slug. The change is
localized to `subject_slug` (a display/nav field that no existing code keys
on — verified by grep and the green suites), documented as a CLI warning,
and covered by tests on both sides. Book identifiers — the stable contract
with progress, R2 paths and deep links — are untouched.
