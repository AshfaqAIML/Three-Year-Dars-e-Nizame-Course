"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  ExternalLink,
  FileCheck2,
  FileText,
  Upload,
  Video,
} from "lucide-react";
import { STATUS_LABELS, resolvePdfUrl } from "@/lib/curriculum";
import { resolveBookSources } from "@/lib/sources";
import { clampPercentage, cn, formatOrderBadge } from "@/lib/utils";
import type {
  BookProgress,
  BookRole,
  FlattenedBook,
  ProgressStatus,
  SourceDirectoryItem,
} from "@/types/curriculum";

interface BookCardProps {
  book: FlattenedBook;
  progress: BookProgress;
  sourcesDirectory: SourceDirectoryItem[];
  onStatusChange: (book: FlattenedBook, nextStatus: ProgressStatus) => void;
}

const ROLE_LABELS: Record<BookRole, string> = {
  core_matn: "Core Matn",
  sharh_companion: "Sharh Companion",
  tafsir_reference: "Tafsir Reference",
};

const STATUS_ORDER: ProgressStatus[] = [
  "not_started",
  "in_progress",
  "revision",
  "completed",
];

const STATUS_SELECT_STYLES: Record<ProgressStatus, string> = {
  not_started: "border-border bg-surface-muted/60 text-muted",
  in_progress: "border-gold/50 bg-gold/15 text-foreground",
  revision: "border-primary/40 bg-primary/10 text-primary",
  completed:
    "border-emerald-600/35 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
};

/** A single syllabus book: Arabic/English titles, Urdu Sharh line, status control, resource badges. */
export function BookCard({
  book,
  progress,
  sourcesDirectory,
  onStatusChange,
}: BookCardProps) {
  const matnUrl = resolvePdfUrl(book.resources.arabic_matn_pdf);
  const sharhUrl = resolvePdfUrl(book.resources.urdu_sharh_pdf);

  const isMatnReady = book.resources.arabic_matn_pdf.available && matnUrl !== null;
  const isSharhReady = book.resources.urdu_sharh_pdf.available && sharhUrl !== null;
  const lectureCount = book.resources.lectures.length;
  const hasMissingPdf = !isMatnReady || !isSharhReady;

  const effectivePct =
    progress.status === "completed"
      ? 100
      : clampPercentage(progress.percent_complete);

  const matnPages = book.resources.arabic_matn_pdf.pages;
  const recommendedLibraries = hasMissingPdf
    ? resolveBookSources(book.recommended_sources, sourcesDirectory)
    : [];

  return (
    <article className="flex h-full min-w-0 flex-col rounded-2xl border border-border bg-surface p-4 shadow-card transition-shadow hover:shadow-lg sm:p-5">
      {/* Top Badges Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="shrink-0 rounded-md border border-border bg-background px-1.5 py-0.5 text-[11px] font-bold text-primary">
            {formatOrderBadge(book.order)}
          </span>
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
            {book.subject}
          </span>
          <span className="truncate rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-muted">
            {book.darul_uloom_stage}
          </span>
        </div>

        <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-gold">
          {ROLE_LABELS[book.role]}
        </span>
      </div>

      {/* Title & RTL Arabic Heading */}
      <div className="mt-3 min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-col gap-1">
          <p
            dir="rtl"
            lang="ar"
            className="font-arabic w-full break-words text-right text-xl font-bold text-primary sm:text-[22px]"
          >
            {book.arabic_title}
          </p>
          <Link
            href={`/study/${book.id}`}
            className="block break-words text-base font-semibold leading-snug text-foreground transition-colors hover:text-primary"
          >
            {book.title}
          </Link>
        </div>

        <p className="text-xs font-medium text-muted">{book.author}</p>

        {book.resources.urdu_sharh_pdf.sharh_title ? (
          <p
            dir="rtl"
            lang="ur"
            className="font-urdu w-full break-words rounded-lg bg-surface-muted/70 px-2.5 text-right text-xs text-foreground/90"
          >
            شرح: {book.resources.urdu_sharh_pdf.sharh_title}
          </p>
        ) : null}

        <p className="line-clamp-2 pt-0.5 text-xs leading-relaxed text-muted">
          {book.focus}
        </p>
      </div>

      {/* Status Dropdown + Page Progress Bar */}
      <div className="mt-4 space-y-2.5 border-t border-border/80 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="sr-only" htmlFor={`status-${book.id}`}>
            Progress status for {book.title}
          </label>
          <select
            id={`status-${book.id}`}
            value={progress.status}
            onChange={(event) =>
              onStatusChange(book, event.target.value as ProgressStatus)
            }
            className={cn(
              "rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30",
              STATUS_SELECT_STYLES[progress.status]
            )}
          >
            {STATUS_ORDER.map((statusOption) => (
              <option
                key={statusOption}
                value={statusOption}
                className="bg-surface text-foreground"
              >
                {STATUS_LABELS[statusOption]}
              </option>
            ))}
          </select>

          <span className="whitespace-nowrap text-[11px] font-medium text-muted">
            {matnPages && progress.current_page > 0
              ? `p. ${progress.current_page}/${matnPages} · ${effectivePct}%`
              : progress.current_page > 0
              ? `p. ${progress.current_page} · ${effectivePct}%`
              : `${effectivePct}%`}
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={effectivePct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${book.title}: ${effectivePct}% complete`}
          className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted"
        >
          <div
            className={cn(
              "h-full rounded-full transition-all duration-300",
              progress.status === "completed" ? "bg-emerald-600" : "bg-primary"
            )}
            style={{ width: `${effectivePct}%` }}
          />
        </div>
      </div>

      {/* Resource Readiness Badges (click opens /study/[bookId]) */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Link
          href={`/study/${book.id}?pane=matn`}
          className={cn(
            "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
            isMatnReady
              ? "border-primary/25 bg-primary/10 text-primary hover:bg-primary/15"
              : "border-dashed border-border bg-background text-muted hover:border-primary/40 hover:text-foreground"
          )}
        >
          {isMatnReady ? (
            <FileCheck2 className="h-3 w-3 shrink-0" aria-hidden />
          ) : (
            <FileText className="h-3 w-3 shrink-0" aria-hidden />
          )}
          <span>Matn PDF</span>
        </Link>

        <Link
          href={`/study/${book.id}?pane=sharh`}
          className={cn(
            "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
            isSharhReady
              ? "border-gold/40 bg-gold/15 text-foreground hover:bg-gold/25"
              : "border-dashed border-border bg-background text-muted hover:border-gold/50 hover:text-foreground"
          )}
        >
          {isSharhReady ? (
            <FileCheck2 className="h-3 w-3 shrink-0 text-gold" aria-hidden />
          ) : (
            <FileText className="h-3 w-3 shrink-0" aria-hidden />
          )}
          <span>Urdu Sharh</span>
        </Link>

        <Link
          href={`/study/${book.id}?tab=lectures`}
          className={cn(
            "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
            lectureCount > 0
              ? "border-primary/25 bg-surface-muted text-foreground hover:border-primary/40"
              : "border-dashed border-border bg-background text-muted hover:text-foreground"
          )}
        >
          <Video className="h-3 w-3 shrink-0" aria-hidden />
          <span>
            {lectureCount > 0 ? `Dars Lectures (${lectureCount})` : "Dars Lectures"}
          </span>
        </Link>
      </div>

      {/* Quick-links to verified libraries & Admin Upload if a PDF is missing */}
      {hasMissingPdf ? (
        <div className="mt-3 rounded-xl border border-border/80 bg-surface-muted/50 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              Find Free PDF
            </span>
            <Link
              href={`/admin?bookId=${encodeURIComponent(book.id)}`}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
            >
              <Upload className="h-3 w-3" aria-hidden />
              <span>Upload in Admin</span>
            </Link>
          </div>
          {recommendedLibraries.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {recommendedLibraries.slice(0, 4).map((source) => (
                <a
                  key={source.id}
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:border-gold/60 hover:text-primary"
                >
                  <span className="truncate">{source.name}</span>
                  <ExternalLink className="h-2.5 w-2.5 shrink-0 text-muted" aria-hidden />
                </a>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Card Footer CTA */}
      <div className="mt-3 pt-1">
        <Link
          href={`/study/${book.id}`}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-primary hover:text-primary-foreground"
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden />
          <span>Open Study Reader</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>
    </article>
  );
}
