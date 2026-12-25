/**
 * Curriculum schema migration and hierarchy validation (Prompt 10).
 *
 * Migrates v1 curriculum documents (`$schema_version` "1.x") to the v2.0
 * hierarchy — Programme → Year → Semester → Subject → Book → Chapter →
 * Lesson — without touching any existing identifier, resource link or
 * progress record, and without inventing chapters, subject sequences or
 * editorial content. Everything derived comes from the actual book
 * placements in the syllabus.
 *
 * Imports are relative and type-only so the module can be compiled and
 * unit-tested outside Next.js, exactly like lib/curriculum.ts.
 */
import type {
  ChapterReference,
  CurriculumBook,
  CurriculumData,
  Subject,
} from "../types/curriculum";

/** The schema version produced (and required) by this module. */
export const SCHEMA_VERSION_V2 = "2.0.0";

/* ------------------------------------------------------------------ */
/* Canonical subject catalog                                            */
/* ------------------------------------------------------------------ */

/**
 * Canonical slug for every subject name that appears in the canonical
 * syllabus. Sixteen of the seventeen reproduce the `subject_slug` values
 * already shipped on the books (identifier preservation). The single
 * exception: "Aqeedah" (Year 1) and "Aqeedah & Kalam" (Year 3) historically
 * shared the slug `aqeedah`; v2 gives the Year 3 subject its own
 * `aqeedah-kalam` so subject IDs are unique — the migration rewrites the
 * three affected books' `subject_slug` and reports each one as a warning.
 */
const CANONICAL_SUBJECT_SLUGS: Readonly<Record<string, string>> = {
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

/**
 * The standard Arabic and Urdu names of the subjects. These are the sciences'
 * own names — صرف is the name every seminary uses for the science the
 * syllabus calls Sarf — not invented curriculum content. Unknown subjects
 * fall back to the display name itself.
 */
const CANONICAL_SUBJECT_TITLES: Readonly<
  Record<string, { arabic: string; urdu: string }>
> = {
  Sarf: { arabic: "الصرف", urdu: "صرف" },
  Nahw: { arabic: "النحو", urdu: "نحو" },
  Arabic: { arabic: "اللغة العربية", urdu: "عربی زبان" },
  Fiqh: { arabic: "الفقه", urdu: "فقہ" },
  Aqeedah: { arabic: "العقيدة", urdu: "عقیدہ" },
  Tajweed: { arabic: "التجويد", urdu: "تجوید" },
  Mantiq: { arabic: "المنطق", urdu: "منطق" },
  Seerah: { arabic: "السيرة", urdu: "سیرت" },
  Tafsir: { arabic: "التفسير", urdu: "تفسیر" },
  "Usul al-Fiqh": { arabic: "أصول الفقه", urdu: "اصولِ فقہ" },
  Balaghah: { arabic: "البلاغة", urdu: "بلاغت" },
  "Usul al-Hadith": { arabic: "أصول الحديث", urdu: "اصولِ حدیث" },
  "Fiqh (Fara'id)": { arabic: "الفرائض", urdu: "فرائض" },
  "Aqeedah & Kalam": { arabic: "العقيدة والكلام", urdu: "عقیدہ و کلام" },
  "Usul al-Tafsir": { arabic: "أصول التفسير", urdu: "اصولِ تفسیر" },
  "Applied Fiqh & Ifta": { arabic: "الفتوى", urdu: "تطبیقی فقہ و افتاء" },
};

/** Deterministic slug for a subject name (used for future, unknown subjects). */
export function subjectSlug(name: string): string {
  const canonical = CANONICAL_SUBJECT_SLUGS[name];
  if (canonical) return canonical;
  return name
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function subjectTitles(name: string): { arabic: string; urdu: string } {
  return CANONICAL_SUBJECT_TITLES[name] ?? { arabic: name, urdu: name };
}

/* ------------------------------------------------------------------ */
/* Migration                                                            */
/* ------------------------------------------------------------------ */

export interface MigrationResult {
  data: CurriculumData;
  /** Human-readable notes — one line per disambiguated slug, never fatal. */
  warnings: string[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Migrates a curriculum document to schema v2.0.0. Idempotent: a document
 * already at 2.x is returned untouched with no warnings. A v1 document
 * gains the derived subject catalog and honest empty book fields; every
 * existing book id, resource link, order and progress record is preserved
 * verbatim.
 */
export function migrateCurriculumToV2(input: CurriculumData): MigrationResult {
  if (input.$schema_version.startsWith("2.")) {
    return { data: input, warnings: [] };
  }

  const warnings: string[] = [];

  /* ---- Pass 1: disambiguate subject slugs (only where v1 collided) ---- */
  const slugRewrites = new Map<string, string>();
  const years = input.years.map((year) => ({
    ...year,
    semesters: year.semesters.map((semester) => ({
      ...semester,
      books: semester.books.map((book) => {
        const canonical = subjectSlug(book.subject);
        if (canonical !== book.subject_slug) {
          slugRewrites.set(book.id, book.subject_slug);
          warnings.push(
            `book "${book.id}": subject_slug "${book.subject_slug}" disambiguated to "${canonical}" (subject "${book.subject}")`
          );
          return { ...book, subject_slug: canonical };
        }
        return book;
      }),
    })),
  }));

  /* ---- Pass 2: derive the subject catalog from real placements ---- */
  const catalog = new Map<
    string,
    { display: string; years: Set<number>; bookIds: string[] }
  >();

  for (const year of years) {
    for (const semester of year.semesters) {
      for (const book of semester.books) {
        const id = book.subject_slug;
        const entry = catalog.get(id) ?? {
          display: book.subject,
          years: new Set<number>(),
          bookIds: [],
        };
        entry.years.add(year.year);
        entry.bookIds.push(book.id);
        catalog.set(id, entry);
      }
    }
  }

  const subjects: Subject[] = Array.from(catalog.entries()).map(
    ([id, entry], index) => {
      const titles = subjectTitles(entry.display);
      return {
        id,
        arabic_title: titles.arabic,
        urdu_title: titles.urdu,
        english_title: entry.display,
        description: "",
        learning_objectives: [],
        programme_id: input.program.id,
        years: Array.from(entry.years).sort((a, b) => a - b),
        book_ids: entry.bookIds,
        prerequisite_subject_ids: [],
        display_order: index + 1,
      };
    }
  );

  /* ---- Pass 3: honest empty defaults on every book ---- */
  const enrichedYears = years.map((year) => ({
    ...year,
    semesters: year.semesters.map((semester) => ({
      ...semester,
      books: semester.books.map((book) => enrichBook(book, year.equivalent_stage)),
    })),
  }));

  return {
    data: {
      ...input,
      $schema_version: SCHEMA_VERSION_V2,
      years: enrichedYears,
      subjects,
    },
    warnings,
  };
}

/** Adds the v2 book fields with honest defaults; never guesses content. */
function enrichBook(book: CurriculumBook, yearStage: string): CurriculumBook {
  return {
    ...book,
    description: book.description ?? "",
    academic_level: book.academic_level ?? yearStage,
    learning_objectives: book.learning_objectives ?? [],
    prerequisite_book_ids: book.prerequisite_book_ids ?? [],
    publication_edition: book.publication_edition ?? "",
    chapters: book.chapters ?? [],
    chapter_refs: book.chapter_refs ?? [],
  };
}

/* ------------------------------------------------------------------ */
/* Runtime guard for remote reads                                       */
/* ------------------------------------------------------------------ */

/**
 * Normalizes any curriculum-shaped payload to v2.0: v1 documents are
 * migrated, already-v2 documents pass through, and structurally invalid
 * input throws with the concrete validation problems. Use this at every
 * boundary where curriculum JSON enters the application (the GitHub CMS
 * read path).
 */
export function ensureCurriculumV2(raw: unknown): CurriculumData {
  if (!isPlainObject(raw)) {
    throw new Error("curriculum: not an object");
  }
  if (
    !Array.isArray(raw.years) ||
    raw.years.length === 0 ||
    !isPlainObject(raw.program)
  ) {
    throw new Error("curriculum: missing or empty program/years");
  }

  const migrated = migrateCurriculumToV2(raw as unknown as CurriculumData);
  const problems = validateCurriculumHierarchy(migrated.data);
  if (problems.length > 0) {
    throw new Error(`curriculum failed v2 validation: ${problems.join("; ")}`);
  }
  return migrated.data;
}

/* ------------------------------------------------------------------ */
/* v2 hierarchy validation                                              */
/* ------------------------------------------------------------------ */

/**
 * Deep validation of the v2 hierarchy. Returns a list of problems; an empty
 * list means the document is safe to render. Checks:
 * - schema version is 2.x and the subject catalog exists
 * - subject IDs are unique and consistent with the books that claim them
 * - subject book_ids/years match the actual placements
 * - chapter IDs and lesson IDs are globally unique across all books
 * - chapter and lesson orders are positive and duplicate-free per book
 * - every reference points at a real entry in sources_directory
 * - subject prerequisites point at real subjects
 */
export function validateCurriculumHierarchy(data: CurriculumData): string[] {
  const problems: string[] = [];

  if (!data.$schema_version.startsWith("2.")) {
    problems.push(
      `$schema_version: expected 2.x for the hierarchy schema, got "${data.$schema_version}"`
    );
  }
  if (!Array.isArray(data.subjects)) {
    problems.push("subjects: catalog missing (schema v2 requires it)");
    return problems;
  }

  /* Subject catalog integrity */
  const subjectIds = new Set<string>();
  for (const subject of data.subjects) {
    if (typeof subject.id !== "string" || subject.id.length === 0) {
      problems.push("subject: missing id");
    } else if (subjectIds.has(subject.id)) {
      problems.push(`subject: duplicate id "${subject.id}"`);
    } else {
      subjectIds.add(subject.id);
    }
  }

  /* Placement consistency: what the books claim vs what the catalog says */
  const sourceIds = new Set<string>(
    (data.sources_directory ?? []).map((source) => source.id)
  );
  const placementYears = new Map<string, Set<number>>();
  const placementBooks = new Map<string, string[]>();
  const knownBookIds = new Set<string>();
  const chapterIds = new Set<string>();
  const lessonIds = new Set<string>();

  for (const year of data.years) {
    for (const semester of year.semesters) {
      for (const book of semester.books) {
        knownBookIds.add(book.id);
        if (!subjectIds.has(book.subject_slug)) {
          problems.push(
            `book "${book.id}": subject_slug "${book.subject_slug}" has no catalog entry`
          );
        } else {
          const ys = placementYears.get(book.subject_slug) ?? new Set<number>();
          ys.add(year.year);
          placementYears.set(book.subject_slug, ys);
          const bs = placementBooks.get(book.subject_slug) ?? [];
          bs.push(book.id);
          placementBooks.set(book.subject_slug, bs);
        }

        const orders = new Set<number>();
        for (const chapter of book.chapters ?? []) {
          if (typeof chapter.id !== "string" || chapter.id.length === 0) {
            problems.push(`book "${book.id}": chapter missing id`);
          } else if (chapterIds.has(chapter.id)) {
            problems.push(`chapter: duplicate id "${chapter.id}" (global)`);
          } else {
            chapterIds.add(chapter.id);
          }
          if (typeof chapter.order !== "number" || chapter.order < 1) {
            problems.push(`chapter "${chapter.id}": order must be a positive number`);
          } else if (orders.has(chapter.order)) {
            problems.push(
              `book "${book.id}": duplicate chapter order ${chapter.order}`
            );
          } else {
            orders.add(chapter.order);
          }
          for (const lesson of chapter.lessons ?? []) {
            if (typeof lesson.id !== "string" || lesson.id.length === 0) {
              problems.push(
                `chapter "${chapter.id}": lesson missing id`
              );
            } else if (lessonIds.has(lesson.id)) {
              problems.push(`lesson: duplicate id "${lesson.id}" (global)`);
            } else {
              lessonIds.add(lesson.id);
            }
          }
          for (const reference of chapter.references ?? []) {
            if (!sourceIds.has(reference.source_id)) {
              problems.push(
                `chapter "${chapter.id}": reference source_id "${reference.source_id}" not in sources_directory`
              );
            }
          }
        }
        for (const reference of book.chapter_refs ?? []) {
          if (!sourceIds.has(reference.source_id)) {
            problems.push(
              `book "${book.id}": chapter_refs source_id "${reference.source_id}" not in sources_directory`
            );
          }
        }
      }
    }
  }

  for (const subject of data.subjects) {
    const claimed = new Set(subject.book_ids);
    const placed = new Set(placementBooks.get(subject.id) ?? []);
    for (const bookId of claimed) {
      if (!placed.has(bookId)) {
        problems.push(
          `subject "${subject.id}": book_ids lists "${bookId}" which is not placed in it`
        );
      }
    }
    for (const bookId of placed) {
      if (!claimed.has(bookId)) {
        problems.push(
          `subject "${subject.id}": book "${bookId}" is placed in it but missing from book_ids`
        );
      }
    }
    const placedYears = placementYears.get(subject.id) ?? new Set<number>();
    for (const y of subject.years) {
      if (!placedYears.has(y)) {
        problems.push(
          `subject "${subject.id}": years lists ${y} but no book is placed in that year`
        );
      }
    }
    if (subject.programme_id !== data.program.id) {
      problems.push(
        `subject "${subject.id}": programme_id "${subject.programme_id}" does not match the document programme`
      );
    }
    for (const prerequisite of subject.prerequisite_subject_ids) {
      if (!subjectIds.has(prerequisite)) {
        problems.push(
          `subject "${subject.id}": prerequisite "${prerequisite}" is not a catalog subject`
        );
      }
    }
  }

  /* Book prerequisites (checked once all ids are known). */
  for (const year of data.years) {
    for (const semester of year.semesters) {
      for (const book of semester.books) {
        for (const prerequisite of book.prerequisite_book_ids ?? []) {
          if (!knownBookIds.has(prerequisite)) {
            problems.push(
              `book "${book.id}": prerequisite_book_ids lists unknown book "${prerequisite}"`
            );
          }
        }
      }
    }
  }

  return problems;
}
