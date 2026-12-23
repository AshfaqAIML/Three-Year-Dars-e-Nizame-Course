import Link from "next/link";
import {
  computeOverallStats,
  computeYearStats,
  loadCurriculum,
  resolvePdfUrl,
  STATUS_LABELS,
} from "@/lib/curriculum";
import type {
  BookRole,
  CurriculumBook,
  CurriculumData,
  CurriculumSemester,
  CurriculumYear,
  ProgressStatus,
  YearStats,
} from "@/types/curriculum";

interface HomePageProps {
  searchParams?: { year?: string; semester?: string };
}

const ROLE_LABELS: Record<BookRole, string> = {
  core_matn: "Core Matn",
  sharh_companion: "Sharh Companion",
  tafsir_reference: "Tafsir Reference",
};

function statusBadgeClass(status: ProgressStatus): string {
  switch (status) {
    case "completed":
      return "border-primary/50 bg-primary/10 text-primary";
    case "in_progress":
      return "border-gold/50 bg-gold/15 text-foreground";
    case "revision":
      return "border-gold/50 bg-gold/10 text-foreground";
    default:
      return "border-border bg-surface-muted text-muted";
  }
}

function BookCard({ book }: { book: CurriculumBook }) {
  const matnUrl = resolvePdfUrl(book.resources.arabic_matn_pdf);
  const sharhUrl = resolvePdfUrl(book.resources.urdu_sharh_pdf);
  const sharhTitle = book.resources.urdu_sharh_pdf.sharh_title ?? null;
  const pct = book.progress.percent_complete;

  return (
    <article
      id={`book-${book.id}`}
      className="flex scroll-mt-24 flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-[11px] text-muted">
          <span className="font-serif text-sm font-semibold text-gold" aria-hidden>
            {String(book.order).padStart(2, "0")}
          </span>
          <span className="truncate rounded-full border border-border bg-surface-muted px-2 py-0.5">
            {book.subject}
          </span>
        </span>
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass(
            book.progress.status
          )}`}
        >
          {STATUS_LABELS[book.progress.status]}
        </span>
      </div>

      <div className="min-w-0">
        <h3 className="text-sm font-semibold leading-snug text-foreground">
          {book.title}
        </h3>
        <p className="font-arabic mt-1 text-base text-primary" lang="ar" dir="rtl">
          {book.arabic_title}
        </p>
        {sharhTitle && (
          <p className="font-urdu mt-1 text-sm text-foreground" lang="ur" dir="rtl">
            شرح: {sharhTitle}
          </p>
        )}
      </div>

      <p className="text-xs text-muted">
        {book.author} · {book.darul_uloom_stage} · {ROLE_LABELS[book.role]}
      </p>
      <p className="line-clamp-2 text-xs leading-relaxed text-muted">
        {book.focus}
      </p>

      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${book.title}: ${pct}% complete`}
        className="h-1.5 overflow-hidden rounded-full bg-surface-muted"
      >
        <div className="h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span
          className={`rounded-full border px-2 py-0.5 ${
            matnUrl ? "border-primary/50 text-primary" : "border-border text-muted"
          }`}
          title={
            matnUrl ? "Arabic Matn PDF available" : "Arabic Matn PDF not uploaded yet"
          }
        >
          Matn PDF
        </span>
        <span
          className={`rounded-full border px-2 py-0.5 ${
            sharhUrl ? "border-primary/50 text-primary" : "border-border text-muted"
          }`}
          title={
            sharhUrl
              ? "Urdu Sharh PDF available"
              : "Urdu Sharh PDF not uploaded yet"
          }
        >
          Sharh PDF
        </span>
        <span
          className={`rounded-full border px-2 py-0.5 ${
            book.resources.lectures.length > 0
              ? "border-primary/50 text-primary"
              : "border-border text-muted"
          }`}
          title="Dars lecture series"
        >
          Dars Lectures
        </span>
      </div>
    </article>
  );
}

function KpiCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
        {label}
      </p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-primary">{value}</p>
      <p className="mt-0.5 text-xs text-muted">{sub}</p>
    </div>
  );
}

interface VisibleYear {
  raw: CurriculumYear;
  stats: YearStats;
  semesters: CurriculumSemester[];
}

function visibleYearsFor(
  data: CurriculumData,
  yearStats: YearStats[],
  year: number | null,
  semester: number | null
): VisibleYear[] {
  return data.years
    .filter((y) => year === null || y.year === year)
    .flatMap((y) => {
      const stats = yearStats.find((ys) => ys.year === y.year);
      if (!stats) return [];
      const semesters = y.semesters.filter(
        (s) => semester === null || s.semester === semester
      );
      return [{ raw: y, stats, semesters }];
    })
    .filter((entry) => entry.semesters.length > 0);
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const data = loadCurriculum();
  const program = data.program;
  const overall = computeOverallStats(data);
  const yearStats = computeYearStats(data);

  const yearParam = Number.parseInt(searchParams?.year ?? "", 10);
  const semesterParam = Number.parseInt(searchParams?.semester ?? "", 10);
  const year =
    yearParam >= 1 && yearParam <= program.duration_years ? yearParam : null;
  const semester =
    semesterParam >= 1 && semesterParam <= program.total_semesters
      ? semesterParam
      : null;

  const visibleYears = visibleYearsFor(data, yearStats, year, semester);

  return (
    <div className="mx-auto max-w-content px-4 py-8 sm:px-6">
      {/* Programme hero */}
      <section aria-labelledby="program-title">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-gold">
          Islamic Scholarly Curriculum
        </p>
        <h1
          id="program-title"
          className="mt-2 max-w-3xl text-2xl font-bold leading-tight text-primary sm:text-3xl"
        >
          {program.title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          {program.tradition}
        </p>
        <ul className="mt-4 flex flex-wrap gap-2 text-xs" aria-label="Programme facts">
          <li className="rounded-full border border-border bg-surface px-3 py-1">
            {program.duration_years} years
          </li>
          <li className="rounded-full border border-border bg-surface px-3 py-1">
            {program.total_semesters} semesters
          </li>
          <li className="rounded-full border border-border bg-surface px-3 py-1">
            {program.total_books} books
          </li>
          <li className="rounded-full border border-border bg-surface px-3 py-1">
            ~{program.recommended_weekly_hours} hrs/week
          </li>
        </ul>
        {program.reference_boards.length > 0 && (
          <p className="mt-3 text-xs text-muted">
            Reference boards: {program.reference_boards.join(" · ")}
          </p>
        )}
      </section>

      {/* KPI overview */}
      <section className="mt-8" aria-label="Study overview">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiCard
            label="Overall progress"
            value={`${overall.weightedProgressPct}%`}
            sub={`weighted across ${overall.totalBooks} books`}
          />
          <KpiCard
            label="Books completed"
            value={`${overall.completed}`}
            sub={`${overall.inProgress} in progress · ${overall.inRevision} in revision`}
          />
          <KpiCard
            label="Not started"
            value={`${overall.notStarted}`}
            sub="books awaiting study"
          />
          <KpiCard
            label="Resources ready"
            value={`${overall.matnReady + overall.sharhReady}`}
            sub={`of ${overall.totalBooks * 2} PDF slots · ${overall.withLectures} with lectures`}
          />
        </div>
      </section>

      {/* Filter notice */}
      {(year !== null || semester !== null) && (
        <div className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-gold/40 bg-gold/10 px-4 py-2.5 text-sm">
          <span>
            Showing{" "}
            {year !== null && <strong>Year {year}</strong>}
            {year !== null && semester !== null && " · "}
            {semester !== null && <strong>Semester {semester}</strong>}
          </span>
          <Link
            href="/"
            className="shrink-0 rounded-lg border border-border bg-surface px-3 py-1 text-xs text-muted hover:text-foreground"
          >
            Show all semesters
          </Link>
        </div>
      )}

      {/* Curriculum by year and semester */}
      {visibleYears.map(({ raw, stats, semesters }) => (
        <section key={raw.slug} className="mt-10" aria-labelledby={`y-${raw.slug}`}>
          <div className="border-b border-border pb-3">
            <h2 id={`y-${raw.slug}`} className="text-lg font-bold text-primary">
              {raw.title}
            </h2>
            <p className="mt-1 text-xs text-muted">
              {raw.equivalent_stage} · {stats.totalBooks} books ·{" "}
              {stats.weightedProgressPct}% complete · fann {raw.study_ratio.fann_tools_pct}% /{" "}
              maqsad {raw.study_ratio.maqsad_core_pct}%
            </p>
          </div>

          {semesters.map((semester) => {
            const semesterStat = stats.semesters.find(
              (ss) => ss.semester === semester.semester
            );
            return (
              <div key={semester.slug} className="mt-6">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-sm font-semibold text-foreground">
                    {semester.title}
                  </h3>
                  <p className="text-xs text-muted">
                    {semesterStat
                      ? `${semesterStat.totalBooks} books · ${semesterStat.weightedProgressPct}%`
                      : `${semester.books.length} books`}
                  </p>
                </div>
                <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {semester.books.map((book) => (
                    <BookCard key={book.id} book={book} />
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      ))}

      {/* Verified source libraries */}
      <section
        className="mt-12 border-t border-border pt-6"
        aria-label="Verified PDF libraries"
      >
        <p className="text-xs text-muted">
          Verified PDF libraries:{" "}
          {data.sources_directory.map((source, index) => (
            <span key={source.id}>
              {index > 0 && " · "}
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-gold/50 underline-offset-2 hover:text-primary"
              >
                {source.name}
              </a>
            </span>
          ))}
        </p>
      </section>
    </div>
  );
}
