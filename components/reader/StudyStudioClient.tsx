"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Columns2,
  NotebookPen,
  Video,
} from "lucide-react";
import {
  DarsNotesDrawer,
  type DrawerDock,
  type DrawerTab,
} from "@/components/reader/DarsNotesDrawer";
import { PdfPane, type PdfReadingFilter } from "@/components/reader/PdfPane";
import { SyncStatusBadge } from "@/components/ui/SyncStatusBadge";
import { STATUS_LABELS, resolvePdfUrl } from "@/lib/curriculum";
import { resolveBookSources } from "@/lib/sources";
import { useStudyStore } from "@/store/useStudyStore";
import { useUiStore } from "@/store/useUiStore";
import { cn, formatOrderBadge } from "@/lib/utils";
import type {
  BookProgress,
  CurriculumData,
  FlattenedBook,
  ProgressStatus,
  SourceDirectoryItem,
} from "@/types/curriculum";

export interface AdjacentBookRef {
  id: string;
  order: number;
  title: string;
}

interface StudyStudioClientProps {
  initialBook: FlattenedBook;
  sourcesDirectory: SourceDirectoryItem[];
  prevBook: AdjacentBookRef | null;
  nextBook: AdjacentBookRef | null;
}

type LayoutMode = "matn" | "split" | "sharh";

function readSharhLocalPage(bookId: string): number {
  if (typeof window === "undefined") return 1;
  try {
    const raw = window.localStorage.getItem(`dars-sharh-page-${bookId}`);
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
  } catch {
    return 1;
  }
}

function saveSharhLocalPage(bookId: string, page: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`dars-sharh-page-${bookId}`, String(page));
  } catch {
    // Ignore storage errors
  }
}

function findBookInCurriculum(
  data: CurriculumData,
  bookId: string
): FlattenedBook | null {
  for (const yearItem of data.years) {
    for (const semesterItem of yearItem.semesters) {
      for (const book of semesterItem.books) {
        if (book.id !== bookId) continue;
        return {
          ...book,
          year: yearItem.year,
          year_slug: yearItem.slug,
          year_title: yearItem.title,
          year_stage: yearItem.equivalent_stage,
          semester: semesterItem.semester,
          semester_slug: semesterItem.slug,
          semester_title: semesterItem.title,
        };
      }
    }
  }
  return null;
}

/** Split-pane study studio: RTL-natural Matn (right) + Sharh (left) with a draggable divider. */
export function StudyStudioClient({
  initialBook,
  sourcesDirectory,
  prevBook,
  nextBook,
}: StudyStudioClientProps) {
  const searchParams = useSearchParams();
  const paneParam = searchParams.get("pane");
  const tabParam = searchParams.get("tab");

  const theme = useUiStore((state) => state.theme);
  const progressByBook = useStudyStore((state) => state.progressByBook);
  const isAuthenticated = useStudyStore((state) => state.isAuthenticated);
  const hasHydrated = useStudyStore((state) => state.hasHydrated);
  const hydrate = useStudyStore((state) => state.hydrate);
  const updateBookProgress = useStudyStore((state) => state.updateBookProgress);

  const [book, setBook] = useState<FlattenedBook>(initialBook);
  const [activeSources, setActiveSources] =
    useState<SourceDirectoryItem[]>(sourcesDirectory);
  const [detectedMatnPages, setDetectedMatnPages] = useState<number>(
    initialBook.resources.arabic_matn_pdf.pages ?? 0
  );

  // Sync localStorage store before reading initial restored page
  useEffect(() => {
    if (!hasHydrated) {
      hydrate();
    }
  }, [hasHydrated, hydrate]);

  // Refresh live book resources from GitHub (if configured) to pick up newly uploaded R2 PDFs
  useEffect(() => {
    let cancelled = false;
    async function refreshBook(): Promise<void> {
      try {
        const res = await fetch("/api/curriculum", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const json: unknown = await res.json();
        if (typeof json !== "object" || json === null) return;
        const record = json as Record<string, unknown>;
        if (
          record.source === "github" &&
          typeof record.curriculum === "object" &&
          record.curriculum !== null &&
          Array.isArray((record.curriculum as Record<string, unknown>).years)
        ) {
          const liveCurriculum = record.curriculum as CurriculumData;
          const liveBook = findBookInCurriculum(liveCurriculum, initialBook.id);
          if (liveBook && !cancelled) {
            setBook(liveBook);
            setActiveSources(liveCurriculum.sources_directory);
          }
        }
      } catch {
        // Keep SSR snapshot silently while offline
      }
    }
    void refreshBook();
    return () => {
      cancelled = true;
    };
  }, [initialBook.id]);

  // Determine layout defaults from query param and available PDFs
  const hasMatnPdf =
    book.resources.arabic_matn_pdf.available &&
    resolvePdfUrl(book.resources.arabic_matn_pdf) !== null;
  const hasSharhPdf =
    book.resources.urdu_sharh_pdf.available &&
    resolvePdfUrl(book.resources.urdu_sharh_pdf) !== null;

  const initialLayout: LayoutMode =
    paneParam === "matn" || paneParam === "sharh" || paneParam === "split"
      ? paneParam
      : "split";

  const [layoutMode, setLayoutMode] = useState<LayoutMode>(initialLayout);
  const [mobilePane, setMobilePane] = useState<"matn" | "sharh">(
    paneParam === "sharh" ? "sharh" : "matn"
  );

  // Draggable split divider percentage representing the LEFT (Sharh) pane width
  const [sharhWidthPct, setSharhWidthPct] = useState<number>(50);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef<boolean>(false);

  // Collapsible Dars & Notes Drawer state
  const [drawerOpen, setDrawerOpen] = useState<boolean>(
    tabParam === "lectures" || tabParam === "notes" || tabParam === "info"
  );
  const [drawerTab, setDrawerTab] = useState<DrawerTab>(
    tabParam === "notes" || tabParam === "info" || tabParam === "lectures"
      ? tabParam
      : "lectures"
  );
  const [drawerDock, setDrawerDock] = useState<DrawerDock>("side");

  // Capture restored page numbers once after store hydration to prevent page-flip feedback loops
  const restoredBookIdRef = useRef<string | null>(null);
  const [restoredMatnPage, setRestoredMatnPage] = useState<number>(
    Math.max(1, initialBook.progress.current_page || 1)
  );
  const [restoredSharhPage, setRestoredSharhPage] = useState<number>(1);

  useEffect(() => {
    if (!hasHydrated) return;
    if (restoredBookIdRef.current === initialBook.id) return;
    restoredBookIdRef.current = initialBook.id;

    const storedProgress =
      useStudyStore.getState().progressByBook[initialBook.id] ??
      initialBook.progress;
    setRestoredMatnPage(Math.max(1, storedProgress.current_page || 1));
    setRestoredSharhPage(readSharhLocalPage(initialBook.id));
  }, [hasHydrated, initialBook.id, initialBook.progress]);

  const effectiveProgress: BookProgress =
    progressByBook[book.id] ?? book.progress;

  const recommendedSources = useMemo(
    () => resolveBookSources(book.recommended_sources, activeSources),
    [book.recommended_sources, activeSources]
  );

  const defaultPdfFilter: PdfReadingFilter =
    theme === "dark" ? "night" : theme === "sepia" ? "sepia" : "normal";

  // Automatically sync Matn page turns to useStudyStore (which debounces GitHub commits)
  const handleMatnPageChange = useCallback(
    (page: number, loadedTotalPages: number) => {
      const current =
        useStudyStore.getState().progressByBook[book.id] ?? book.progress;

      if (page === current.current_page) return;

      const knownTotal =
        book.resources.arabic_matn_pdf.pages &&
        book.resources.arabic_matn_pdf.pages > 0
          ? book.resources.arabic_matn_pdf.pages
          : loadedTotalPages || detectedMatnPages;

      const nextPercent =
        current.status === "completed"
          ? 100
          : knownTotal > 0
          ? Math.min(100, Math.round((page / knownTotal) * 100))
          : current.percent_complete;

      const nextStatus: ProgressStatus =
        current.status === "not_started" && page > 1
          ? "in_progress"
          : current.status;

      updateBookProgress(
        book.id,
        {
          current_page: page,
          percent_complete: nextPercent,
          status: nextStatus,
          last_studied_at: new Date().toISOString(),
        },
        book.progress
      );
    },
    [book, detectedMatnPages, updateBookProgress]
  );

  const handleSharhPageChange = useCallback(
    (page: number) => {
      saveSharhLocalPage(book.id, page);
    },
    [book.id]
  );

  const handleStatusChange = (nextStatus: ProgressStatus) => {
    const knownTotal =
      book.resources.arabic_matn_pdf.pages &&
      book.resources.arabic_matn_pdf.pages > 0
        ? book.resources.arabic_matn_pdf.pages
        : detectedMatnPages;

    const nextPercent =
      nextStatus === "completed"
        ? 100
        : nextStatus === "not_started"
        ? 0
        : knownTotal > 0 && effectiveProgress.current_page > 0
        ? Math.min(
            99,
            Math.round((effectiveProgress.current_page / knownTotal) * 100)
          )
        : effectiveProgress.percent_complete;

    updateBookProgress(
      book.id,
      { status: nextStatus, percent_complete: nextPercent },
      book.progress
    );
  };

  const handleCompletedLessonsChange = useCallback(
    (nextCount: number) => {
      updateBookProgress(
        book.id,
        {
          completed_lessons: Math.max(0, nextCount),
          status:
            effectiveProgress.status === "not_started" && nextCount > 0
              ? "in_progress"
              : effectiveProgress.status,
        },
        book.progress
      );
    },
    [book.id, book.progress, effectiveProgress.status, updateBookProgress]
  );

  const handleNotesChange = useCallback(
    (nextNotes: string) => {
      updateBookProgress(book.id, { notes: nextNotes }, book.progress);
    },
    [book.id, book.progress, updateBookProgress]
  );

  // Desktop draggable resize divider handlers
  const handleDividerPointerDown = (
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    event.preventDefault();
    isDraggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleDividerPointerMove = (
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    if (!isDraggingRef.current || !splitContainerRef.current) return;
    const rect = splitContainerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const rawPct = ((event.clientX - rect.left) / rect.width) * 100;
    setSharhWidthPct(Math.min(75, Math.max(25, rawPct)));
  };

  const handleDividerPointerUp = (
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    isDraggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const toggleDrawerTab = (tab: DrawerTab) => {
    if (drawerOpen && drawerTab === tab) {
      setDrawerOpen(false);
    } else {
      setDrawerTab(tab);
      setDrawerOpen(true);
    }
  };

  const showSideDrawer = drawerOpen && drawerDock === "side";
  const showBottomDrawer = drawerOpen && drawerDock === "bottom";

  return (
    <div className="mx-auto flex min-h-[calc(100vh-5.5rem)] max-w-[1600px] flex-col gap-3 px-4 py-4 sm:px-6 lg:h-[calc(100vh-5.5rem)]">
      {/* Top Studio Toolbar */}
      <section className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-border bg-surface px-3.5 py-2.5 shadow-card sm:px-4">
        {/* Left: Back + Book Title */}
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href={`/dashboard?year=${book.year}`}
            aria-label="Back to curriculum dashboard"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-foreground hover:bg-surface-muted"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="shrink-0 rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-bold text-primary">
                {formatOrderBadge(book.order)}
              </span>
              <h1 className="truncate text-sm font-bold text-foreground sm:text-base">
                {book.title}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
              <span>
                Y{book.year} S{book.semester} &middot; {book.subject}
              </span>
              <span
                dir="rtl"
                lang="ar"
                className="font-arabic hidden text-xs font-bold leading-none text-primary sm:inline"
              >
                {book.arabic_title}
              </span>
            </div>
          </div>
        </div>

        {/* Center: Layout Mode Switcher */}
        <div
          className="inline-flex items-center rounded-xl border border-border bg-surface-muted/70 p-0.5"
          role="group"
          aria-label="PDF reader layout mode"
        >
          <button
            type="button"
            onClick={() => {
              setLayoutMode("sharh");
              setMobilePane("sharh");
            }}
            aria-pressed={layoutMode === "sharh"}
            className={cn(
              "rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
              layoutMode === "sharh"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted hover:text-foreground"
            )}
          >
            Sharh Only
          </button>

          <button
            type="button"
            onClick={() => setLayoutMode("split")}
            aria-pressed={layoutMode === "split"}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
              layoutMode === "split"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted hover:text-foreground"
            )}
          >
            <Columns2 className="h-3.5 w-3.5" aria-hidden />
            <span>Split View</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLayoutMode("matn");
              setMobilePane("matn");
            }}
            aria-pressed={layoutMode === "matn"}
            className={cn(
              "rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
              layoutMode === "matn"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted hover:text-foreground"
            )}
          >
            Matn Only
          </button>
        </div>

        {/* Right: Sync Badge + Drawer Toggles + Book Status + Prev/Next */}
        <div className="flex flex-wrap items-center gap-2">
          <SyncStatusBadge className="md:hidden" />

          <button
            type="button"
            onClick={() => toggleDrawerTab("lectures")}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
              drawerOpen && drawerTab === "lectures"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-foreground hover:bg-surface-muted"
            )}
          >
            <Video className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden xl:inline">Dars</span>
            <span className="text-[10px] opacity-80">
              ({book.resources.lectures.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleDrawerTab("notes")}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
              drawerOpen && drawerTab === "notes"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-foreground hover:bg-surface-muted"
            )}
          >
            <NotebookPen className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden xl:inline">Notes</span>
          </button>

          <select
            aria-label={`Progress status for ${book.title}`}
            value={effectiveProgress.status}
            onChange={(event) =>
              handleStatusChange(event.target.value as ProgressStatus)
            }
            className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-semibold text-foreground focus:outline-none"
          >
            <option value="not_started">{STATUS_LABELS.not_started}</option>
            <option value="in_progress">{STATUS_LABELS.in_progress}</option>
            <option value="revision">{STATUS_LABELS.revision}</option>
            <option value="completed">{STATUS_LABELS.completed}</option>
          </select>

          <div className="hidden items-center gap-1 sm:inline-flex">
            {prevBook ? (
              <Link
                href={`/study/${prevBook.id}`}
                title={`Previous book: ${prevBook.title}`}
                aria-label={`Previous book: ${prevBook.title}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-foreground hover:bg-surface-muted"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </Link>
            ) : null}
            {nextBook ? (
              <Link
                href={`/study/${nextBook.id}`}
                title={`Next book: ${nextBook.title}`}
                aria-label={`Next book: ${nextBook.title}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-foreground hover:bg-surface-muted"
              >
                <ChevronRight className="h-4 w-4" aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      {/* Mobile Tab Toggle when in Split View */}
      {layoutMode === "split" ? (
        <div className="flex rounded-xl border border-border bg-surface p-1 lg:hidden">
          <button
            type="button"
            onClick={() => setMobilePane("sharh")}
            aria-pressed={mobilePane === "sharh"}
            className={cn(
              "flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors",
              mobilePane === "sharh"
                ? "bg-gold text-gold-foreground"
                : "text-muted"
            )}
          >
            Urdu Sharh {hasSharhPdf ? "" : "(Missing)"}
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("matn")}
            aria-pressed={mobilePane === "matn"}
            className={cn(
              "flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors",
              mobilePane === "matn"
                ? "bg-primary text-primary-foreground"
                : "text-muted"
            )}
          >
            Arabic Matn {hasMatnPdf ? "" : "(Missing)"}
          </button>
        </div>
      ) : null}

      {/* Main Reader Area + Optional Side Drawer */}
      <div
        className={cn(
          "grid min-h-0 flex-1 gap-3",
          showSideDrawer
            ? "grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]"
            : "grid-cols-1"
        )}
      >
        {/* PDF Reader Workspace (dir="ltr" keeps drag coordinates deterministic: Sharh LEFT, Matn RIGHT) */}
        <div
          ref={splitContainerRef}
          dir="ltr"
          className="flex min-h-0 min-w-0 flex-1"
        >
          {/* LEFT PANE: Urdu Sharh (matching natural RTL reading progression: Matn Right -> Sharh Left) */}
          {layoutMode === "split" || layoutMode === "sharh" ? (
            <div
              className={cn(
                "min-h-0 min-w-0 h-full",
                layoutMode === "split" && mobilePane !== "sharh"
                  ? "hidden lg:block"
                  : "block w-full",
                layoutMode === "split" ? "w-full lg:w-[var(--sharh-w)] lg:shrink-0" : "flex-1"
              )}
              style={
                layoutMode === "split"
                  ? ({ "--sharh-w": `${sharhWidthPct}%` } as CSSProperties)
                  : undefined
              }
            >
              <PdfPane
                key={`sharh-${book.id}`}
                label="Urdu Sharh"
                subtitle={book.resources.urdu_sharh_pdf.sharh_title}
                subtitleLang="ur"
                role="sharh"
                asset={book.resources.urdu_sharh_pdf}
                bookId={book.id}
                recommendedSources={recommendedSources}
                initialPage={restoredSharhPage}
                isAdmin={isAuthenticated === true}
                onPageChange={handleSharhPageChange}
                defaultFilter={defaultPdfFilter}
              />
            </div>
          ) : null}

          {/* Draggable Resize Divider (Desktop Split View only) */}
          {layoutMode === "split" ? (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize Sharh and Matn reading panes"
              aria-valuemin={25}
              aria-valuemax={75}
              aria-valuenow={Math.round(sharhWidthPct)}
              tabIndex={0}
              onPointerDown={handleDividerPointerDown}
              onPointerMove={handleDividerPointerMove}
              onPointerUp={handleDividerPointerUp}
              onPointerCancel={handleDividerPointerUp}
              onDoubleClick={() => setSharhWidthPct(50)}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") {
                  setSharhWidthPct((p) => Math.max(25, p - 5));
                } else if (event.key === "ArrowRight") {
                  setSharhWidthPct((p) => Math.min(75, p + 5));
                }
              }}
              className="group hidden w-3 shrink-0 cursor-col-resize items-center justify-center lg:flex"
            >
              <span className="h-14 w-1 rounded-full bg-border transition-colors group-hover:bg-gold" />
            </div>
          ) : null}

          {/* RIGHT PANE: Arabic Matn (auto-tracked primary reading pane) */}
          {layoutMode === "split" || layoutMode === "matn" ? (
            <div
              className={cn(
                "min-h-0 min-w-0 h-full flex-1",
                layoutMode === "split" && mobilePane !== "matn"
                  ? "hidden lg:block"
                  : "block w-full"
              )}
            >
              <PdfPane
                key={`matn-${book.id}`}
                label="Arabic Matn"
                subtitle={book.arabic_title}
                subtitleLang="ar"
                role="matn"
                asset={book.resources.arabic_matn_pdf}
                bookId={book.id}
                recommendedSources={recommendedSources}
                initialPage={restoredMatnPage}
                isAdmin={isAuthenticated === true}
                onPageChange={handleMatnPageChange}
                onDocumentLoaded={(total) => setDetectedMatnPages(total)}
                defaultFilter={defaultPdfFilter}
              />
            </div>
          ) : null}
        </div>

        {/* Collapsible Side Dars & Notes Drawer */}
        {showSideDrawer ? (
          <DarsNotesDrawer
            book={book}
            progress={effectiveProgress}
            sourcesDirectory={activeSources}
            activeTab={drawerTab}
            dock={drawerDock}
            onTabChange={setDrawerTab}
            onDockChange={setDrawerDock}
            onClose={() => setDrawerOpen(false)}
            onCompletedLessonsChange={handleCompletedLessonsChange}
            onNotesChange={handleNotesChange}
          />
        ) : null}
      </div>

      {/* Collapsible Bottom Dars & Notes Drawer */}
      {showBottomDrawer ? (
        <DarsNotesDrawer
          book={book}
          progress={effectiveProgress}
          sourcesDirectory={activeSources}
          activeTab={drawerTab}
          dock={drawerDock}
          onTabChange={setDrawerTab}
          onDockChange={setDrawerDock}
          onClose={() => setDrawerOpen(false)}
          onCompletedLessonsChange={handleCompletedLessonsChange}
          onNotesChange={handleNotesChange}
        />
      ) : null}
    </div>
  );
}
