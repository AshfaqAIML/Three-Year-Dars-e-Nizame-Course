import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Clock,
  ExternalLink,
  Library,
  Layers,
} from "lucide-react";
import { BackupExportCard } from "@/components/library/BackupExportCard";
import { flattenBooks, loadCurriculum } from "@/lib/curriculum";
import {
  WEEKLY_STUDY_SCHEDULE,
  getUrlHostname,
  isSafeHttpUrl,
  resolveBookSources,
} from "@/lib/sources";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Resource Library & Study Schedule",
  description:
    "Verified Hanafi-Barelvi free PDF repositories, weekly 15–18 hour study and Takrar cadence, and downloadable syllabus JSON backups.",
};

/** Scholarly Library & Backup Center: source directories, study schedule, JSON exports. */
export default function LibraryPage() {
  const curriculum = loadCurriculum();
  const allBooks = flattenBooks(curriculum);

  // Count how many syllabus books map to each directory source
  const sourceUsageCount = new Map<string, number>();
  for (const book of allBooks) {
    const matched = resolveBookSources(
      book.recommended_sources,
      curriculum.sources_directory
    );
    for (const src of matched) {
      sourceUsageCount.set(src.id, (sourceUsageCount.get(src.id) ?? 0) + 1);
    }
  }

  return (
    <div className="mx-auto max-w-content space-y-6 px-4 py-8 sm:px-6">
      {/* Page Header */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          <span>Back to Curriculum Dashboard</span>
        </Link>

        <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">
              {curriculum.program.tradition} &middot; Reference Hub
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Resource Library &amp; Weekly Schedule
            </h1>
            <p className="max-w-2xl text-sm text-muted">
              Verified digital libraries for downloading classical Arabic Matn
              and Urdu Sharh PDFs, a balanced 15–18 hour weekly routine with
              dedicated Day 7 Takrar, and offline JSON backup exports.
            </p>
          </div>
          <div className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-border bg-surface-muted px-3.5 py-2 text-xs font-semibold text-foreground">
            <Clock className="h-4 w-4 text-gold" aria-hidden />
            <span>
              Target: {curriculum.program.recommended_weekly_hours} hrs/week
              (15–18 hr range)
            </span>
          </div>
        </div>
      </section>

      {/* Sources Directory Grid */}
      <section aria-label="Verified free PDF repositories" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Library className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="text-lg font-bold tracking-tight text-foreground">
              Free Hanafi-Barelvi PDF Libraries
            </h2>
          </div>
          <span className="text-xs text-muted">
            {curriculum.sources_directory.length} directories configured
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {curriculum.sources_directory.map((source) => {
            const safeUrl = isSafeHttpUrl(source.url);
            const usageCount = sourceUsageCount.get(source.id) ?? 0;

            return (
              <article
                key={source.id}
                className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-card"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-foreground">
                      {source.name}
                    </h3>
                    <span className="whitespace-nowrap rounded-full border border-border bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-primary">
                      {usageCount} book{usageCount === 1 ? "" : "s"} linked
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-muted">
                    {source.notes}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-3">
                  <span className="truncate text-[11px] font-medium text-muted">
                    {getUrlHostname(source.url)}
                  </span>
                  {safeUrl ? (
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95"
                    >
                      <span>Open Library</span>
                      <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3-Year Fann vs. Maqsad Progression Strip */}
      <section aria-label="Three-year study balance" className="space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-primary" aria-hidden />
          <h2 className="text-lg font-bold tracking-tight text-foreground">
            3-Year Fann vs. Maqsad Progression
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {curriculum.years.map((yearItem) => (
            <div
              key={yearItem.slug}
              className="space-y-2.5 rounded-2xl border border-border bg-surface p-4 shadow-card sm:p-5"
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
                {yearItem.title}
              </p>
              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="font-medium text-primary">
                  Fann (Tools): {yearItem.study_ratio.fann_tools_pct}%
                </span>
                <span className="font-medium text-gold">
                  Maqsad (Core): {yearItem.study_ratio.maqsad_core_pct}%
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
      </section>

      {/* Weekly 15–18 Hour Study Schedule Guide (6 Study Days + Day 7 Takrar) */}
      <section aria-label="Weekly study schedule" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" aria-hidden />
              <h2 className="text-lg font-bold tracking-tight text-foreground">
                Weekly 15–18 Hour Study &amp; Takrar Guide
              </h2>
            </div>
            <p className="text-xs text-muted">
              Six focused study days pairing instrumental sciences with core
              texts, followed by a dedicated Day 7 Takrar (revision) session.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {WEEKLY_STUDY_SCHEDULE.map((entry) => {
            const isTakrar = entry.focusType === "takrar";
            return (
              <article
                key={entry.day}
                className={cn(
                  "space-y-2.5 rounded-2xl border border-border bg-surface p-4 shadow-card sm:p-5",
                  isTakrar &&
                    "border-gold/60 bg-gold/10 md:col-span-2 xl:col-span-3"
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
                    <h3 className="text-sm font-semibold text-foreground">
                      {entry.label}
                    </h3>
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
      </section>

      {/* Downloadable JSON Backup Export */}
      <BackupExportCard fallbackCurriculum={curriculum} />
    </div>
  );
}
