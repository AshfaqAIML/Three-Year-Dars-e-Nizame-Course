"use client";

import { useState } from "react";
import { Check, Copy, Download, FileJson } from "lucide-react";
import { mergeProgressIntoCurriculum } from "@/lib/github-merge-client";
import { useStudyStore } from "@/store/useStudyStore";
import type { CurriculumData } from "@/types/curriculum";

interface BackupExportCardProps {
  fallbackCurriculum: CurriculumData;
}

function formatDateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function triggerJsonDownload(filename: string, payload: unknown): void {
  const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
    type: "application/json;charset=utf-8",
  });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

async function fetchLatestCurriculum(
  fallback: CurriculumData
): Promise<{ data: CurriculumData; sourceLabel: string }> {
  try {
    const response = await fetch("/api/curriculum?fresh=1", { cache: "no-store" });
    if (!response.ok) return { data: fallback, sourceLabel: "local bundle" };

    const json: unknown = await response.json();
    if (typeof json !== "object" || json === null) {
      return { data: fallback, sourceLabel: "local bundle" };
    }

    const record = json as Record<string, unknown>;
    const candidate = record.curriculum;
    if (
      typeof candidate === "object" &&
      candidate !== null &&
      Array.isArray((candidate as Record<string, unknown>).years)
    ) {
      const sourceLabel =
        record.source === "github" ? "live GitHub repo" : "local bundle";
      return { data: candidate as CurriculumData, sourceLabel };
    }
  } catch {
    // Fall through to bundled copy
  }

  return { data: fallback, sourceLabel: "local bundle" };
}

/** One-click JSON backups: raw syllabus, full merged backup, progress only, or clipboard copy. */
export function BackupExportCard({ fallbackCurriculum }: BackupExportCardProps) {
  const progressByBook = useStudyStore((state) => state.progressByBook);
  const [busyMode, setBusyMode] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const trackedCount = Object.keys(progressByBook).length;
  const notesCount = Object.values(progressByBook).filter(
    (entry) => entry.notes.trim().length > 0
  ).length;

  const handleExportSyllabus = async () => {
    setBusyMode("syllabus");
    setStatusMessage(null);
    try {
      const { data, sourceLabel } = await fetchLatestCurriculum(fallbackCurriculum);
      const filename = `dars_e_nizami_curriculum-${formatDateStamp()}.json`;
      triggerJsonDownload(filename, data);
      setStatusMessage(`Downloaded ${filename} from ${sourceLabel}.`);
    } finally {
      setBusyMode(null);
    }
  };

  const handleExportCombined = async () => {
    setBusyMode("combined");
    setStatusMessage(null);
    try {
      const { data, sourceLabel } = await fetchLatestCurriculum(fallbackCurriculum);
      const merged = mergeProgressIntoCurriculum(data, progressByBook);
      const filename = `dars-e-nizami-full-backup-${formatDateStamp()}.json`;
      triggerJsonDownload(filename, merged);
      setStatusMessage(
        `Downloaded full backup (${sourceLabel} + ${trackedCount} local book progress entries).`
      );
    } finally {
      setBusyMode(null);
    }
  };

  const handleExportProgressOnly = () => {
    const payload = {
      schema_version: "1.0",
      updated_at: new Date().toISOString(),
      books: progressByBook,
    };
    const filename = `progress-${formatDateStamp()}.json`;
    triggerJsonDownload(filename, payload);
    setStatusMessage(
      `Downloaded ${filename} (${trackedCount} tracked books, ${notesCount} with Takrar notes).`
    );
  };

  const handleCopyProgress = async () => {
    try {
      const payload = {
        schema_version: "1.0",
        updated_at: new Date().toISOString(),
        books: progressByBook,
      };
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatusMessage("Clipboard access unavailable. Use the download button instead.");
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gold">
            <FileJson className="h-4 w-4" aria-hidden />
            <span>Syllabus &amp; Progress Backup</span>
          </div>
          <h2 className="text-lg font-bold text-foreground">
            Downloadable JSON Snapshots
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-muted">
            Export your master syllabus (with attached R2 PDF URLs and lecture
            arrays), a combined full backup including local study progress and
            Arabic/Urdu Takrar notes, or a standalone{" "}
            <code className="rounded bg-surface-muted px-1 py-0.5 text-[11px] text-primary">
              data/progress.json
            </code>{" "}
            snapshot.
          </p>
        </div>

        <div className="shrink-0 rounded-xl border border-border bg-surface-muted/60 px-3 py-2 text-right">
          <p className="text-xs font-semibold text-foreground">
            {trackedCount} tracked
          </p>
          <p className="text-[11px] text-muted">{notesCount} with notes</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => void handleExportSyllabus()}
          disabled={busyMode !== null}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 disabled:opacity-60"
        >
          <Download className="h-3.5 w-3.5" aria-hidden />
          <span>
            {busyMode === "syllabus"
              ? "Preparing..."
              : "Export Syllabus JSON"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void handleExportCombined()}
          disabled={busyMode !== null}
          className="inline-flex items-center gap-2 rounded-xl border border-primary/35 bg-primary/10 px-4 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/15 disabled:opacity-60"
        >
          <Download className="h-3.5 w-3.5" aria-hidden />
          <span>
            {busyMode === "combined"
              ? "Preparing..."
              : "Full Backup (Syllabus + Progress)"}
          </span>
        </button>

        <button
          type="button"
          onClick={handleExportProgressOnly}
          disabled={busyMode !== null}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-surface-muted disabled:opacity-60"
        >
          <Download className="h-3.5 w-3.5" aria-hidden />
          <span>Progress Only (progress.json)</span>
        </button>

        <button
          type="button"
          onClick={() => void handleCopyProgress()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-muted transition-colors hover:text-foreground"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden />
              <span>Copy Progress JSON</span>
            </>
          )}
        </button>
      </div>

      {statusMessage ? (
        <p className="text-xs font-medium text-primary" aria-live="polite">
          {statusMessage}
        </p>
      ) : null}
    </section>
  );
}
