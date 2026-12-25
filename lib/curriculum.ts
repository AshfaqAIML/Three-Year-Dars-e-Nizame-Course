/**
 * Curriculum loading and statistics helpers (Prompt 1).
 *
 * The canonical syllabus is the bundled `data/dars_e_nizami_curriculum.json`.
 * Later prompts in the series extend loading with the GitHub CMS (live JSON on
 * the `main` branch, falling back to this bundled file) while keeping these
 * pure helpers unchanged.
 *
 * Imports are relative on purpose so the module can also be compiled and
 * unit-tested outside Next.js.
 */
import rawCurriculum from "../data/dars_e_nizami_curriculum.json";
import { validateCurriculumHierarchy } from "./curriculum-migration";
import type {
  BookProgress,
  CompletionStats,
  CurriculumBook,
  CurriculumData,
  CurriculumSemester,
  CurriculumSummary,
  CurriculumYear,
  FlattenedBook,
  NavSemesterItem,
  NavYearItem,
  PdfAsset,
  ProgressStatus,
  SearchBookItem,
  SemesterStats,
  YearStats,
  YearSummaryItem,
} from "../types/curriculum";

/** Human labels for each `ProgressStatus`. */
export const STATUS_LABELS: Record<ProgressStatus, string> = {
  not_started: "Not Started",
  in_progress: "In Progress",
  revision: "Revision",
  completed: "Completed",
};

let cachedCurriculum: CurriculumData | null = null;

/** Clamps a percentage into the 0–100 integer range. */
export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Structural validation of the raw syllabus JSON. Returns a list of problems;
 * an empty list means the data is safe to render.
 */
export function validateCurriculum(data: CurriculumData): string[] {
  const problems: string[] = [];

  if (!data || typeof data !== "object") {
    return ["curriculum: not an object"];
  }
  if (typeof data.$schema_version !== "string" || data.$schema_version.length === 0) {
    problems.push("$schema_version: missing or not a string");
  }
  const program = data.program;
  if (!program || typeof program !== "object") {
    problems.push("program: missing");
    return problems;
  }
  if (!Array.isArray(program.status_enum) || program.status_enum.length === 0) {
    problems.push("program.status_enum: missing or empty");
  }
  if (!Array.isArray(data.years) || data.years.length === 0) {
    problems.push("years: missing or empty");
    return problems;
  }

  const semesterCount = data.years.reduce(
    (sum, y) => sum + (y.semesters?.length ?? 0),
    0
  );
  if (program.total_semesters !== semesterCount) {
    problems.push(
      `program.total_semesters (${program.total_semesters}) does not match the semesters found (${semesterCount})`
    );
  }

  const seenIds = new Set<string>();
  const seenOrders = new Set<number>();
  let bookCount = 0;

  for (const year of data.years) {
    if (typeof year.year !== "number" || typeof year.slug !== "string") {
      problems.push(`year: "year"/"slug" missing (${JSON.stringify(year.slug)})`);
    }
    for (const semester of year.semesters ?? []) {
      for (const book of semester.books ?? []) {
        bookCount += 1;
        if (typeof book.id !== "string" || book.id.length === 0) {
          problems.push(`book ${book.order}: missing id`);
        } else if (seenIds.has(book.id)) {
          problems.push(`book: duplicate id "${book.id}"`);
        } else {
          seenIds.add(book.id);
        }
        if (typeof book.order === "number") {
          if (seenOrders.has(book.order)) {
            problems.push(`book "${book.id}": duplicate order ${book.order}`);
          }
          seenOrders.add(book.order);
        } else {
          problems.push(`book "${book.id}": order is not a number`);
        }
        if (!book.progress || !book.resources) {
          problems.push(`book "${book.id}": progress/resources missing`);
          continue;
        }
        if (!program.status_enum.includes(book.progress.status)) {
          problems.push(
            `book "${book.id}": status "${book.progress.status}" not in program.status_enum`
          );
        }
        const pct = book.progress.percent_complete;
        if (typeof pct !== "number" || pct < 0 || pct > 100) {
          problems.push(`book "${book.id}": percent_complete out of range (${pct})`);
        }
        if (
          typeof book.progress.current_page !== "number" ||
          book.progress.current_page < 0
        ) {
          problems.push(`book "${book.id}": current_page is negative or missing`);
        }
      }
    }
  }

  if (program.total_books !== bookCount) {
    problems.push(
      `program.total_books (${program.total_books}) does not match the books found (${bookCount})`
    );
  }

  /* v2.0 hierarchy (Prompt 10): subject catalog, chapter/lesson ID
     uniqueness, reference integrity. Reported alongside the v1 checks. */
  problems.push(...validateCurriculumHierarchy(data));

  return problems;
}

/**
 * Loads the syllabus, validating it once. Throws with the full problem list
 * if the bundled JSON ever stops matching the schema.
 */
export function loadCurriculum(): CurriculumData {
  if (cachedCurriculum) return cachedCurriculum;
  const data = rawCurriculum as unknown as CurriculumData;
  const problems = validateCurriculum(data);
  if (problems.length > 0) {
    throw new Error(
      `Invalid curriculum data:\n- ${problems.join("\n- ")}`
    );
  }
  cachedCurriculum = data;
  return data;
}

/**
 * Flattens every book across all years and semesters, attaching its
 * year/semester context, sorted by the global `order` field.
 */
export function flattenBooks(data: CurriculumData): FlattenedBook[] {
  const flattened: FlattenedBook[] = [];
  for (const year of data.years) {
    for (const semester of year.semesters) {
      for (const book of semester.books) {
        flattened.push({
          ...book,
          year: year.year,
          year_slug: year.slug,
          year_title: year.title,
          year_stage: year.equivalent_stage,
          semester: semester.semester,
          semester_slug: semester.slug,
          semester_title: semester.title,
        });
      }
    }
  }
  return flattened.sort((a, b) => a.order - b.order);
}

/** Looks up a single flattened book by its unique ID. */
export function getBookById(
  data: CurriculumData,
  bookId: string
): FlattenedBook | null {
  return flattenBooks(data).find((book) => book.id === bookId) ?? null;
}

/** Returns the flattened books of one year/semester pair. */
export function getSemesterBooks(
  data: CurriculumData,
  year: number,
  semester: number
): FlattenedBook[] {
  return flattenBooks(data).filter(
    (book) => book.year === year && book.semester === semester
  );
}

/**
 * Effective progress percent for a book: a "completed" book always counts as
 * 100; anything else uses its stored `percent_complete` clamped to 0–100.
 */
function effectivePercent(progress: BookProgress): number {
  if (progress.status === "completed") return 100;
  return clampPercent(progress.percent_complete);
}

/**
 * Resolves a PDF asset to a usable URL (`external_url` first, then
 * `file_path`), tolerating plain string URLs and empty values.
 */
export function resolvePdfUrl(
  asset: string | PdfAsset | null | undefined
): string | null {
  if (!asset) return null;
  if (typeof asset === "string") {
    const trimmed = asset.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  const external = asset.external_url?.trim();
  if (external && external.length > 0) return external;
  const filePath = asset.file_path?.trim();
  if (filePath && filePath.length > 0) return filePath;
  return null;
}

function pdfIsReady(asset: PdfAsset): boolean {
  return asset.available && resolvePdfUrl(asset) !== null;
}

/** Computes completion and resource-readiness statistics for a book list. */
export function computeStats(books: readonly CurriculumBook[]): CompletionStats {
  let completed = 0;
  let inProgress = 0;
  let inRevision = 0;
  let notStarted = 0;
  let weightedSum = 0;
  let matnReady = 0;
  let sharhReady = 0;
  let withLectures = 0;

  for (const book of books) {
    switch (book.progress.status) {
      case "completed":
        completed += 1;
        break;
      case "in_progress":
        inProgress += 1;
        break;
      case "revision":
        inRevision += 1;
        break;
      default:
        notStarted += 1;
        break;
    }
    weightedSum += effectivePercent(book.progress);

    if (pdfIsReady(book.resources.arabic_matn_pdf)) matnReady += 1;
    if (pdfIsReady(book.resources.urdu_sharh_pdf)) sharhReady += 1;
    if (book.resources.lectures.length > 0) withLectures += 1;
  }

  const totalBooks = books.length;
  return {
    totalBooks,
    completed,
    inProgress,
    inRevision,
    notStarted,
    booksCompletedPct:
      totalBooks === 0 ? 0 : Math.round((completed / totalBooks) * 100),
    weightedProgressPct:
      totalBooks === 0 ? 0 : Math.round(weightedSum / totalBooks),
    matnReady,
    sharhReady,
    withLectures,
  };
}

function semesterStats(
  year: CurriculumYear,
  semester: CurriculumSemester
): SemesterStats {
  return {
    year: year.year,
    semester: semester.semester,
    slug: semester.slug,
    title: semester.title,
    ...computeStats(semester.books),
  };
}

/** Per-year statistics with nested per-semester statistics. */
export function computeYearStats(data: CurriculumData): YearStats[] {
  return data.years.map((year) => {
    const semesters = year.semesters.map((semester) =>
      semesterStats(year, semester)
    );
    const yearBooks = year.semesters.flatMap((semester) => semester.books);
    return {
      year: year.year,
      slug: year.slug,
      title: year.title,
      equivalentStage: year.equivalent_stage,
      semesters,
      ...computeStats(yearBooks),
    };
  });
}

/** Weighted completion statistics across the whole curriculum. */
export function computeOverallStats(data: CurriculumData): CompletionStats {
  return computeStats(flattenBooks(data));
}

/**
 * Materializes live study-progress overrides over the flattened syllabus so
 * statistics reflect what the student actually recorded (localStorage /
 * GitHub `study-data`), not just the bundled defaults.
 */
function materializeProgress(
  books: readonly FlattenedBook[],
  progressByBook: Readonly<Record<string, BookProgress>>
): FlattenedBook[] {
  return books.map((book) => {
    const override = progressByBook[book.id];
    return override ? { ...book, progress: override } : book;
  });
}

/**
 * Full dashboard summary with live progress overrides applied: overall,
 * per-year (including each year's fann/maqsad study ratio) and per-semester
 * weighted completion statistics.
 */
export function computeCurriculumSummary(
  data: CurriculumData,
  progressByBook: Readonly<Record<string, BookProgress>> = {}
): CurriculumSummary {
  const books = materializeProgress(flattenBooks(data), progressByBook);
  const bySemester: SemesterStats[] = [];

  const byYear: YearSummaryItem[] = data.years.map((year) => {
    const yearBooks = books.filter((book) => book.year === year.year);
    const semesters = year.semesters.map((semester) => ({
      year: year.year,
      semester: semester.semester,
      slug: semester.slug,
      title: semester.title,
      ...computeStats(yearBooks.filter((book) => book.semester === semester.semester)),
    }));
    bySemester.push(...semesters);

    return {
      year: year.year,
      slug: year.slug,
      title: year.title,
      equivalentStage: year.equivalent_stage,
      studyRatio: year.study_ratio,
      semesters,
      ...computeStats(yearBooks),
    };
  });

  return { overall: computeStats(books), byYear, bySemester };
}

/** Lean projection of every book for the global search modal. */
export function buildSearchIndex(data: CurriculumData): SearchBookItem[] {
  return flattenBooks(data).map((book) => ({
    id: book.id,
    title: book.title,
    arabicTitle: book.arabic_title,
    subject: book.subject,
    author: book.author,
    year: book.year,
    semester: book.semester,
    status: book.progress.status,
    percentComplete: book.progress.percent_complete,
  }));
}

/** Year/semester projection for the sidebar navigation. */
export function buildNavYears(data: CurriculumData): NavYearItem[] {
  return data.years.map((year) => {
    const semesters: NavSemesterItem[] = year.semesters.map((semester) => ({
      semester: semester.semester,
      slug: semester.slug,
      title: semester.title,
    }));
    return {
      year: year.year,
      slug: year.slug,
      title: year.title,
      semesters,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Takrar notes privacy (Prompt 9)                                     */
/* ------------------------------------------------------------------ */

/**
 * Returns a copy of a progress map with every book's Takrar `notes` field
 * emptied. Used by the public read APIs: study notes are personal writing
 * and must only be returned to the administrator session (TD-02).
 */
export function redactProgressNotes(
  books: Readonly<Record<string, BookProgress>>
): Record<string, BookProgress> {
  const redacted: Record<string, BookProgress> = {};
  for (const [bookId, progress] of Object.entries(books)) {
    redacted[bookId] =
      progress.notes && progress.notes.length > 0
        ? { ...progress, notes: "" }
        : progress;
  }
  return redacted;
}

/**
 * Returns a copy of the curriculum tree with every book's Takrar notes
 * emptied, for unauthenticated API reads. The input is never mutated.
 */
export function redactCurriculumNotes(data: CurriculumData): CurriculumData {
  return {
    ...data,
    years: data.years.map((year) => ({
      ...year,
      semesters: year.semesters.map((semester) => ({
        ...semester,
        books: semester.books.map((book) =>
          book.progress.notes && book.progress.notes.length > 0
            ? {
                ...book,
                progress: { ...book.progress, notes: "" },
              }
            : book
        ),
      })),
    })),
  };
}
