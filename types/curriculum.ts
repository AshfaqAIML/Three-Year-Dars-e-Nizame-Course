/**
 * Strict schema for `data/dars_e_nizami_curriculum.json` — the canonical
 * three-year, six-semester, 35-book Dars-e-Nizami curriculum.
 *
 * Field names follow the actual JSON exactly (for example the resource slots
 * are `arabic_matn_pdf` and `urdu_sharh_pdf`). Raw data fields keep their
 * snake_case JSON names; derived helper types meant for React props use
 * camelCase.
 */

/** Lifecycle of studying a single book (`program.status_enum`). */
export type ProgressStatus =
  | "not_started"
  | "in_progress"
  | "revision"
  | "completed";

/** The role a book plays inside its semester. */
export type BookRole = "core_matn" | "sharh_companion" | "tafsir_reference";

/** Workspace reading themes (`data-theme` on <html>). */
export type ReadingTheme = "light" | "sepia" | "dark";

/** Tool sciences (fann) vs purpose/core (maqsad) split of a year, in percent. */
export interface StudyRatio {
  fann_tools_pct: number;
  maqsad_core_pct: number;
}

/** Top-level programme descriptor. */
export interface ProgramMeta {
  id: string;
  title: string;
  tradition: string;
  reference_boards: string[];
  duration_years: number;
  total_semesters: number;
  total_books: number;
  recommended_weekly_hours: number;
  pdf_base_path: string;
  status_enum: ProgressStatus[];
}

/** A verified external library the curriculum PDFs are sourced from. */
export interface SourceDirectoryItem {
  id: string;
  name: string;
  url: string;
  notes: string;
}

/**
 * A PDF asset slot on a book. `file_path` is the R2 object path,
 * `external_url` an override; `pages` is filled once the PDF is analyzed.
 */
export interface PdfAsset {
  available: boolean;
  file_path: string | null;
  external_url: string | null;
  pages: number | null;
  language?: string;
  sharh_title?: string | null;
}

/** A Dars lecture (playlist or series) attached to a book. */
export interface LectureResource {
  title: string;
  teacher: string;
  platform: string;
  url: string;
  total_lessons: number | null;
}

export interface BookResources {
  arabic_matn_pdf: PdfAsset;
  urdu_sharh_pdf: PdfAsset;
  lectures: LectureResource[];
  past_papers_pdf: string | PdfAsset | null;
}

/** Per-book study progress (later synced via the GitHub `study-data` branch). */
export interface BookProgress {
  status: ProgressStatus;
  percent_complete: number;
  current_page: number;
  completed_lessons: number;
  last_studied_at: string | null;
  notes: string;
}

/** A classical book studied within a semester. */
export interface CurriculumBook {
  id: string;
  order: number;
  subject: string;
  subject_slug: string;
  title: string;
  arabic_title: string;
  author: string;
  role: BookRole;
  darul_uloom_stage: string;
  focus: string;
  recommended_sources: string[];
  resources: BookResources;
  progress: BookProgress;
  /* ---------------- v2.0 hierarchy additions (Prompt 10) ----------------
     All optional so v1-shaped constructors keep compiling; the migration
     fills them with honest empty defaults (never invented content). */
  /** Prose description of the book (editorial, filled via the studio). */
  description?: string;
  /** Academic level of the book (defaults to its year's equivalent stage). */
  academic_level?: string;
  /** Learning objectives of the book (editorial). */
  learning_objectives?: string[];
  /** Books that should be studied before this one (editorial). */
  prerequisite_book_ids?: string[];
  /** Publication/edition metadata (free text naming the recommended print). */
  publication_edition?: string;
  /** Ordered chapters of the book — empty until catalogued (never invented). */
  chapters?: CurriculumChapter[];
  /** References from the book level into the sources directory. */
  chapter_refs?: ChapterReference[];
}

/* ------------------------------------------------------------------ */
/* v2.0 hierarchy: Subject → Book → Chapter → Lesson (Prompt 10)       */
/* ------------------------------------------------------------------ */

/** Script of a lesson block's text. */
export type LessonLanguage = "ar" | "ur" | "en";

/**
 * Structured educational content for a lesson — a discriminated block
 * union. The Prompt 11 lesson editor writes these blocks; the renderer
 * switches on `type`. Designed for bilingual (Urdu/Arabic) scholarship.
 */
export type LessonBlock =
  | { type: "heading"; text: string; level?: 1 | 2 | 3; language?: LessonLanguage }
  | { type: "paragraph"; text: string; language?: LessonLanguage }
  | { type: "arabic_quote"; text: string; source?: string }
  | { type: "urdu_translation"; text: string }
  | { type: "list"; ordered: boolean; items: string[]; language?: LessonLanguage }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "footnote"; marker: string; text: string }
  | { type: "reference"; source_id: string; pages?: string; note?: string };

/** A single lesson inside a chapter. IDs are globally unique across books. */
export interface CurriculumLesson {
  id: string;
  order: number;
  title: string;
  arabic_title?: string;
  urdu_title?: string;
  summary?: string;
  blocks?: LessonBlock[];
}

/** A reference into `sources_directory` (by source id) with locator info. */
export interface ChapterReference {
  source_id: string;
  pages?: string;
  note?: string;
}

/** An ordered chapter of a classical book, owning its lessons. */
export interface CurriculumChapter {
  id: string;
  order: number;
  title: string;
  arabic_title?: string;
  urdu_title?: string;
  english_title?: string;
  introduction?: string;
  learning_objectives?: string[];
  lessons?: CurriculumLesson[];
  references?: ChapterReference[];
}

/**
 * A subject of the programme (Sarf, Nahw, Fiqh, …) — the canonical catalog
 * derived from the actual book placements. `programme_id` is the parent
 * programme; `years` lists the academic years the subject is taught in
 * (derived from the syllabus, never invented); `book_ids` are the associated
 * books. Editorial fields (description, objectives, prerequisites) start
 * empty and are filled through the content studio.
 */
export interface Subject {
  id: string;
  arabic_title: string;
  urdu_title: string;
  english_title: string;
  description: string;
  learning_objectives: string[];
  programme_id: string;
  years: number[];
  book_ids: string[];
  prerequisite_subject_ids: string[];
  display_order: number;
}

export interface CurriculumSemester {
  semester: number;
  slug: string;
  title: string;
  books: CurriculumBook[];
}

export interface CurriculumYear {
  year: number;
  slug: string;
  title: string;
  equivalent_stage: string;
  study_ratio: StudyRatio;
  semesters: CurriculumSemester[];
}

/**
 * The canonical curriculum document (schema v2.0.0).
 *
 * v1 added years/semesters/books; v2.0 adds the subject catalog and the
 * chapter/lesson hierarchy while keeping every v1 field and identifier
 * unchanged. `subjects` is required — v1 documents are migrated on read by
 * `ensureCurriculumV2` (lib/curriculum-migration.ts).
 */
export interface CurriculumData {
  $schema_version: string;
  program: ProgramMeta;
  sources_directory: SourceDirectoryItem[];
  years: CurriculumYear[];
  subjects: Subject[];
}

/* ------------------------------------------------------------------ */
/* Derived helper types produced by lib/curriculum.ts                  */
/* ------------------------------------------------------------------ */

/** A book with its year/semester context flattened in. */
export interface FlattenedBook extends CurriculumBook {
  year: number;
  year_slug: string;
  year_title: string;
  year_stage: string;
  semester: number;
  semester_slug: string;
  semester_title: string;
}

/** Completion statistics for any collection of books. */
export interface CompletionStats {
  totalBooks: number;
  completed: number;
  inProgress: number;
  inRevision: number;
  notStarted: number;
  /** Share of books strictly marked "completed", 0–100. */
  booksCompletedPct: number;
  /** Weighted mean progress across books (a completed book counts as 100), 0–100. */
  weightedProgressPct: number;
  /** Books whose Arabic Matn PDF is present and resolvable. */
  matnReady: number;
  /** Books whose Urdu Sharh PDF is present and resolvable. */
  sharhReady: number;
  /** Books with at least one attached lecture entry. */
  withLectures: number;
}

export interface SemesterStats extends CompletionStats {
  year: number;
  semester: number;
  slug: string;
  title: string;
}

export interface YearStats extends CompletionStats {
  year: number;
  slug: string;
  title: string;
  equivalentStage: string;
  semesters: SemesterStats[];
}

/** Per-year statistics plus the tool/core (fann/maqsad) study ratio. */
export interface YearSummaryItem extends YearStats {
  studyRatio: StudyRatio;
}

/** Live dashboard summary: overall, per-year and per-semester statistics. */
export interface CurriculumSummary {
  overall: CompletionStats;
  byYear: YearSummaryItem[];
  bySemester: SemesterStats[];
}

/** Lean, serializable book projection for the search modal (client side). */
export interface SearchBookItem {
  id: string;
  title: string;
  arabicTitle: string;
  subject: string;
  author: string;
  year: number;
  semester: number;
  status: ProgressStatus;
  percentComplete: number;
}

/** Year/semester navigation projection for the sidebar (client side). */
export interface NavYearItem {
  year: number;
  slug: string;
  title: string;
  semesters: NavSemesterItem[];
}

export interface NavSemesterItem {
  semester: number;
  slug: string;
  title: string;
}
