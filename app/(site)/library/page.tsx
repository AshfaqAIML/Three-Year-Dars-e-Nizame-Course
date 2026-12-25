import type { Metadata } from "next";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  Clock,
  ExternalLink,
  FileText,
  Library as LibraryIcon,
  Layers,
  PlayCircle,
} from "lucide-react";
import { BackupExportCard } from "@/components/library/BackupExportCard";
import { flattenBooks, loadCurriculum, resolvePdfUrl } from "@/lib/curriculum";
import {
  WEEKLY_STUDY_SCHEDULE,
  getUrlHostname,
  isSafeHttpUrl,
  resolveBookSources,
} from "@/lib/sources";
import { cn } from "@/lib/utils";
import { buildProgramFacts } from "@/lib/site";
import type { FlattenedBook } from "@/types/curriculum";

export const metadata: Metadata = {
  title: "Digital Library",
  description:
    "Discover the classical texts of the Dars-e-Nizami curriculum: Arabic Matn, Urdu Sharh, Dars lectures and verified external libraries — with honest availability for every resource.",
};

/**
 * Public digital library: book discovery across the 35-book canon with true
 * resource availability, the verified source directory, the study-balance
 * progression, the weekly study schedule and downloadable syllabus backups.
 */
export default function LibraryPage() {
  const curriculum = loadCurriculum();
  const facts = buildProgramFacts(curriculum);
  const books = flattenBooks(curriculum);

  const matnAvailable = books.filter(
    (book) =>
      book.resources.arabic_matn_pdf.available &&
      resolvePdfUrl(book.resources.arabic_matn_pdf) !== null
  ).length;
  const sharhAvailable = books.filter(
    (book) =>
      book.resources.urdu_sharh_pdf.available &&
      resolvePdfUrl(book.resources.urdu_sharh_pdf) !== null
  ).length;
  const lecturesAvailable = books.filter(
    (book) =>
      book.resources.lectures.some((lecture) => lecture.url.trim().length > 0)
  ).length;

  // Count how many syllabus books map to each directory source
  const sourceUsageCount = new Map<string, number>();
  for (const book of books) {
    const matched = resolveBookSources(
      book.recommended_sources,
      curriculum.sources_directory
    );
    for (const src of matched) {
      sourceUsageCount.set(src.id, (sourceUsageCount.get(src.id) ?? 0) + 1);
    }
  }

  return (
    <div>
      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-content px-4 py-14 sm:px-6 sm:py-16">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">
            Digital library
          </p>
          <h1 className="mt-3 text-3xl font-bold leading-tight text-foreground sm:text-4xl">
            The classical book collection
          </h1>
          <p className="mt-3 font-urdu text-lg leading-[2.2] text-muted" dir="rtl" lang="ur">
            کتب کی ڈیجیٹل لائبریری
          </p>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted">
            Every book of the three-year curriculum, catalogued with its Arabic
            Matn, Urdu Sharh, Dars playlists and recommended published sources.
            Availability is shown exactly as it stands — a slot is only marked
            available once its file opens in the reader.
          </p>

          <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-4">
            <LibStat value={String(facts.totalBooks)} label="Books catalogued" />
            <LibStat value={String(matnAvailable)} label="Arabic Matn PDFs" />
            <LibStat value={String(sharhAvailable)} label="Urdu Sharh PDFs" />
            <LibStat value={String(lecturesAvailable)} label="Dars playlists attached" />
          </dl>
        </div>
      </section>

      {/* Book catalogue */}
      <section
        className="mx-auto max-w-content px-4 py-14 sm:px-6"
        aria-labelledby="catalogue-heading"
      >
        <h2 id="catalogue-heading" className="text-2xl font-bold text-foreground">
          Browse the canon by year
        </h2>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
          Select a book to open its study page — the reader, its resource
          slots, the Dars player and Takrar notes.
        </p>

        <div className="mt-8 space-y-8">
          {[1, 2, 3].map((year) => (
            <LibraryYearSection key={year} year={year} books={books} />
          ))}
        </div>
      </section>

      {/* Verified source directory */}
      <section
        className="border-y border-border bg-surface-muted/50"
        aria-labelledby="sources-heading"
      >
        <div className="mx-auto max-w-content px-4 py-14 sm:px-6">
          <div className="flex items-center gap-2">
            <LibraryIcon className="h-5 w-5 text-primary" aria-hidden />
            <h2 id="sources-heading" className="text-2xl font-bold text-foreground">
              Verified source libraries
            </h2>
          </div>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
            PDFs on this platform are gathered exclusively from these public
            repositories of classical Islamic texts. Each book&rsquo;s entry
            names the specific editions recommended from these libraries.
          </p>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {curriculum.sources_directory.map((source) => {
              const safeUrl = isSafeHttpUrl(source.url);
              const usageCount = sourceUsageCount.get(source.id) ?? 0;

              return (
                <article
                  key={source.id}
                  className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-6 shadow-card"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="text-base font-bold text-foreground">{source.name}</h3>
                      <span className="whitespace-nowrap rounded-full border border-border bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-primary">
                        {usageCount} book{usageCount === 1 ? "" : "s"} linked
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-muted">{source.notes}</p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-3">
                    <span className="truncate text-xs font-medium text-muted">
                      {getUrlHostname(source.url)}
                    </span>
                    {safeUrl ? (
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95"
                      >
                        Open library
                        <ExternalLink className="h-3 w-3" aria-hidden />
                      </a>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>

          {/* 3-Year study balance (tools vs core) */}
          <div className="mt-12 space-y-3">
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-primary" aria-hidden />
              <h3 className="text-lg font-bold text-foreground">
                Three-year study balance — tools to core
              </h3>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {curriculum.years.map((yearItem) => (
                <div
                  key={yearItem.slug}
                  className="space-y-2.5 rounded-2xl border border-border bg-surface p-5 shadow-card"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                      Year {yearItem.year}
                    </span>
                    <span className="text-[11px] font-medium text-muted">
                      {yearItem.equivalent_stage}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-foreground">
                    {yearItem.title.replace(/^Year \d+:\s*/, "")}
                  </p>
                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="font-medium text-primary">
                      Fann (tools): {yearItem.study_ratio.fann_tools_pct}%
                    </span>
                    <span className="font-medium text-gold">
                      Maqsad (core): {yearItem.study_ratio.maqsad_core_pct}%
                    </span>
                  </div>
                  <div
                    className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-muted"
                    role="img"
                    aria-label={`Year ${yearItem.year}: Fann ${yearItem.study_ratio.fann_tools_pct} percent, Maqsad ${yearItem.study_ratio.maqsad_core_pct} percent`}
                  >
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${yearItem.study_ratio.fann_tools_pct}%` }}
                    />
                    <div
                      className="h-full bg-gold"
                      style={{ width: `${yearItem.study_ratio.maqsad_core_pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Weekly study & Takrar schedule */}
          <div className="mt-12 space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-primary" aria-hidden />
                  <h3 className="text-lg font-bold text-foreground">
                    Weekly study &amp; Takrar schedule
                  </h3>
                </div>
                <p className="text-sm text-muted">
                  Six focused study days pairing instrumental sciences with
                  core texts, followed by a dedicated Day 7 Takrar — about{" "}
                  {facts.weeklyHours} hours weekly.
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground">
                <Clock className="h-4 w-4 text-gold" aria-hidden />
                Target: {facts.weeklyHours} hrs/week
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {WEEKLY_STUDY_SCHEDULE.map((entry) => {
                const isTakrar = entry.focusType === "takrar";
                return (
                  <article
                    key={entry.day}
                    className={cn(
                      "space-y-2.5 rounded-2xl border border-border bg-surface p-4 shadow-card sm:p-5",
                      isTakrar && "border-gold/60 bg-gold/10 md:col-span-2 xl:col-span-3"
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "rounded-md px-2 py-0.5 text-[11px] font-bold",
                            isTakrar
                              ? "bg-gold text-gold-foreground"
                              : "bg-primary/10 text-primary"
                          )}
                        >
                          {entry.day}
                        </span>
                        <h4 className="text-sm font-semibold text-foreground">
                          {entry.label}
                        </h4>
                      </div>
                      <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                        {entry.hours}
                      </span>
                    </div>
                    <div
                      className={cn(
                        "space-y-1.5 text-xs text-foreground/90",
                        isTakrar && "grid gap-3 space-y-0 md:grid-cols-2"
                      )}
                    >
                      <p>
                        <span className="font-semibold text-primary">Block 1: </span>
                        {entry.primaryBlock}
                      </p>
                      <p>
                        <span className="font-semibold text-gold">Block 2: </span>
                        {entry.secondaryBlock}
                      </p>
                    </div>
                    <p className="border-t border-border/70 pt-2 text-[11px] italic text-muted">
                      Tip: {entry.tip}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Backups */}
      <section className="mx-auto max-w-content px-4 py-14 sm:px-6" aria-labelledby="backup-heading">
        <h2 id="backup-heading" className="text-2xl font-bold text-foreground">
          Syllabus data &amp; backups
        </h2>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
          The curriculum itself is open data — the versioned syllabus JSON and
          your study progress can be exported at any time.
        </p>
        <div className="mt-6">
          <BackupExportCard fallbackCurriculum={curriculum} />
        </div>
      </section>
    </div>
  );
}

function LibraryYearSection({
  year,
  books,
}: {
  year: number;
  books: FlattenedBook[];
}) {
  const yearBooks = books.filter((book) => book.year === year);
  const semesters = Array.from(new Set(yearBooks.map((book) => book.semester)));

  return (
    <section aria-label={`Year ${year} books`} className="space-y-4">
      <h3 className="text-sm font-bold uppercase tracking-wider text-primary">
        Year {year}
        <span className="ml-2 font-normal normal-case text-muted">
          {yearBooks.length} books
        </span>
      </h3>
      <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
        <ul className="divide-y divide-border">
          {semesters.map((semester) =>
            yearBooks
              .filter((book) => book.semester === semester)
              .map((book) => <LibraryBookRow key={book.id} book={book} />)
          )}
        </ul>
      </div>
    </section>
  );
}

function LibraryBookRow({ book }: { book: FlattenedBook }) {
  const matn = book.resources.arabic_matn_pdf;
  const sharh = book.resources.urdu_sharh_pdf;
  const lecture =
    book.resources.lectures.find((entry) => entry.url.trim().length > 0) ??
    null;

  return (
    <li>
      <Link
        href={`/study/${book.id}`}
        className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-surface-muted/60 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-foreground">
            {book.title}
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">
            {book.subject} · {book.author}
          </span>
          <span
            className="mt-1 block truncate font-arabic text-sm leading-relaxed text-gold"
            dir="rtl"
            lang="ar"
          >
            {book.arabic_title}
          </span>
        </span>

        <span className="flex shrink-0 flex-wrap items-center gap-1.5">
          <ResourceBadge
            icon={FileText}
            label="Matn"
            available={matn.available && resolvePdfUrl(matn) !== null}
          />
          <ResourceBadge
            icon={BookOpen}
            label="Sharh"
            available={sharh.available && resolvePdfUrl(sharh) !== null}
          />
          <ResourceBadge icon={PlayCircle} label="Dars" available={Boolean(lecture)} />
        </span>
      </Link>
    </li>
  );
}

function ResourceBadge({
  icon: Icon,
  label,
  available,
}: {
  icon: typeof FileText;
  label: string;
  available: boolean;
}) {
  return (
    <span
      title={available ? `${label} available` : `${label} not yet available`}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-medium ${
        available
          ? "border-primary/30 bg-primary/10 text-primary"
          : "border-border bg-surface-muted text-muted"
      }`}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {label}
    </span>
  );
}

function LibStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="bg-surface px-6 py-5">
      <dt className="order-2 mt-1 text-xs font-medium uppercase tracking-wider text-muted">
        {label}
      </dt>
      <dd className="order-1 text-2xl font-bold tabular-nums text-primary">
        {value}
      </dd>
    </div>
  );
}
