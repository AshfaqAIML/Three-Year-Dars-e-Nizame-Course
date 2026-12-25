import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { computeCurriculumSummary, flattenBooks, loadCurriculum } from "@/lib/curriculum";
import { buildProgramFacts, WORKSPACE_URL } from "@/lib/site";
import type { FlattenedBook } from "@/types/curriculum";

export const metadata: Metadata = {
  title: "Curriculum",
  description:
    "The complete three-year Dars-e-Nizami curriculum: every semester, subject and classical book with its author — 35 texts from Nisab-us-Sarf to the Sahih collections.",
};

/**
 * Public curriculum page: structured year and semester overview, subject
 * navigation and book discovery. Fully data-driven from the canonical
 * syllabus JSON; every book links into the study reader.
 */
export default function CurriculumPage() {
  const curriculum = loadCurriculum();
  const facts = buildProgramFacts(curriculum);
  const years = computeCurriculumSummary(curriculum).byYear;
  const books = flattenBooks(curriculum);

  return (
    <div>
      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-content px-4 py-14 sm:px-6 sm:py-16">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">
            Curriculum
          </p>
          <h1 className="mt-3 text-3xl font-bold leading-tight text-foreground sm:text-4xl">
            The complete syllabus
          </h1>
          <p className="mt-3 font-urdu text-lg leading-[2.2] text-muted" dir="rtl" lang="ur">
            مکمل نصابِ تعلیم — سال بہ سال، سمیسٹر بہ سمیسٹر
          </p>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted">
            All {facts.totalBooks} books of the three-year programme, arranged
            by year and semester. Select any book to open its library entry and
            study page — the reader, Dars player and Takrar notes live there.
          </p>
          <nav aria-label="Jump to year" className="mt-6 flex flex-wrap gap-2">
            {years.map((year) => (
              <a
                key={year.slug}
                href={`#year-${year.year}`}
                className="rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-primary transition-colors hover:border-gold hover:bg-surface-muted"
              >
                Year {year.year}
                <span className="ml-1.5 font-normal text-muted">
                  {year.totalBooks} books
                </span>
              </a>
            ))}
          </nav>
        </div>
      </section>

      <div className="mx-auto max-w-content px-4 py-14 sm:px-6">
        {years.map((year) => {
          const yearBooks = books.filter((book) => book.year === year.year);
          const subjectsBySemester = year.semesters.map((semester) => ({
            semester,
            books: yearBooks.filter((book) => book.semester === semester.semester),
          }));

          return (
            <section
              key={year.slug}
              id={`year-${year.year}`}
              aria-labelledby={`year-${year.year}-heading`}
              className="scroll-mt-24 border-b border-border py-10 first:pt-0 last:border-b-0"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gold">
                    Year {year.year} · {year.equivalentStage}
                  </p>
                  <h2
                    id={`year-${year.year}-heading`}
                    className="mt-1.5 text-2xl font-bold text-foreground"
                  >
                    {year.title.replace(/^Year \d+:\s*/, "")}
                  </h2>
                </div>
                <p className="text-sm text-muted">
                  {year.totalBooks} books · {year.semesters.length} semesters ·
                  tools/core {year.studyRatio.fann_tools_pct}%/
                  {year.studyRatio.maqsad_core_pct}%
                </p>
              </div>

              <div className="mt-6 space-y-6">
                {subjectsBySemester.map(({ semester, books: semesterBooks }) => (
                  <div
                    key={semester.slug}
                    className="rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-6"
                  >
                    <h3 className="text-sm font-bold uppercase tracking-wider text-primary">
                      {semester.title}
                    </h3>
                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      {semesterBooks.map((book) => (
                        <BookRow key={book.id} book={book} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <section className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-content flex-col items-start gap-4 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between">
          <p className="max-w-xl text-base leading-relaxed text-muted">
            Ready to study? The workspace opens the reader for any of these
            books, with your place kept in each one.
          </p>
          <Link
            href={WORKSPACE_URL}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-card transition-colors hover:bg-primary/90"
          >
            <BookOpen className="h-4 w-4" aria-hidden />
            Open the workspace
          </Link>
        </div>
      </section>
    </div>
  );
}

function BookRow({ book }: { book: FlattenedBook }) {
  return (
    <Link
      href={`/study/${book.id}`}
      className="group flex items-start justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3.5 transition-colors hover:border-gold/60 hover:bg-surface-muted/60"
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-foreground group-hover:text-primary">
          {book.title}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted">
          {book.author}
        </span>
        <span
          className="mt-1 block truncate font-arabic text-sm leading-relaxed text-gold"
          dir="rtl"
          lang="ar"
        >
          {book.arabic_title}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1.5">
        <span className="rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-muted">
          {book.subject}
        </span>
        <ArrowRight
          className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
          aria-hidden
        />
      </span>
    </Link>
  );
}
