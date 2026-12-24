"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  GitCommitHorizontal,
  Loader2,
  Plus,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { PdfDropzoneUploader } from "@/components/admin/PdfDropzoneUploader";
import { formatOrderBadge } from "@/lib/utils";
import type {
  BookResources,
  CurriculumBook,
  FlattenedBook,
  LectureResource,
  PdfAsset,
} from "@/types/curriculum";

interface EditBookDrawerProps {
  book: FlattenedBook;
  highlightedAsset?: "matn" | "sharh" | "past_paper" | null;
  onClose: () => void;
  onSaved: (updatedBook: CurriculumBook, commitSha: string | null) => void;
}

function normalizePastPapersToAsset(
  past: BookResources["past_papers_pdf"]
): PdfAsset {
  if (!past) {
    return {
      available: false,
      file_path: null,
      external_url: null,
      pages: null,
      language: "Urdu / Arabic",
    };
  }
  if (typeof past === "string") {
    const trimmed = past.trim();
    return {
      available: trimmed.length > 0,
      file_path: null,
      external_url: trimmed || null,
      pages: null,
      language: "Urdu / Arabic",
    };
  }
  return { ...past };
}

export function EditBookDrawer({
  book,
  highlightedAsset = null,
  onClose,
  onSaved,
}: EditBookDrawerProps) {
  const [matnAsset, setMatnAsset] = useState<PdfAsset>({
    ...book.resources.arabic_matn_pdf,
  });
  const [sharhAsset, setSharhAsset] = useState<PdfAsset>({
    ...book.resources.urdu_sharh_pdf,
  });
  const [pastPapersAsset, setPastPapersAsset] = useState<PdfAsset>(
    normalizePastPapersToAsset(book.resources.past_papers_pdf)
  );
  const [lectures, setLectures] = useState<LectureResource[]>(
    book.resources.lectures.map((lec) => ({ ...lec }))
  );

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [commitInfo, setCommitInfo] = useState<{
    sha: string | null;
    url: string | null;
    branch: string | null;
  } | null>(null);

  // Sync draft state when switching to a different book
  useEffect(() => {
    setMatnAsset({ ...book.resources.arabic_matn_pdf });
    setSharhAsset({ ...book.resources.urdu_sharh_pdf });
    setPastPapersAsset(normalizePastPapersToAsset(book.resources.past_papers_pdf));
    setLectures(book.resources.lectures.map((lec) => ({ ...lec })));
    setSaveError(null);
    setCommitInfo(null);
  }, [book]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleAddLecture = () => {
    setLectures((prev) => [
      ...prev,
      {
        title: "",
        teacher: "",
        platform: "YouTube",
        url: "",
        total_lessons: null,
      },
    ]);
  };

  const handleUpdateLecture = (
    index: number,
    patch: Partial<LectureResource>
  ) => {
    setLectures((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const handleMoveLecture = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= lectures.length) return;
    setLectures((prev) => {
      const copy = [...prev];
      const current = copy[index];
      const swapped = copy[target];
      if (!current || !swapped) return prev;
      copy[index] = swapped;
      copy[target] = current;
      return copy;
    });
  };

  const handleRemoveLecture = (index: number) => {
    setLectures((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveAndCommit = async () => {
    setSaveError(null);
    setCommitInfo(null);

    // Validate non-empty lectures before committing
    const cleanedLectures: LectureResource[] = [];
    for (let i = 0; i < lectures.length; i += 1) {
      const lec = lectures[i];
      if (!lec) continue;
      const title = lec.title.trim();
      const url = lec.url.trim();
      if (!title && !url && !lec.teacher.trim()) {
        continue; // Ignore completely blank newly-added row
      }
      if (!title || !url) {
        setSaveError(
          `Lecture #${i + 1} needs both a Title and a valid YouTube/URL link.`
        );
        return;
      }
      cleanedLectures.push({
        title,
        teacher: lec.teacher.trim(),
        platform: lec.platform.trim() || "YouTube",
        url,
        total_lessons: lec.total_lessons,
      });
    }

    const pastPapersPayload =
      pastPapersAsset.available || pastPapersAsset.external_url
        ? pastPapersAsset
        : null;

    setSaving(true);
    try {
      const res = await fetch("/api/curriculum/book", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: book.id,
          resources: {
            arabic_matn_pdf: matnAsset,
            urdu_sharh_pdf: sharhAsset,
            lectures: cleanedLectures,
            past_papers_pdf: pastPapersPayload,
          },
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        updated?: boolean;
        book?: CurriculumBook;
        commitSha?: string | null;
        commitUrl?: string | null;
        branch?: string | null;
        error?: string;
      };

      if (!res.ok || !json.updated || !json.book) {
        setSaveError(
          json.error || `Failed to commit changes (HTTP ${res.status}).`
        );
        return;
      }

      setCommitInfo({
        sha: json.commitSha ?? null,
        url: json.commitUrl ?? null,
        branch: json.branch ?? null,
      });
      onSaved(json.book, json.commitSha ?? null);
    } catch {
      setSaveError(
        "Network error while contacting /api/curriculum/book. Check your connection and retry."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Edit resources for ${book.title}`}
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-border bg-surface shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border bg-surface-muted/60 px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded border border-border bg-background px-1.5 py-0.5 text-[11px] font-bold text-primary">
                {formatOrderBadge(book.order)}
              </span>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                {book.subject}
              </span>
              <span className="text-[11px] text-muted">
                Year {book.year} &middot; Sem {book.semester}
              </span>
            </div>
            <h2 className="truncate text-base font-bold text-foreground">
              {book.title}
            </h2>
            <p
              dir="rtl"
              lang="ar"
              className="font-arabic truncate text-right text-base font-bold leading-snug text-primary"
            >
              {book.arabic_title}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href={`/study/${book.id}`}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">Reader</span>
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close edit drawer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto p-5">
          {/* 1. Arabic Matn Uploader */}
          <PdfDropzoneUploader
            book={book}
            assetType="matn"
            title="Arabic Matn PDF"
            description="Classical Arabic primary text streamed in the right-hand reader pane."
            asset={matnAsset}
            highlighted={highlightedAsset === "matn"}
            onChange={setMatnAsset}
          />

          {/* 2. Urdu Sharh Uploader + Editable Sharh Title */}
          <div className="space-y-3">
            <PdfDropzoneUploader
              book={book}
              assetType="sharh"
              title="Urdu Sharh PDF"
              description="Companion Urdu commentary streamed in the left-hand split pane."
              asset={sharhAsset}
              highlighted={highlightedAsset === "sharh"}
              onChange={setSharhAsset}
            />

            <label className="block space-y-1 rounded-2xl border border-border bg-background p-4">
              <span className="text-xs font-bold text-foreground">
                Sharh Title (Urdu / English Metadata)
              </span>
              <input
                type="text"
                dir="auto"
                value={sharhAsset.sharh_title ?? ""}
                onChange={(event) =>
                  setSharhAsset((prev) => ({
                    ...prev,
                    sharh_title: event.target.value || null,
                  }))
                }
                placeholder="e.g., تسہیل القدوری / خلاصۃ النحو اردو شرح"
                className="font-urdu h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground placeholder:font-sans placeholder:text-xs placeholder:text-muted focus:border-primary/50 focus:outline-none"
              />
            </label>
          </div>

          {/* 3. Past Papers PDF Uploader */}
          <PdfDropzoneUploader
            book={book}
            assetType="past_paper"
            title="Past Papers PDF"
            description="Board exam question papers (Kanz-ul-Madaris / Tanzeem-ul-Madaris)."
            asset={pastPapersAsset}
            highlighted={highlightedAsset === "past_paper"}
            onChange={setPastPapersAsset}
          />

          {/* 4. Lectures Manager */}
          <section className="rounded-2xl border border-border bg-background p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Video className="h-4 w-4 text-primary" aria-hidden />
                <h3 className="text-sm font-bold text-foreground">
                  Dars Lectures Manager ({lectures.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={handleAddLecture}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                <span>Add Lecture</span>
              </button>
            </div>

            {lectures.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-surface-muted/40 p-4 text-center text-xs text-muted">
                No YouTube playlists or Dars videos linked yet. Click &ldquo;Add
                Lecture&rdquo; to attach one.
              </p>
            ) : (
              <div className="space-y-3">
                {lectures.map((lecture, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-border bg-surface p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-primary">
                        Lecture #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveLecture(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move lecture ${idx + 1} up`}
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-border bg-background text-muted hover:text-foreground disabled:opacity-40"
                        >
                          <ArrowUp className="h-3 w-3" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveLecture(idx, 1)}
                          disabled={idx === lectures.length - 1}
                          aria-label={`Move lecture ${idx + 1} down`}
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-border bg-background text-muted hover:text-foreground disabled:opacity-40"
                        >
                          <ArrowDown className="h-3 w-3" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveLecture(idx)}
                          aria-label={`Remove lecture ${idx + 1}`}
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-red-500/30 bg-red-500/10 text-red-600 hover:bg-red-500/20 dark:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={lecture.title}
                        onChange={(event) =>
                          handleUpdateLecture(idx, { title: event.target.value })
                        }
                        placeholder="Playlist or Lecture Title *"
                        className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted focus:border-primary/50 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={lecture.teacher}
                        onChange={(event) =>
                          handleUpdateLecture(idx, {
                            teacher: event.target.value,
                          })
                        }
                        placeholder="Teacher / Mufti / Scholar"
                        className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted focus:border-primary/50 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_110px_100px]">
                      <input
                        type="url"
                        value={lecture.url}
                        onChange={(event) =>
                          handleUpdateLecture(idx, { url: event.target.value })
                        }
                        placeholder="https://www.youtube.com/playlist?list=... *"
                        className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted focus:border-primary/50 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={lecture.platform}
                        onChange={(event) =>
                          handleUpdateLecture(idx, {
                            platform: event.target.value,
                          })
                        }
                        placeholder="Platform"
                        className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted focus:border-primary/50 focus:outline-none"
                      />
                      <input
                        type="number"
                        min={0}
                        max={10000}
                        value={lecture.total_lessons ?? ""}
                        onChange={(event) => {
                          const raw = event.target.value.trim();
                          const parsed = raw === "" ? null : Number(raw);
                          handleUpdateLecture(idx, {
                            total_lessons:
                              parsed !== null &&
                              Number.isInteger(parsed) &&
                              parsed >= 0
                                ? parsed
                                : null,
                          });
                        }}
                        placeholder="Lessons"
                        className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted focus:border-primary/50 focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Footer: Commit Status + Save Button */}
        <div className="border-t border-border bg-surface-muted/60 px-5 py-3.5 space-y-2.5">
          {saveError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-700 dark:text-red-300"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <p className="leading-relaxed">{saveError}</p>
            </div>
          ) : null}

          {commitInfo ? (
            <div
              aria-live="polite"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-600/30 bg-emerald-600/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
                Committed to GitHub
                {commitInfo.branch ? ` (${commitInfo.branch})` : ""}
                {commitInfo.sha ? ` · ${commitInfo.sha.slice(0, 7)}` : ""}
              </span>
              {commitInfo.url ? (
                <a
                  href={commitInfo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline"
                >
                  <span>View Commit</span>
                  <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
              ) : null}
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted"
            >
              Close
            </button>

            <button
              type="button"
              onClick={() => void handleSaveAndCommit()}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  <span>Committing to GitHub...</span>
                </>
              ) : (
                <>
                  <GitCommitHorizontal className="h-4 w-4" aria-hidden />
                  <span>Save &amp; Commit to GitHub</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
