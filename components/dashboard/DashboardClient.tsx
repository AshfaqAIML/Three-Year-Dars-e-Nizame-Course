"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Filter,
  Library,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { BookCard } from "@/components/dashboard/BookCard";
import { KpiOverviewStrip } from "@/components/dashboard/KpiOverviewStrip";
import {
  STATUS_LABELS,
  computeCurriculumSummary,
  flattenBooks,
  resolvePdfUrl,
} from "@/lib/curriculum";
import { useStudyStore } from "@/store/useStudyStore";
import { cn } from "@/lib/utils";
import type {
  BookProgress,
  CurriculumData,
  FlattenedBook,
  ProgressStatus,
} from "@/types/curriculum";

interface DashboardClientProps {
  initialCurriculum: CurriculumData;
}

type AvailabilityFilter =
  | "all"
  | "pdf_ready"
  | "both_ready"
  | "missing_pdf"
  | "lectures_ready";

const YEAR_TAB_SUBTITLES: Record<number, string> = {
  1: "Ula & Thaniya",
  2: "Thalitha–Khamisa",
  3: "Sadisa–Dawrah",
};

function parseYearParam(
  value: string | null,
  validYears: readonly number[]
): number | null {
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return null;
  return validYears.includes(parsed) ? parsed : null;
}

function isMatnReady(book: FlattenedBook): boolean {
  return (
    book.resources.arabic_matn_pdf.available &&
    resolvePdfUrl(book.resources.arabic_matn_pdf) !== null
  );
}

function isSharhReady(book: FlattenedBook): boolean {
  return (
    book.resources.urdu_sharh_pdf.available &&
    resolvePdfUrl(book.resources.urdu_sharh_pdf) !== null
  );
}

/** Interactive curriculum dashboard: KPI strip, year tabs, filters, grouped book grid. */
export function DashboardClient({ initialCurriculum }: DashboardClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [curriculum, setCurriculum] = useState<CurriculumData>(initialCurriculum);
  const [searchQuery, setSearchQuery] = useState("");
  const [semesterFilter, setSemesterFilter] = useState<string>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | ProgressStatus>("all");
  const [availabilityFilter, setAvailabilityFilter] =
    useState<AvailabilityFilter>("all");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const progressByBook = useStudyStore((state) => state.progressByBook);
  const hasHydrated = useStudyStore((state) => state.hasHydrated);
  const hydrate = useStudyStore((state) => state.hydrate);
  const updateBookProgress = useStudyStore((state) => state.updateBookProgress);

  useEffect(() => {
    if (!hasHydrated) {
      hydrate();
    }
  }, [hasHydrated, hydrate]);

  // Refresh live syllabus from GitHub if configured; keeps SSR snapshot on failure/local dev
  useEffect(() => {
    let cancelled = false;

    async function refreshLiveCurriculum(): Promise<void> {
      try {
        const response = await fetch("/api/curriculum", { cache: "no-store" });
        if (!response.ok || cancelled) return;

        const payload: unknown = await response.json();
        if (typeof payload !== "object" || payload === null) return;

        const record = payload as Record<string, unknown>;
        const candidate = record.curriculum;
        if (
          record.source === "github" &&
          typeof candidate === "object" &&
          candidate !== null &&
          Array.isArray((candidate as Record<string, unknown>).years)
        ) {
          if (!cancelled) {
            setCurriculum(candidate as CurriculumData);
          }
        }
      } catch {
        // Keep initial SSR curriculum silently when offline
      }
    }

    void refreshLiveCurriculum();
    return () => {
      cancelled = true;
    };
  }, []);

  const validYears = useMemo(
    () => curriculum.years.map((y) => y.year),
    [curriculum.years]
  );

  const selectedYear = useMemo(
    () => parseYearParam(searchParams.get("year"), validYears),
    [searchParams, validYears]
  );

  const handleSelectYear = useCallback(
    (year: number | null) => {
      setSemesterFilter("all");
      if (year === null) {
        router.replace("/dashboard", { scroll: false });
      } else {
        router.replace(`/dashboard?year=${year}`, { scroll: false });
      }
    },
    [router]
  );

  const allBooks = useMemo(
    () => flattenBooks(curriculum),
    [curriculum]
  );

  const summary = useMemo(
    () => computeCurriculumSummary(curriculum, progressByBook),
    [curriculum, progressByBook]
  );

  const getEffectiveProgress = useCallback(
    (book: FlattenedBook): BookProgress => {
      return progressByBook[book.id] ?? book.progress;
    },
    [progressByBook]
  );

  const activeQueue = useMemo(() => {
    return allBooks
      .filter((book) => {
        const status = getEffectiveProgress(book).status;
        return status === "in_progress" || status === "revision";
      })
      .sort((a, b) => {
        const progA = getEffectiveProgress(a);
        const progB = getEffectiveProgress(b);
        if (progA.status !== progB.status) {
          return progA.status === "in_progress" ? -1 : 1;
        }
        const timeA = progA.last_studied_at ? Date.parse(progA.last_studied_at) : 0;
        const timeB = progB.last_studied_at ? Date.parse(progB.last_studied_at) : 0;
        if (timeA !== timeB) return timeB - timeA;
        return a.order - b.order;
      });
  }, [allBooks, getEffectiveProgress]);

  const nextFallbackBook = useMemo(() => {
    return (
      allBooks.find(
        (book) => getEffectiveProgress(book).status !== "completed"
      ) ??
      allBooks[0] ??
      null
    );
  }, [allBooks, getEffectiveProgress]);

  const availableSemesters = useMemo(() => {
    const semNumbers = new Set<number>();
    for (const book of allBooks) {
      if (selectedYear === null || book.year === selectedYear) {
        semNumbers.add(book.semester);
      }
    }
    return Array.from(semNumbers).sort((a, b) => a - b);
  }, [allBooks, selectedYear]);

  const availableSubjects = useMemo(() => {
    const map = new Map<string, string>();
    for (const book of allBooks) {
      if (!map.has(book.subject_slug)) {
        map.set(book.subject_slug, book.subject);
      }
    }
    return Array.from(map.entries())
      .map(([slug, label]) => ({ slug, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [allBooks]);

  const filteredBooks = useMemo(() => {
    const trimmed = searchQuery.trim();
    const lowered = trimmed.toLowerCase();

    return allBooks.filter((book) => {
      if (selectedYear !== null && book.year !== selectedYear) return false;
      if (
        semesterFilter !== "all" &&
        book.semester !== Number(semesterFilter)
      ) {
        return false;
      }
      if (subjectFilter !== "all" && book.subject_slug !== subjectFilter) {
        return false;
      }

      const progress = getEffectiveProgress(book);
      if (statusFilter !== "all" && progress.status !== statusFilter) {
        return false;
      }

      const matnReady = isMatnReady(book);
      const sharhReady = isSharhReady(book);
      if (availabilityFilter === "pdf_ready" && !matnReady && !sharhReady) {
        return false;
      }
      if (availabilityFilter === "both_ready" && (!matnReady || !sharhReady)) {
        return false;
      }
      if (availabilityFilter === "missing_pdf" && matnReady && sharhReady) {
        return false;
      }
      if (
        availabilityFilter === "lectures_ready" &&
        book.resources.lectures.length === 0
      ) {
        return false;
      }

      if (lowered.length > 0) {
        const matchesEnglish = book.title.toLowerCase().includes(lowered);
        const matchesArabic = book.arabic_title.includes(trimmed);
        const matchesAuthor = book.author.toLowerCase().includes(lowered);
        const matchesFocus = book.focus.toLowerCase().includes(lowered);
        const matchesSubject = book.subject.toLowerCase().includes(lowered);
        if (
          !matchesEnglish &&
          !matchesArabic &&
          !matchesAuthor &&
          !matchesFocus &&
          !matchesSubject
        ) {
          return false;
        }
      }

      return true;
    });
  }, [
    allBooks,
    selectedYear,
    semesterFilter,
    subjectFilter,
    statusFilter,
    availabilityFilter,
    searchQuery,
    getEffectiveProgress,
  ]);

  const groupedBySemester = useMemo(() => {
    const groups: Array<{
      key: string;
      year: number;
      yearTitle: string;
      equivalentStage: string;
      semester: number;
      semesterTitle: string;
      books: FlattenedBook[];
    }> = [];

    const indexMap = new Map<string, number>();

    for (const book of filteredBooks) {
      const key = `y${book.year}-s${book.semester}`;
      const existingIndex = indexMap.get(key);
      if (existingIndex !== undefined) {
        groups[existingIndex]?.books.push(book);
      } else {
        indexMap.set(key, groups.length);
        groups.push({
          key,
          year: book.year,
          yearTitle: book.year_title,
          equivalentStage: book.year_stage,
          semester: book.semester,
          semesterTitle: book.semester_title,
          books: [book],
        });
      }
    }

    return groups;
  }, [filteredBooks]);

  const handleStatusChange = useCallback(
    (book: FlattenedBook, nextStatus: ProgressStatus) => {
      const current = progressByBook[book.id] ?? book.progress;
      let nextPercent = current.percent_complete;

      if (nextStatus === "completed") {
        nextPercent = 100;
      } else if (nextStatus === "not_started") {
        nextPercent = 0;
      } else if (current.status === "completed") {
        const totalPages = book.resources.arabic_matn_pdf.pages;
        nextPercent =
          totalPages && totalPages > 0 && current.current_page > 0
            ? Math.min(99, Math.round((current.current_page / totalPages) * 100))
            : 50;
      }

      updateBookProgress(
        book.id,
        {
          status: nextStatus,
          percent_complete: nextPercent,
        },
        book.progress
      );
    },
    [progressByBook, updateBookProgress]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    semesterFilter !== "all" ||
    subjectFilter !== "all" ||
    statusFilter !== "all" ||
    availabilityFilter !== "all";

  const activeFilterCount = [
    semesterFilter !== "all",
    subjectFilter !== "all",
    statusFilter !== "all",
    availabilityFilter !== "all",
  ].filter(Boolean).length;

  const clearAllFilters = () => {
    setSearchQuery("");
    setSemesterFilter("all");
    setSubjectFilter("all");
    setStatusFilter("all");
    setAvailabilityFilter("all");
  };

  return (
    <div className="mx-auto max-w-content space-y-6 px-4 py-8 sm:px-6">
      {/* Header Banner */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">
              {curriculum.program.tradition} &middot;{" "}
              {curriculum.program.duration_years}-Year Intensive Roadmap
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {curriculum.program.title}
            </h1>
            <p className="max-w-2xl text-sm text-muted">
              Track {summary.overall.totalBooks} classical texts across{" "}
              {curriculum.years.length} years and {summary.bySemester.length}{" "}
              semesters (~{curriculum.program.recommended_weekly_hours} hrs/wk
              pace), aligned with {curriculum.program.reference_boards.join(" · ")}.
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end">
            <p
              dir="rtl"
              lang="ar"
              className="font-arabic text-2xl font-bold text-primary"
            >
              بسم الله الرحمن الرحيم
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/library"
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary"
              >
                <Library className="h-3.5 w-3.5" aria-hidden />
                <span>Library &amp; Schedule</span>
              </Link>
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-gold/60 hover:text-primary"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                <span>Manage PDFs</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Top KPI Overview Strip */}
      <KpiOverviewStrip
        summary={summary}
        activeQueue={activeQueue}
        nextFallbackBook={nextFallbackBook}
        selectedYear={selectedYear}
        getEffectiveProgress={getEffectiveProgress}
        onSelectYear={handleSelectYear}
      />

      {/* Interactive Curriculum Explorer */}
      <section aria-label="Curriculum Explorer" className="space-y-4">
        <div className="space-y-4 rounded-2xl border border-border bg-surface p-4 shadow-card sm:p-5">
          {/* Segmented Year Tabs */}
          <div
            className="scrollbar-thin flex gap-1.5 overflow-x-auto rounded-xl border border-border bg-surface-muted/70 p-1"
            role="tablist"
            aria-label="Filter syllabus by academic year"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedYear === null}
              onClick={() => handleSelectYear(null)}
              className={cn(
                "shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
                selectedYear === null
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted hover:bg-surface hover:text-foreground"
              )}
            >
              <span>All Years</span>
              <span
                className={cn(
                  "ml-1.5 text-[11px] font-medium",
                  selectedYear === null
                    ? "text-primary-foreground/80"
                    : "text-muted"
                )}
              >
                ({summary.overall.totalBooks})
              </span>
            </button>

            {summary.byYear.map((yearItem) => {
              const active = selectedYear === yearItem.year;
              const stageHint =
                YEAR_TAB_SUBTITLES[yearItem.year] ?? yearItem.equivalentStage;
              return (
                <button
                  key={yearItem.slug}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectYear(yearItem.year)}
                  className={cn(
                    "shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted hover:bg-surface hover:text-foreground"
                  )}
                >
                  <span>Year {yearItem.year}</span>
                  <span
                    className={cn(
                      "ml-1 text-[11px] font-normal",
                      active ? "text-primary-foreground/80" : "text-muted"
                    )}
                  >
                    ({stageHint})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search + Mobile Filter Toggle */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Instant search: English title, Arabic script, author, or learning focus..."
                aria-label="Search curriculum books"
                className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-9 text-sm text-foreground placeholder:text-muted focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              {searchQuery.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search query"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted hover:bg-surface-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-background px-3.5 text-xs font-semibold text-foreground md:hidden"
            >
              <Filter className="h-3.5 w-3.5" aria-hidden />
              <span>
                Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
              </span>
            </button>
          </div>

          {/* Filter Dropdowns */}
          <div
            className={cn(
              "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4",
              mobileFiltersOpen ? "grid" : "hidden md:grid"
            )}
          >
            <label className="space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Semester
              </span>
              <select
                value={semesterFilter}
                onChange={(event) => setSemesterFilter(event.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground focus:border-primary/50 focus:outline-none"
              >
                <option value="all">All Semesters</option>
                {availableSemesters.map((sem) => (
                  <option key={sem} value={String(sem)}>
                    Semester {sem}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Subject
              </span>
              <select
                value={subjectFilter}
                onChange={(event) => setSubjectFilter(event.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground focus:border-primary/50 focus:outline-none"
              >
                <option value="all">All Subjects</option>
                {availableSubjects.map((subject) => (
                  <option key={subject.slug} value={subject.slug}>
                    {subject.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Progress Status
              </span>
              <select
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value as "all" | ProgressStatus)
                }
                className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground focus:border-primary/50 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="not_started">{STATUS_LABELS.not_started}</option>
                <option value="in_progress">{STATUS_LABELS.in_progress}</option>
                <option value="revision">{STATUS_LABELS.revision}</option>
                <option value="completed">{STATUS_LABELS.completed}</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Availability
              </span>
              <select
                value={availabilityFilter}
                onChange={(event) =>
                  setAvailabilityFilter(event.target.value as AvailabilityFilter)
                }
                className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground focus:border-primary/50 focus:outline-none"
              >
                <option value="all">All Resources</option>
                <option value="pdf_ready">PDF Ready (Matn or Sharh)</option>
                <option value="both_ready">Both PDFs Ready</option>
                <option value="missing_pdf">Missing PDF</option>
                <option value="lectures_ready">Has Dars Lectures</option>
              </select>
            </label>
          </div>

          {/* Results Summary Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-3 text-xs">
            <p className="text-muted">
              Showing{" "}
              <span className="font-semibold text-foreground">
                {filteredBooks.length}
              </span>{" "}
              of {allBooks.length} books
              {selectedYear !== null ? ` in Year ${selectedYear}` : ""}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-primary hover:bg-primary/10"
              >
                <RotateCcw className="h-3 w-3" aria-hidden />
                <span>Clear filters</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Grouped Book Grid */}
        {groupedBySemester.length === 0 ? (
          <div className="rounded-2xl border border-border bg-surface px-6 py-14 text-center shadow-card">
            <p className="text-sm font-semibold text-foreground">
              No syllabus books match your current filters.
            </p>
            <p className="mt-1 text-xs text-muted">
              Try clearing your search query or switching to another year tab.
            </p>
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              <span>Reset Filters</span>
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            {groupedBySemester.map((group) => {
              const completedCount = group.books.filter(
                (book) => getEffectiveProgress(book).status === "completed"
              ).length;

              return (
                <div key={group.key} className="space-y-3">
                  <div className="flex flex-wrap items-end justify-between gap-2 border-b border-border pb-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-gold">
                        Year {group.year} &middot; {group.equivalentStage}
                      </p>
                      <h2 className="text-lg font-bold tracking-tight text-foreground">
                        Semester {group.semester}: {group.semesterTitle}
                      </h2>
                    </div>
                    <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-muted">
                      {completedCount} / {group.books.length} completed
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {group.books.map((book) => (
                      <BookCard
                        key={book.id}
                        book={book}
                        progress={getEffectiveProgress(book)}
                        sourcesDirectory={curriculum.sources_directory}
                        onStatusChange={handleStatusChange}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
