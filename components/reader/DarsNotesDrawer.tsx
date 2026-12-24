"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlignLeft,
  AlignRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Info,
  Minus,
  NotebookPen,
  PanelBottom,
  PanelRight,
  PenLine,
  Play,
  Plus,
  Upload,
  Video,
  X,
} from "lucide-react";
import { resolvePdfUrl } from "@/lib/curriculum";
import { isSafeHttpUrl, resolveBookSources } from "@/lib/sources";
import { parseYouTubeEmbedUrl } from "@/lib/youtube";
import { cn } from "@/lib/utils";
import type {
  BookProgress,
  BookRole,
  FlattenedBook,
  SourceDirectoryItem,
} from "@/types/curriculum";

export type DrawerTab = "lectures" | "notes" | "info";
export type DrawerDock = "side" | "bottom";

interface DarsNotesDrawerProps {
  book: FlattenedBook;
  progress: BookProgress;
  sourcesDirectory: SourceDirectoryItem[];
  activeTab: DrawerTab;
  dock: DrawerDock;
  onTabChange: (tab: DrawerTab) => void;
  onDockChange: (dock: DrawerDock) => void;
  onClose: () => void;
  onCompletedLessonsChange: (nextCount: number) => void;
  onNotesChange: (nextNotes: string) => void;
}

const ROLE_LABELS: Record<BookRole, string> = {
  core_matn: "Core Matn",
  sharh_companion: "Sharh Companion",
  tafsir_reference: "Tafsir Reference",
};

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-bold text-foreground">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      return (
        <em key={idx} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[11px] text-primary"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

/**
 * Safe lightweight Markdown renderer using pure React elements (no innerHTML / XSS risk).
 */
function SafeMarkdownPreview({
  content,
  dir,
  fontMode,
}: {
  content: string;
  dir: "rtl" | "ltr";
  fontMode: "sans" | "arabic" | "urdu";
}) {
  if (!content.trim()) {
    return (
      <p className="text-xs italic text-muted">
        No Takrar notes yet. Switch back to Write to record Arabic tarkib, Urdu
        explanations, or Hanafi rulings.
      </p>
    );
  }

  const lines = content.split(/\r?\n/);

  return (
    <div
      dir={dir}
      className={cn(
        "space-y-1.5 text-sm text-foreground",
        dir === "rtl" ? "text-right" : "text-left",
        fontMode === "arabic" && "font-arabic text-base",
        fontMode === "urdu" && "font-urdu text-sm"
      )}
    >
      {lines.map((rawLine, index) => {
        const line = rawLine.trim();
        if (!line) return <div key={index} className="h-2" />;

        if (line.startsWith("### ")) {
          return (
            <h4 key={index} className="pt-1 text-sm font-bold text-primary">
              {renderInlineMarkdown(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith("## ")) {
          return (
            <h3 key={index} className="pt-1.5 text-base font-bold text-primary">
              {renderInlineMarkdown(line.slice(3))}
            </h3>
          );
        }
        if (line.startsWith("# ")) {
          return (
            <h2 key={index} className="pt-2 text-lg font-bold text-primary">
              {renderInlineMarkdown(line.slice(2))}
            </h2>
          );
        }
        if (line.startsWith("> ")) {
          return (
            <blockquote
              key={index}
              className={cn(
                "rounded-md bg-surface-muted/70 px-3 py-1.5 text-xs text-foreground/90",
                dir === "rtl"
                  ? "border-r-2 border-gold"
                  : "border-l-2 border-gold"
              )}
            >
              {renderInlineMarkdown(line.slice(2))}
            </blockquote>
          );
        }
        if (line.startsWith("- ") || line.startsWith("* ")) {
          return (
            <p key={index} className="flex items-start gap-2 text-xs leading-relaxed">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
              <span>{renderInlineMarkdown(line.slice(2))}</span>
            </p>
          );
        }

        return (
          <p key={index} className="text-xs leading-relaxed">
            {renderInlineMarkdown(rawLine)}
          </p>
        );
      })}
    </div>
  );
}

/** Dars lecture studio, Takrar notes editor, and book info — dockable side or bottom. */
export function DarsNotesDrawer({
  book,
  progress,
  sourcesDirectory,
  activeTab,
  dock,
  onTabChange,
  onDockChange,
  onClose,
  onCompletedLessonsChange,
  onNotesChange,
}: DarsNotesDrawerProps) {
  const lectures = book.resources.lectures;
  const [selectedLectureIdx, setSelectedLectureIdx] = useState<number>(0);

  // Notes editor local draft state (debounced 500ms -> parent -> useStudyStore -> 1.5s GitHub sync)
  const [notesDraft, setNotesDraft] = useState<string>(progress.notes);
  const [notesDir, setNotesDir] = useState<"rtl" | "ltr">("ltr");
  const [notesFont, setNotesFont] = useState<"sans" | "arabic" | "urdu">("sans");
  const [previewMode, setPreviewMode] = useState<boolean>(false);
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const lastCommittedNotesRef = useRef<string>(progress.notes);
  const notesDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onNotesChangeRef = useRef(onNotesChange);

  useEffect(() => {
    onNotesChangeRef.current = onNotesChange;
  }, [onNotesChange]);

  // Reset selected lecture when switching books
  useEffect(() => {
    setSelectedLectureIdx(0);
  }, [book.id]);

  // Sync external progress.notes updates only when the user is not actively typing a newer draft
  useEffect(() => {
    if (progress.notes !== lastCommittedNotesRef.current) {
      lastCommittedNotesRef.current = progress.notes;
      setNotesDraft(progress.notes);
      setSaveState("saved");
    }
  }, [progress.notes]);

  useEffect(() => {
    return () => {
      if (notesDebounceRef.current !== null) {
        clearTimeout(notesDebounceRef.current);
      }
    };
  }, []);

  const handleNotesInput = (value: string) => {
    setNotesDraft(value);
    setSaveState("saving");

    if (notesDebounceRef.current !== null) {
      clearTimeout(notesDebounceRef.current);
    }

    notesDebounceRef.current = setTimeout(() => {
      lastCommittedNotesRef.current = value;
      onNotesChangeRef.current(value);
      setSaveState("saved");
    }, 500);
  };

  const insertTemplate = (snippet: string) => {
    const next = notesDraft.length > 0 ? `${notesDraft}\n${snippet}` : snippet;
    handleNotesInput(next);
  };

  const activeLecture = lectures[selectedLectureIdx] ?? lectures[0] ?? null;
  const activeEmbed = useMemo(
    () => (activeLecture ? parseYouTubeEmbedUrl(activeLecture.url) : null),
    [activeLecture]
  );

  const totalKnownLessons = useMemo(() => {
    const sum = lectures.reduce(
      (acc, entry) => acc + (entry.total_lessons ?? 0),
      0
    );
    return sum > 0 ? sum : activeLecture?.total_lessons ?? null;
  }, [lectures, activeLecture]);

  const matnUrl = resolvePdfUrl(book.resources.arabic_matn_pdf);
  const sharhUrl = resolvePdfUrl(book.resources.urdu_sharh_pdf);
  const pastPapersUrl = resolvePdfUrl(book.resources.past_papers_pdf);
  const matchedSources = useMemo(
    () => resolveBookSources(book.recommended_sources, sourcesDirectory),
    [book.recommended_sources, sourcesDirectory]
  );

  const lessonPct =
    totalKnownLessons && totalKnownLessons > 0
      ? Math.min(100, Math.round((progress.completed_lessons / totalKnownLessons) * 100))
      : null;

  return (
    <aside
      aria-label="Dars lectures, Takrar notes, and book details"
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card",
        dock === "side"
          ? "h-full min-h-[420px] w-full"
          : "h-[340px] sm:h-[380px] w-full"
      )}
    >
      {/* Drawer Header & Tab Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/70 px-3 py-2">
        <div
          className="inline-flex items-center gap-1 rounded-xl border border-border bg-background p-0.5"
          role="tablist"
          aria-label="Study drawer tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "lectures"}
            onClick={() => onTabChange("lectures")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
              activeTab === "lectures"
                ? "bg-primary text-primary-foreground"
                : "text-muted hover:text-foreground"
            )}
          >
            <Video className="h-3.5 w-3.5" aria-hidden />
            <span>Lectures ({lectures.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "notes"}
            onClick={() => onTabChange("notes")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
              activeTab === "notes"
                ? "bg-primary text-primary-foreground"
                : "text-muted hover:text-foreground"
            )}
          >
            <NotebookPen className="h-3.5 w-3.5" aria-hidden />
            <span>Takrar Notes</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "info"}
            onClick={() => onTabChange("info")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
              activeTab === "info"
                ? "bg-primary text-primary-foreground"
                : "text-muted hover:text-foreground"
            )}
          >
            <Info className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden sm:inline">Book Info</span>
            <span className="sm:hidden">Info</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onDockChange(dock === "side" ? "bottom" : "side")}
            title={dock === "side" ? "Dock drawer to bottom" : "Dock drawer beside PDF"}
            aria-label={dock === "side" ? "Dock drawer to bottom" : "Dock drawer beside PDF"}
            className="hidden h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-muted hover:text-foreground lg:inline-flex"
          >
            {dock === "side" ? (
              <PanelBottom className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <PanelRight className="h-3.5 w-3.5" aria-hidden />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Collapse Dars and Notes drawer"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-muted hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      </div>

      {/* Tab Body */}
      <div className="scrollbar-thin flex-1 overflow-y-auto p-3 sm:p-4">
        {/* TAB 1: LECTURES */}
        {activeTab === "lectures" ? (
          <div className="space-y-4">
            {/* Completed Lessons Counter */}
            <div className="rounded-xl border border-border bg-surface-muted/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Completed Dars Lessons
                  </p>
                  <p className="text-sm font-bold text-foreground">
                    {progress.completed_lessons}
                    {totalKnownLessons ? ` / ${totalKnownLessons}` : ""} lessons
                    {lessonPct !== null ? (
                      <span className="ml-1.5 text-xs font-semibold text-gold">
                        ({lessonPct}%)
                      </span>
                    ) : null}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onCompletedLessonsChange(
                        Math.max(0, progress.completed_lessons - 1)
                      )
                    }
                    disabled={progress.completed_lessons <= 0}
                    aria-label="Decrease completed lessons"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-foreground hover:bg-surface-muted disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCompletedLessonsChange(progress.completed_lessons + 1)
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                    <span>+1 Completed Lesson</span>
                  </button>
                </div>
              </div>
              {lessonPct !== null ? (
                <div
                  role="progressbar"
                  aria-valuenow={lessonPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Completed Dars lessons"
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface"
                >
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{ width: `${lessonPct}%` }}
                  />
                </div>
              ) : null}
            </div>

            {lectures.length === 0 ? (
              <div className="space-y-2 rounded-xl border border-dashed border-border bg-background p-6 text-center">
                <Video className="mx-auto h-6 w-6 text-muted" aria-hidden />
                <p className="text-xs font-semibold text-foreground">
                  No Dars lectures linked yet
                </p>
                <p className="text-[11px] text-muted">
                  Attach a YouTube playlist or lesson link in the Admin panel to
                  listen while following the Arabic ibarat.
                </p>
                <Link
                  href={`/admin?bookId=${encodeURIComponent(book.id)}`}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-primary/35 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden />
                  <span>Add Lecture in Admin</span>
                </Link>
              </div>
            ) : (
              <div
                className={cn(
                  "grid gap-4",
                  dock === "bottom" ? "lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]" : "grid-cols-1"
                )}
              >
                {/* Embedded YouTube Player */}
                {activeLecture ? (
                  <div className="space-y-2">
                    {activeEmbed ? (
                      <div className="overflow-hidden rounded-xl border border-border bg-black">
                        <div className="relative aspect-video w-full">
                          <iframe
                            key={activeEmbed.embedUrl}
                            src={activeEmbed.embedUrl}
                            title={activeLecture.title}
                            loading="lazy"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                            referrerPolicy="strict-origin-when-cross-origin"
                            allowFullScreen
                            className="absolute inset-0 h-full w-full"
                          />
                        </div>
                      </div>
                    ) : isSafeHttpUrl(activeLecture.url) ? (
                      <div className="space-y-2 rounded-xl border border-border bg-surface-muted/50 p-5 text-center">
                        <Play className="mx-auto h-6 w-6 text-primary" aria-hidden />
                        <p className="text-xs font-semibold text-foreground">
                          {activeLecture.title}
                        </p>
                        <p className="text-[11px] text-muted">
                          Hosted on {activeLecture.platform} (opens externally)
                        </p>
                        <a
                          href={activeLecture.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                        >
                          <span>Open Lecture</span>
                          <ExternalLink className="h-3 w-3" aria-hidden />
                        </a>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">
                          {activeLecture.title}
                        </p>
                        <p className="truncate text-[11px] text-muted">
                          {activeLecture.teacher || "Scholar"} &middot;{" "}
                          {activeLecture.platform}
                          {activeLecture.total_lessons
                            ? ` · ${activeLecture.total_lessons} lessons`
                            : ""}
                        </p>
                      </div>
                      {isSafeHttpUrl(activeLecture.url) ? (
                        <a
                          href={activeLecture.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                        >
                          <span>Open</span>
                          <ExternalLink className="h-3 w-3" aria-hidden />
                        </a>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {/* Lecture Playlist Selector */}
                <ul className="space-y-1.5">
                  {lectures.map((lecture, idx) => {
                    const selected = idx === selectedLectureIdx;
                    return (
                      <li key={`${lecture.url}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => setSelectedLectureIdx(idx)}
                          className={cn(
                            "flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors",
                            selected
                              ? "border-primary bg-primary/10"
                              : "border-border bg-background hover:bg-surface-muted"
                          )}
                        >
                          <span
                            className={cn(
                              "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold",
                              selected
                                ? "bg-primary text-primary-foreground"
                                : "bg-surface-muted text-muted"
                            )}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-foreground">
                              {lecture.title}
                            </p>
                            <p className="truncate text-[11px] text-muted">
                              {lecture.teacher || "Instructor"} &middot;{" "}
                              {lecture.platform}
                              {lecture.total_lessons
                                ? ` · ${lecture.total_lessons} lessons`
                                : ""}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        ) : null}

        {/* TAB 2: STUDY NOTES (TAKRAR) */}
        {activeTab === "notes" ? (
          <div className="flex h-full min-h-[240px] flex-col space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {/* RTL / LTR toggle */}
                <div
                  className="inline-flex rounded-lg border border-border bg-background p-0.5"
                  role="group"
                  aria-label="Notes text direction"
                >
                  <button
                    type="button"
                    onClick={() => setNotesDir("ltr")}
                    aria-pressed={notesDir === "ltr"}
                    className={cn(
                      "inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-semibold",
                      notesDir === "ltr"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted hover:text-foreground"
                    )}
                  >
                    <AlignLeft className="h-3 w-3" aria-hidden />
                    <span>LTR</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotesDir("rtl");
                      if (notesFont === "sans") setNotesFont("urdu");
                    }}
                    aria-pressed={notesDir === "rtl"}
                    className={cn(
                      "inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-semibold",
                      notesDir === "rtl"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted hover:text-foreground"
                    )}
                  >
                    <AlignRight className="h-3 w-3" aria-hidden />
                    <span>RTL</span>
                  </button>
                </div>

                {/* Script Font Picker */}
                <select
                  aria-label="Notes script font"
                  value={notesFont}
                  onChange={(event) =>
                    setNotesFont(
                      event.target.value as "sans" | "arabic" | "urdu"
                    )
                  }
                  className="h-7 rounded-lg border border-border bg-background px-2 text-[11px] font-semibold text-foreground focus:outline-none"
                >
                  <option value="sans">English / Markdown</option>
                  <option value="arabic">Arabic (Amiri)</option>
                  <option value="urdu">Urdu (Nastaliq)</option>
                </select>

                {/* Write / Preview Toggle */}
                <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewMode(false)}
                    aria-pressed={!previewMode}
                    className={cn(
                      "inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-semibold",
                      !previewMode
                        ? "bg-primary text-primary-foreground"
                        : "text-muted hover:text-foreground"
                    )}
                  >
                    <PenLine className="h-3 w-3" aria-hidden />
                    <span>Write</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode(true)}
                    aria-pressed={previewMode}
                    className={cn(
                      "inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-semibold",
                      previewMode
                        ? "bg-primary text-primary-foreground"
                        : "text-muted hover:text-foreground"
                    )}
                  >
                    <Eye className="h-3 w-3" aria-hidden />
                    <span>Preview</span>
                  </button>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted">
                <CheckCircle2
                  className={cn(
                    "h-3 w-3",
                    saveState === "saving" ? "text-gold" : "text-primary"
                  )}
                  aria-hidden
                />
                {saveState === "saving" ? "Saving..." : "Auto-saved"}
              </span>
            </div>

            {/* Quick scholarly snippet buttons */}
            {!previewMode ? (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setNotesDir("rtl");
                    setNotesFont("arabic");
                    insertTemplate("## تركيب\n- ");
                  }}
                  className="rounded-md border border-border bg-surface-muted/70 px-2 py-0.5 text-[11px] font-medium text-foreground hover:border-primary/40"
                >
                  + تركيب (Tarkib)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNotesDir("rtl");
                    setNotesFont("urdu");
                    insertTemplate("## مسئلہ\n");
                  }}
                  className="rounded-md border border-border bg-surface-muted/70 px-2 py-0.5 text-[11px] font-medium text-foreground hover:border-primary/40"
                >
                  + مسئلہ (Ruling)
                </button>
                <button
                  type="button"
                  onClick={() => insertTemplate("## Key Takeaway\n- ")}
                  className="rounded-md border border-border bg-surface-muted/70 px-2 py-0.5 text-[11px] font-medium text-foreground hover:border-primary/40"
                >
                  + Key Takeaway
                </button>
              </div>
            ) : null}

            {previewMode ? (
              <div className="scrollbar-thin flex-1 overflow-y-auto rounded-xl border border-border bg-background p-3.5">
                <SafeMarkdownPreview
                  content={notesDraft}
                  dir={notesDir}
                  fontMode={notesFont}
                />
              </div>
            ) : (
              <textarea
                dir={notesDir}
                value={notesDraft}
                onChange={(event) => handleNotesInput(event.target.value)}
                placeholder={
                  notesDir === "rtl"
                    ? "عربی ترکیب، اردو شرح کے نکات، اور فقہی مسائل یہاں درج کریں..."
                    : "Write Markdown Takrar notes, Arabic tarkib, Urdu summaries, and Hanafi rulings..."
                }
                aria-label="Study and Takrar notes"
                className={cn(
                  "scrollbar-thin min-h-[170px] flex-1 resize-none rounded-xl border border-border bg-background p-3 text-sm text-foreground placeholder:text-muted focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20",
                  notesDir === "rtl" ? "text-right" : "text-left",
                  notesFont === "arabic" && "font-arabic text-base",
                  notesFont === "urdu" && "font-urdu text-sm"
                )}
              />
            )}

            <p className="text-right text-[10px] text-muted">
              Supports Markdown headings (#), bullets (-), quotes (&gt;), **bold**,
              *italic* &middot; {notesDraft.length.toLocaleString()} chars
            </p>
          </div>
        ) : null}

        {/* TAB 3: BOOK INFO & PAST PAPERS */}
        {activeTab === "info" ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <p
                dir="rtl"
                lang="ar"
                className="font-arabic text-right text-xl font-bold text-primary"
              >
                {book.arabic_title}
              </p>
              <h3 className="text-base font-bold text-foreground">{book.title}</h3>
              <p className="text-xs font-medium text-muted">{book.author}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-border bg-background p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Stage
                </p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {book.darul_uloom_stage}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-background p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Subject &middot; Role
                </p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {book.subject} ({ROLE_LABELS[book.role]})
                </p>
              </div>
              <div className="rounded-xl border border-border bg-background p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Placement
                </p>
                <p className="mt-0.5 font-semibold text-foreground">
                  Year {book.year}, Semester {book.semester}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-background p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Matn / Sharh Pages
                </p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {book.resources.arabic_matn_pdf.pages ?? "—"} /{" "}
                  {book.resources.urdu_sharh_pdf.pages ?? "—"}
                </p>
              </div>
            </div>

            <div className="space-y-1 rounded-xl border border-border bg-background p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                Learning Focus
              </p>
              <p className="text-xs leading-relaxed text-foreground/90">
                {book.focus}
              </p>
            </div>

            {book.resources.urdu_sharh_pdf.sharh_title ? (
              <div className="space-y-1 rounded-xl border border-border bg-surface-muted/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Urdu Sharh Title
                </p>
                <p
                  dir="rtl"
                  lang="ur"
                  className="font-urdu text-right text-sm text-foreground"
                >
                  {book.resources.urdu_sharh_pdf.sharh_title}
                </p>
              </div>
            ) : null}

            {/* PDF & Past Papers Links */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Direct Assets &amp; Past Papers
              </p>
              <div className="flex flex-wrap gap-2">
                {matnUrl && isSafeHttpUrl(matnUrl) ? (
                  <a
                    href={matnUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden />
                    <span>Matn PDF</span>
                    <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                ) : null}

                {sharhUrl && isSafeHttpUrl(sharhUrl) ? (
                  <a
                    href={sharhUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/15 px-3 py-1.5 text-xs font-semibold text-foreground"
                  >
                    <FileText className="h-3.5 w-3.5 text-gold" aria-hidden />
                    <span>Sharh PDF</span>
                    <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                ) : null}

                {pastPapersUrl && isSafeHttpUrl(pastPapersUrl) ? (
                  <a
                    href={pastPapersUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary/40"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden />
                    <span>Past Papers PDF</span>
                    <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border bg-background px-3 py-1.5 text-xs text-muted">
                    No Past Papers PDF attached
                  </span>
                )}
              </div>
            </div>

            {matchedSources.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Recommended Libraries
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {matchedSources.map((src) => (
                    <a
                      key={src.id}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-gold/60 hover:text-primary"
                    >
                      <span>{src.name}</span>
                      <ExternalLink className="h-3 w-3 text-muted" aria-hidden />
                    </a>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="pt-1">
              <Link
                href={`/admin?bookId=${encodeURIComponent(book.id)}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden />
                <span>Manage PDFs &amp; Lectures in Admin</span>
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
