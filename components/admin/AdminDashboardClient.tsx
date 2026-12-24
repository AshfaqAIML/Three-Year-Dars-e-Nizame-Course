"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileWarning,
  FolderUp,
  Loader2,
  LogOut,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Video,
} from "lucide-react";
import { BulkUploadModal } from "@/components/admin/BulkUploadModal";
import { EditBookDrawer } from "@/components/admin/EditBookDrawer";
import {
  flattenBooks,
  resolvePdfUrl,
} from "@/lib/curriculum";
import { resolveBookSources } from "@/lib/sources";
import { useStudyStore } from "@/store/useStudyStore";
import { cn, formatOrderBadge } from "@/lib/utils";
import type {
  CurriculumBook,
  CurriculumData,
  FlattenedBook,
} from "@/types/curriculum";

interface AdminDashboardClientProps {
  initialCurriculum: CurriculumData;
}

type AdminFilterPill =
  | "all"
  | "missing_matn"
  | "missing_sharh"
  | "missing_lectures"
  | "complete";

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

function replaceBooksInCurriculum(
  curriculum: CurriculumData,
  updatedBooks: readonly CurriculumBook[]
): CurriculumData {
  if (updatedBooks.length === 0) return curriculum;
  const map = new Map<string, CurriculumBook>(
    updatedBooks.map((book) => [book.id, book])
  );

  return {
    ...curriculum,
    years: curriculum.years.map((yearItem) => ({
      ...yearItem,
      semesters: yearItem.semesters.map((semesterItem) => ({
        ...semesterItem,
        books: semesterItem.books.map((book) => map.get(book.id) ?? book),
      })),
    })),
  };
}

export function AdminDashboardClient({
  initialCurriculum,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setAuthenticated = useStudyStore((state) => state.setAuthenticated);

  const requestedBookId = searchParams.get("bookId");
  const requestedAsset = searchParams.get("asset");

  const [authState, setAuthState] = useState<"checking" | "authed">("checking");
  const [curriculum, setCurriculum] = useState<CurriculumData>(initialCurriculum);
  const [dataSource, setDataSource] = useState<string>("local");
  const [refreshing, setRefreshing] = useState(false);

  const [filterPill, setFilterPill] = useState<AdminFilterPill>("all");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [handledInitialQuery, setHandledInitialQuery] = useState(false);

  // Guard: verify admin cookie session before revealing dashboard controls
  useEffect(() => {
    let cancelled = false;
    async function verifySession(): Promise<void> {
      try {
        const res = await fetch("/api/admin/login", { cache: "no-store" });
        const json = (await res.json().catch(() => ({}))) as {
          authenticated?: boolean;
        };
        if (cancelled) return;

        if (json.authenticated === true) {
          setAuthenticated(true);
          setAuthState("authed");
          return;
        }
      } catch {
        // Redirect to login below if verification fails
      }

      if (!cancelled) {
        setAuthenticated(false);
        const query = searchParams.toString();
        const nextUrl = query ? `/admin?${query}` : "/admin";
        router.replace(`/admin/login?next=${encodeURIComponent(nextUrl)}`);
      }
    }

    void verifySession();
    return () => {
      cancelled = true;
    };
  }, [router, searchParams, setAuthenticated]);

  const fetchLiveCurriculum = useCallback(async (fresh = false) => {
    setRefreshing(true);
    try {
      const res = await fetch(
        fresh ? "/api/curriculum?fresh=1" : "/api/curriculum",
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const json = (await res.json()) as {
        curriculum?: CurriculumData;
        source?: string;
      };
      if (json.curriculum && Array.isArray(json.curriculum.years)) {
        setCurriculum(json.curriculum);
        setDataSource(json.source ?? "local");
      }
    } catch {
      // Keep current snapshot silently
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (authState !== "authed") return;
    void fetchLiveCurriculum(true);
  }, [authState, fetchLiveCurriculum]);

  const allBooks = useMemo(
    () => flattenBooks(curriculum),
    [curriculum]
  );

  // Auto-open drawer when navigated via /admin?bookId=...
  useEffect(() => {
    if (authState !== "authed" || handledInitialQuery || !requestedBookId) return;
    const exists = allBooks.some((book) => book.id === requestedBookId);
    if (exists) {
      setEditingBookId(requestedBookId);
    }
    setHandledInitialQuery(true);
  }, [authState, handledInitialQuery, requestedBookId, allBooks]);

  const counts = useMemo(() => {
    let missingMatn = 0;
    let missingSharh = 0;
    let missingLectures = 0;
    let complete = 0;

    for (const book of allBooks) {
      const hasMatn = isMatnReady(book);
      const hasSharh = isSharhReady(book);
      const hasLectures = book.resources.lectures.length > 0;

      if (!hasMatn) missingMatn += 1;
      if (!hasSharh) missingSharh += 1;
      if (!hasLectures) missingLectures += 1;
      if (hasMatn && hasSharh && hasLectures) complete += 1;
    }

    return {
      total: allBooks.length,
      matnReady: allBooks.length - missingMatn,
      sharhReady: allBooks.length - missingSharh,
      lecturesReady: allBooks.length - missingLectures,
      missingMatn,
      missingSharh,
      missingLectures,
      complete,
    };
  }, [allBooks]);

  const filteredBooks = useMemo(() => {
    const trimmed = searchQuery.trim();
    const lowered = trimmed.toLowerCase();

    return allBooks.filter((book) => {
      if (yearFilter !== "all" && book.year !== Number(yearFilter)) return false;

      const hasMatn = isMatnReady(book);
      const hasSharh = isSharhReady(book);
      const hasLectures = book.resources.lectures.length > 0;

      if (filterPill === "missing_matn" && hasMatn) return false;
      if (filterPill === "missing_sharh" && hasSharh) return false;
      if (filterPill === "missing_lectures" && hasLectures) return false;
      if (filterPill === "complete" && !(hasMatn && hasSharh && hasLectures)) {
        return false;
      }

      if (lowered.length > 0) {
        return (
          book.title.toLowerCase().includes(lowered) ||
          book.arabic_title.includes(trimmed) ||
          book.subject.toLowerCase().includes(lowered) ||
          book.id.toLowerCase().includes(lowered)
        );
      }

      return true;
    });
  }, [allBooks, yearFilter, filterPill, searchQuery]);

  const activeEditingBook = useMemo(
    () =>
      editingBookId
        ? allBooks.find((book) => book.id === editingBookId) ?? null
        : null,
    [allBooks, editingBookId]
  );

  const handleSignOut = async () => {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } catch {
      // Proceed to login redirect regardless
    }
    setAuthenticated(false);
    router.replace("/admin/login");
    router.refresh();
  };

  const handleBookSaved = (
    updatedBook: CurriculumBook,
    commitSha: string | null
  ) => {
    setCurriculum((prev) => replaceBooksInCurriculum(prev, [updatedBook]));
    setBannerMessage(
      `Saved "${updatedBook.title}" to GitHub${
        commitSha ? ` (commit ${commitSha.slice(0, 7)})` : ""
      }.`
    );
  };

  const handleBatchCommitted = (
    updatedBooks: CurriculumBook[],
    commitSha: string | null
  ) => {
    setCurriculum((prev) => replaceBooksInCurriculum(prev, updatedBooks));
    setBannerMessage(
      `Bulk committed updates across ${updatedBooks.length} book${
        updatedBooks.length === 1 ? "" : "s"
      } to GitHub${commitSha ? ` (commit ${commitSha.slice(0, 7)})` : ""}.`
    );
  };

  if (authState === "checking") {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-content items-center justify-center px-4 py-8">
        <div className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-xs font-semibold text-muted">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden />
          <span>Verifying administrator session...</span>
        </div>
      </div>
    );
  }

  const highlightedAsset =
    requestedAsset === "matn" ||
    requestedAsset === "sharh" ||
    requestedAsset === "past_paper"
      ? requestedAsset
      : null;

  return (
    <div className="mx-auto max-w-content space-y-6 px-4 py-8 sm:px-6">
      {/* Header Banner */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gold">
              <ShieldCheck className="h-4 w-4" aria-hidden />
              <span>
                Admin Book Manager &middot; Source:{" "}
                {dataSource === "github" ? "Live GitHub" : "Local Bundle"}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              R2 PDF Library &amp; Curriculum CMS
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-muted sm:text-sm">
              Track missing Arabic Matn PDFs, Urdu Shuruhat, and YouTube Dars
              playlists across all {counts.total} books, upload files directly
              to Cloudflare R2, and commit metadata straight to GitHub.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBulkModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95"
            >
              <FolderUp className="h-4 w-4" aria-hidden />
              <span>Bulk Upload Mode</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchLiveCurriculum(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted disabled:opacity-50"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
                aria-hidden
              />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-muted hover:text-foreground"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Chips */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-background p-3">
            <p className="text-[11px] font-medium text-muted">Matn PDFs on R2</p>
            <p className="mt-0.5 text-lg font-bold text-foreground">
              {counts.matnReady} / {counts.total}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background p-3">
            <p className="text-[11px] font-medium text-muted">Sharh PDFs on R2</p>
            <p className="mt-0.5 text-lg font-bold text-foreground">
              {counts.sharhReady} / {counts.total}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background p-3">
            <p className="text-[11px] font-medium text-muted">With Dars Lectures</p>
            <p className="mt-0.5 text-lg font-bold text-foreground">
              {counts.lecturesReady} / {counts.total}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background p-3">
            <p className="text-[11px] font-medium text-muted">Fully Complete</p>
            <p className="mt-0.5 text-lg font-bold text-primary">
              {counts.complete} / {counts.total}
            </p>
          </div>
        </div>
      </section>

      {bannerMessage ? (
        <div
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-600/30 bg-emerald-600/10 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
            {bannerMessage}
          </span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-[11px] underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Filter Pills + Search */}
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Missing resource filters">
          {(
            [
              { key: "all", label: `All Books (${counts.total})` },
              { key: "missing_matn", label: `Missing Matn (${counts.missingMatn})` },
              { key: "missing_sharh", label: `Missing Sharh (${counts.missingSharh})` },
              {
                key: "missing_lectures",
                label: `Missing Lectures (${counts.missingLectures})`,
              },
              { key: "complete", label: `Complete (${counts.complete})` },
            ] as const
          ).map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={() => setFilterPill(pill.key)}
              aria-pressed={filterPill === pill.key}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                filterPill === pill.key
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-muted hover:text-foreground"
              )}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Filter by book title, Arabic title, subject, or ID..."
              aria-label="Filter admin curriculum table"
              className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted focus:border-primary/50 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by year"
            value={yearFilter}
            onChange={(event) => setYearFilter(event.target.value)}
            className="h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground focus:outline-none sm:w-40"
          >
            <option value="all">All Years</option>
            {curriculum.years.map((y) => (
              <option key={y.slug} value={String(y.year)}>
                Year {y.year}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Admin Curriculum Table */}
      <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Book &amp; Arabic Title</th>
                <th className="px-4 py-3">Arabic Matn</th>
                <th className="px-4 py-3">Urdu Sharh</th>
                <th className="px-4 py-3">Lectures</th>
                <th className="px-4 py-3">Download Sources</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/80">
              {filteredBooks.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-12 text-center text-xs text-muted"
                  >
                    No books match the selected filter.
                  </td>
                </tr>
              ) : (
                filteredBooks.map((book) => {
                  const hasMatn = isMatnReady(book);
                  const hasSharh = isSharhReady(book);
                  const lectureCount = book.resources.lectures.length;
                  const sources = resolveBookSources(
                    book.recommended_sources,
                    curriculum.sources_directory
                  ).slice(0, 2);

                  return (
                    <tr
                      key={book.id}
                      className="transition-colors hover:bg-surface-muted/40"
                    >
                      <td className="px-4 py-3 align-top">
                        <span className="rounded border border-border bg-background px-1.5 py-0.5 text-[11px] font-bold text-primary">
                          {formatOrderBadge(book.order)}
                        </span>
                      </td>

                      <td className="px-4 py-3 align-top">
                        <div className="max-w-xs space-y-0.5">
                          <p className="font-semibold text-foreground">
                            {book.title}
                          </p>
                          <p
                            dir="rtl"
                            lang="ar"
                            className="font-arabic text-right text-sm font-bold leading-snug text-primary"
                          >
                            {book.arabic_title}
                          </p>
                          <p className="text-[11px] text-muted">
                            Y{book.year} S{book.semester} &middot; {book.subject}
                          </p>
                        </div>
                      </td>

                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        {hasMatn ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                            <FileCheck2 className="h-3 w-3" aria-hidden />
                            Ready
                            {book.resources.arabic_matn_pdf.pages
                              ? ` (${book.resources.arabic_matn_pdf.pages}p)`
                              : ""}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted">
                            <FileWarning className="h-3 w-3 text-gold" aria-hidden />
                            Missing
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        {hasSharh ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                            <FileCheck2 className="h-3 w-3" aria-hidden />
                            Ready
                            {book.resources.urdu_sharh_pdf.pages
                              ? ` (${book.resources.urdu_sharh_pdf.pages}p)`
                              : ""}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted">
                            <FileWarning className="h-3 w-3 text-gold" aria-hidden />
                            Missing
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                            lectureCount > 0
                              ? "bg-primary/10 text-primary"
                              : "border border-dashed border-border bg-background text-muted"
                          )}
                        >
                          <Video className="h-3 w-3" aria-hidden />
                          {lectureCount}
                        </span>
                      </td>

                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap gap-1">
                          {sources.map((src) => (
                            <a
                              key={src.id}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-[10px] font-medium text-foreground hover:border-gold/60 hover:text-primary"
                            >
                              <span className="max-w-[110px] truncate">
                                {src.name}
                              </span>
                              <ExternalLink className="h-2.5 w-2.5 shrink-0 text-muted" aria-hidden />
                            </a>
                          ))}
                        </div>
                      </td>

                      <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/study/${book.id}`}
                            className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-[11px] font-semibold text-muted hover:text-foreground"
                          >
                            Read
                          </Link>
                          <button
                            type="button"
                            onClick={() => setEditingBookId(book.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-primary-foreground transition-opacity hover:opacity-95"
                          >
                            <Pencil className="h-3 w-3" aria-hidden />
                            <span>Edit / Upload</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Slide-over Edit Book & Upload Resources Drawer */}
      {activeEditingBook ? (
        <EditBookDrawer
          book={activeEditingBook}
          highlightedAsset={
            activeEditingBook.id === requestedBookId ? highlightedAsset : null
          }
          onClose={() => setEditingBookId(null)}
          onSaved={handleBookSaved}
        />
      ) : null}

      {/* Bulk Upload Checklist Modal */}
      {bulkModalOpen ? (
        <BulkUploadModal
          books={allBooks}
          onClose={() => setBulkModalOpen(false)}
          onBatchCommitted={handleBatchCommitted}
        />
      ) : null}
    </div>
  );
}
