"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  PDFPageProxy,
  RenderTask,
} from "pdfjs-dist";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCw,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { resolvePdfUrl } from "@/lib/curriculum";
import { isSafeHttpUrl } from "@/lib/sources";
import { cn } from "@/lib/utils";
import type { PdfAsset, SourceDirectoryItem } from "@/types/curriculum";

export type PdfReadingFilter = "normal" | "sepia" | "night";

interface PdfPaneProps {
  label: string;
  subtitle?: string | null;
  subtitleLang?: "ar" | "ur";
  role: "matn" | "sharh";
  asset: PdfAsset;
  bookId: string;
  recommendedSources: SourceDirectoryItem[];
  /** Restored page applied once when each PDF document finishes loading. */
  initialPage?: number;
  /** Shows an emphasized upload shortcut when the admin session is active. */
  isAdmin?: boolean;
  /** Triggered whenever the user changes pages (not on initial restore). */
  onPageChange?: (page: number, totalPages: number) => void;
  /** Triggered once the PDF finishes loading with its detected page count. */
  onDocumentLoaded?: (totalPages: number) => void;
  /** Optional controlled reading filter default matching the reader theme. */
  defaultFilter?: PdfReadingFilter;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3.0;
const ZOOM_STEP = 0.2;
const MAX_CANVAS_PIXELS = 4_000_000; // Caps bitmap allocation (~16 MB) on 8 GB RAM laptops & phones
const RANGE_CHUNK_SIZE = 262_144; // 256 KB HTTP Range chunks for Cloudflare R2 streaming

const FILTER_CLASSES: Record<PdfReadingFilter, string> = {
  normal: "",
  sepia: "sepia-[0.38] contrast-[0.95] brightness-[0.98]",
  night: "invert-[0.92] hue-rotate-180 contrast-[0.92]",
};

function isSafePdfSource(url: string | null): url is string {
  if (!url) return false;
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  return isSafeHttpUrl(url);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "Unable to load this PDF stream.";
}

function isCancelledRenderError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  return (error as { name?: string }).name === "RenderingCancelledException";
}

function clearCanvas(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
  canvas.style.width = "0px";
  canvas.style.height = "0px";
}

/** A single streaming PDF pane: byte-range loading, canvas rendering, reading filters. */
export function PdfPane({
  label,
  subtitle,
  subtitleLang = "ar",
  role,
  asset,
  bookId,
  recommendedSources,
  initialPage = 1,
  isAdmin = false,
  onPageChange,
  onDocumentLoaded,
  defaultFilter = "normal",
}: PdfPaneProps) {
  const rawUrl = asset.available ? resolvePdfUrl(asset) : null;
  const pdfUrl = isSafePdfSource(rawUrl) ? rawUrl : null;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const loadingTaskRef = useRef<PDFDocumentLoadingTask | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const initialPageRef = useRef<number>(initialPage);
  const onDocumentLoadedRef = useRef(onDocumentLoaded);
  const onPageChangeRef = useRef(onPageChange);
  const userTurnedPageRef = useRef(false);

  const [numPages, setNumPages] = useState<number>(asset.pages ?? 0);
  const [currentPage, setCurrentPage] = useState<number>(
    initialPage >= 1 ? initialPage : 1
  );
  const [pageInput, setPageInput] = useState<string>(
    String(initialPage >= 1 ? initialPage : 1)
  );
  const [fitWidth, setFitWidth] = useState<boolean>(true);
  const [manualZoom, setManualZoom] = useState<number>(1.0);
  const [effectiveScaleLabel, setEffectiveScaleLabel] = useState<number>(100);
  const [rotation, setRotation] = useState<number>(0);
  const [readingFilter, setReadingFilter] =
    useState<PdfReadingFilter>(defaultFilter);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  const [isLoadingDoc, setIsLoadingDoc] = useState<boolean>(false);
  const [isRenderingPage, setIsRenderingPage] = useState<boolean>(false);
  const [loadProgressPct, setLoadProgressPct] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  useEffect(() => {
    initialPageRef.current = initialPage;
  }, [initialPage]);

  useEffect(() => {
    onDocumentLoadedRef.current = onDocumentLoaded;
  }, [onDocumentLoaded]);

  useEffect(() => {
    onPageChangeRef.current = onPageChange;
  }, [onPageChange]);

  // Keep local page input synced when currentPage changes
  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // Notify parent when the user explicitly navigates pages
  useEffect(() => {
    if (!userTurnedPageRef.current || numPages <= 0) return;
    onPageChangeRef.current?.(currentPage, numPages);
  }, [currentPage, numPages]);

  // Track Fullscreen API state
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  // Debounced ResizeObserver so Fit Width adjusts cleanly without thrashing memory
  useEffect(() => {
    const element = scrollAreaRef.current;
    if (!element) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const updateWidth = () => {
      const next = Math.max(0, Math.floor(element.clientWidth - 24));
      setContainerWidth((prev) => (Math.abs(prev - next) >= 4 ? next : prev));
    };

    updateWidth();

    const observer = new ResizeObserver(() => {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(updateWidth, 180);
    });
    observer.observe(element);

    return () => {
      if (timer !== null) clearTimeout(timer);
      observer.disconnect();
    };
  }, [pdfUrl]);

  // Load PDF document via pdfjs-dist with HTTP range streaming enabled
  useEffect(() => {
    let cancelled = false;
    userTurnedPageRef.current = false;

    const cleanupCurrentDocument = async () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // Ignore cancel race
        }
        renderTaskRef.current = null;
      }

      if (loadingTaskRef.current) {
        try {
          await loadingTaskRef.current.destroy();
        } catch {
          // Ignore destroy errors during teardown
        }
        loadingTaskRef.current = null;
      }

      if (pdfDocRef.current) {
        try {
          await pdfDocRef.current.destroy();
        } catch {
          // Ignore destroy errors during teardown
        }
        pdfDocRef.current = null;
      }

      clearCanvas(canvasRef.current);
    };

    if (!pdfUrl) {
      setIsLoadingDoc(false);
      setLoadError(null);
      setLoadProgressPct(null);
      setNumPages(asset.pages ?? 0);
      void cleanupCurrentDocument();
      return;
    }

    setIsLoadingDoc(true);
    setLoadError(null);
    setLoadProgressPct(null);

    const loadPdf = async () => {
      await cleanupCurrentDocument();
      if (cancelled) return;

      try {
        const pdfjsLib = await import("pdfjs-dist");
        if (cancelled) return;

        // Same-origin worker avoids cross-origin module Worker restrictions in Chromium/Brave
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const loadingTask = pdfjsLib.getDocument({
          url: pdfUrl,
          rangeChunkSize: RANGE_CHUNK_SIZE,
          disableAutoFetch: true, // True byte-range streaming for large R2 PDFs
          disableStream: false,
          disableRange: false,
          isEvalSupported: false, // Hardening against PDF JS font-matrix exploits
          cMapPacked: true,
        });

        loadingTaskRef.current = loadingTask;

        loadingTask.onProgress = (progress: {
          loaded: number;
          total: number;
        }) => {
          if (cancelled) return;
          if (progress.total > 0) {
            const pct = Math.min(
              100,
              Math.round((progress.loaded / progress.total) * 100)
            );
            setLoadProgressPct(pct);
          }
        };

        const loadedDoc = await loadingTask.promise;
        if (cancelled) {
          await loadedDoc.destroy();
          return;
        }

        pdfDocRef.current = loadedDoc;
        const total = loadedDoc.numPages;
        setNumPages(total);
        onDocumentLoadedRef.current?.(total);

        const requestedStart = Math.floor(initialPageRef.current || 1);
        const clampedStart = Math.min(total, Math.max(1, requestedStart));
        setCurrentPage(clampedStart);
        setPageInput(String(clampedStart));
        setIsLoadingDoc(false);
        setLoadProgressPct(100);
      } catch (error) {
        if (cancelled) return;
        setIsLoadingDoc(false);
        setLoadError(getErrorMessage(error));
      }
    };

    void loadPdf();

    return () => {
      cancelled = true;
      void cleanupCurrentDocument();
    };
  }, [pdfUrl, asset.pages, reloadNonce]);

  // Render active page onto canvas with DPR cap + pixel budget + clean cancellation
  useEffect(() => {
    const pdfDoc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!pdfDoc || !canvas || numPages <= 0 || isLoadingDoc || loadError) {
      return;
    }

    let cancelled = false;
    let activePage: PDFPageProxy | null = null;

    const renderPage = async () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // Ignore cancel race
        }
        renderTaskRef.current = null;
      }

      setIsRenderingPage(true);

      try {
        const pageNumber = Math.min(numPages, Math.max(1, currentPage));
        const page = await pdfDoc.getPage(pageNumber);
        activePage = page;
        if (cancelled) {
          page.cleanup();
          return;
        }

        const baseViewport = page.getViewport({ scale: 1, rotation });
        const availableWidth =
          containerWidth > 80
            ? containerWidth
            : Math.max(280, (scrollAreaRef.current?.clientWidth ?? 600) - 24);

        const targetScale = fitWidth
          ? Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, availableWidth / baseViewport.width))
          : manualZoom;

        const cssViewport = page.getViewport({ scale: targetScale, rotation });
        setEffectiveScaleLabel(Math.round(targetScale * 100));

        // Cap backing resolution to prevent canvas OOM spikes on HiDPI laptops/mobile
        const rawDpr = Math.min(window.devicePixelRatio || 1, 2);
        const rawPixelArea =
          cssViewport.width * rawDpr * (cssViewport.height * rawDpr);
        const areaClamp =
          rawPixelArea > MAX_CANVAS_PIXELS
            ? Math.sqrt(MAX_CANVAS_PIXELS / rawPixelArea)
            : 1;
        const effectiveDpr = Math.max(1, rawDpr * areaClamp);

        const context = canvas.getContext("2d", { alpha: false });
        if (!context || cancelled) {
          page.cleanup();
          return;
        }

        canvas.width = Math.max(1, Math.floor(cssViewport.width * effectiveDpr));
        canvas.height = Math.max(1, Math.floor(cssViewport.height * effectiveDpr));
        canvas.style.width = `${Math.floor(cssViewport.width)}px`;
        canvas.style.height = `${Math.floor(cssViewport.height)}px`;

        const renderViewport = page.getViewport({
          scale: targetScale * effectiveDpr,
          rotation,
        });

        const task = page.render({
          canvasContext: context,
          viewport: renderViewport,
        });
        renderTaskRef.current = task;

        await task.promise;

        if (!cancelled) {
          renderTaskRef.current = null;
          setIsRenderingPage(false);
        }
      } catch (error) {
        if (!cancelled && !isCancelledRenderError(error)) {
          setIsRenderingPage(false);
          setLoadError(getErrorMessage(error));
        }
      } finally {
        // Release decoded PDF operator lists/fonts for this page after drawing
        if (activePage) {
          try {
            activePage.cleanup();
          } catch {
            // Ignore cleanup errors
          }
        }
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // Ignore cancel race
        }
        renderTaskRef.current = null;
      }
    };
  }, [
    currentPage,
    numPages,
    rotation,
    fitWidth,
    manualZoom,
    containerWidth,
    isLoadingDoc,
    loadError,
  ]);

  const goToPage = useCallback(
    (target: number) => {
      if (numPages <= 0) return;
      const clamped = Math.min(numPages, Math.max(1, Math.floor(target)));
      userTurnedPageRef.current = true;
      setCurrentPage(clamped);
      scrollAreaRef.current?.scrollTo({ top: 0, behavior: "auto" });
    },
    [numPages]
  );

  const handleJumpSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number(pageInput);
    if (Number.isFinite(parsed)) {
      goToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const handleZoomOut = () => {
    const base = fitWidth ? effectiveScaleLabel / 100 : manualZoom;
    setFitWidth(false);
    setManualZoom(
      Math.max(MIN_ZOOM, Math.round((base - ZOOM_STEP) * 100) / 100)
    );
  };

  const handleZoomIn = () => {
    const base = fitWidth ? effectiveScaleLabel / 100 : manualZoom;
    setFitWidth(false);
    setManualZoom(
      Math.min(MAX_ZOOM, Math.round((base + ZOOM_STEP) * 100) / 100)
    );
  };

  const handleToggleFullscreen = async () => {
    try {
      if (document.fullscreenElement === containerRef.current) {
        await document.exitFullscreen();
      } else if (containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejection on restricted mobile browsers
    }
  };

  // Fallback UI when PDF is not uploaded yet
  if (!pdfUrl) {
    return (
      <div className="flex h-full min-h-[380px] flex-col overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-foreground">{label}</p>
            {subtitle ? (
              <p
                dir="rtl"
                lang={subtitleLang}
                className={cn(
                  "truncate text-xs text-primary",
                  subtitleLang === "ur" ? "font-urdu py-0 leading-relaxed" : "font-arabic leading-snug"
                )}
              >
                {subtitle}
              </p>
            ) : null}
          </div>
          <span className="shrink-0 rounded-full border border-border bg-background px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
            Missing PDF
          </span>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-dashed border-border bg-surface-muted text-muted">
            <FileText className="h-6 w-6" aria-hidden />
          </div>
          <h3 className="mt-4 text-sm font-bold text-foreground">
            {label} not uploaded yet
          </h3>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">
            Upload this PDF to Cloudflare R2 to stream it page-by-page inside
            the reader, or download a verified copy from a free Hanafi-Barelvi
            library below.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Link
              href={`/admin?bookId=${encodeURIComponent(bookId)}&asset=${role}`}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-95",
                isAdmin
                  ? "bg-primary text-primary-foreground"
                  : "border border-primary/35 bg-primary/10 text-primary"
              )}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden />
              <span>{isAdmin ? "Upload PDF to R2" : "Upload PDF to R2 (Admin)"}</span>
            </Link>
          </div>

          {recommendedSources.length > 0 ? (
            <div className="mt-5 w-full max-w-md rounded-xl border border-border bg-background p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Search Free PDF Libraries
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                {recommendedSources.slice(0, 4).map((source) => (
                  <a
                    key={source.id}
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-gold/60 hover:text-primary"
                  >
                    <span>{source.name}</span>
                    <ExternalLink className="h-3 w-3 text-muted" aria-hidden />
                  </a>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        "flex h-full min-h-[420px] flex-col overflow-hidden rounded-2xl border border-border bg-surface",
        isFullscreen && "rounded-none border-none"
      )}
    >
      {/* Pane Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/65 px-2.5 py-2">
        {/* Pane Identity */}
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide",
              role === "matn"
                ? "bg-primary text-primary-foreground"
                : "bg-gold text-gold-foreground"
            )}
          >
            {label}
          </span>
          {subtitle ? (
            <span
              dir="rtl"
              lang={subtitleLang}
              className={cn(
                "hidden truncate text-xs text-foreground/85 sm:inline",
                subtitleLang === "ur" ? "font-urdu py-0 leading-relaxed" : "font-arabic leading-none"
              )}
            >
              {subtitle}
            </span>
          ) : null}
        </div>

        {/* Page Navigation */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => goToPage(currentPage - 1)}
            disabled={numPages <= 0 || currentPage <= 1}
            aria-label={`Previous page in ${label}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-foreground transition-colors hover:bg-surface-muted disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
          </button>

          <form onSubmit={handleJumpSubmit} className="flex items-center gap-1">
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(event) => setPageInput(event.target.value)}
              onBlur={() => {
                const parsed = Number(pageInput);
                if (Number.isFinite(parsed) && parsed !== currentPage) {
                  goToPage(parsed);
                } else {
                  setPageInput(String(currentPage));
                }
              }}
              aria-label={`Jump to page in ${label}`}
              className="h-7 w-12 rounded-lg border border-border bg-background px-1.5 text-center text-xs font-semibold text-foreground focus:border-primary/50 focus:outline-none"
            />
            <span className="whitespace-nowrap text-[11px] text-muted">
              / {numPages || "—"}
            </span>
          </form>

          <button
            type="button"
            onClick={() => goToPage(currentPage + 1)}
            disabled={numPages <= 0 || currentPage >= numPages}
            aria-label={`Next page in ${label}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-foreground transition-colors hover:bg-surface-muted disabled:opacity-40"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>

        {/* Zoom / Rotate / Reading Filter / Fullscreen */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label={`Zoom out ${label}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-foreground hover:bg-surface-muted"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden />
          </button>

          <span className="min-w-[2.75rem] text-center text-[11px] font-semibold text-foreground">
            {effectiveScaleLabel}%
          </span>

          <button
            type="button"
            onClick={handleZoomIn}
            aria-label={`Zoom in ${label}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-foreground hover:bg-surface-muted"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden />
          </button>

          <button
            type="button"
            onClick={() => setFitWidth(true)}
            aria-pressed={fitWidth}
            className={cn(
              "h-7 rounded-lg border px-2 text-[11px] font-semibold transition-colors",
              fitWidth
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface text-muted hover:text-foreground"
            )}
          >
            Fit
          </button>

          <button
            type="button"
            onClick={() => setRotation((prev) => (prev + 90) % 360)}
            title="Rotate 90 degrees"
            aria-label={`Rotate ${label} 90 degrees`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-foreground hover:bg-surface-muted"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden />
          </button>

          {/* Reading Filter Strip: Normal / Sepia / Night Invert */}
          <div
            className="inline-flex items-center rounded-lg border border-border bg-surface p-0.5"
            role="group"
            aria-label={`Reading filter for ${label}`}
          >
            {(["normal", "sepia", "night"] as const).map((filterOption) => (
              <button
                key={filterOption}
                type="button"
                onClick={() => setReadingFilter(filterOption)}
                aria-pressed={readingFilter === filterOption}
                className={cn(
                  "h-6 rounded-md px-1.5 text-[10px] font-semibold capitalize transition-colors",
                  readingFilter === filterOption
                    ? "bg-primary text-primary-foreground"
                    : "text-muted hover:text-foreground"
                )}
              >
                {filterOption}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            aria-label={isFullscreen ? `Exit fullscreen ${label}` : `Fullscreen ${label}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-foreground hover:bg-surface-muted"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden />
            )}
          </button>

          <a
            href={pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open PDF in new tab"
            aria-label={`Open ${label} PDF in new tab`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-foreground hover:bg-surface-muted"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        ref={scrollAreaRef}
        className={cn(
          "scrollbar-thin relative flex-1 overflow-auto p-3 transition-colors",
          readingFilter === "night"
            ? "bg-[#121715]"
            : readingFilter === "sepia"
            ? "bg-[#e7dcc6]"
            : "bg-surface-muted/45"
        )}
      >
        {loadError ? (
          <div className="mx-auto my-10 max-w-md space-y-3 rounded-2xl border border-red-500/30 bg-surface p-5 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
              <AlertTriangle className="h-5 w-5" aria-hidden />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-foreground">
                Failed to stream PDF
              </p>
              <p className="text-xs leading-relaxed text-muted">{loadError}</p>
              <p className="text-[11px] text-muted">
                If this PDF is hosted on Cloudflare R2, verify your bucket CORS
                policy allows <code className="font-mono">GET</code>,{" "}
                <code className="font-mono">HEAD</code>, and exposes{" "}
                <code className="font-mono">Accept-Ranges</code> /{" "}
                <code className="font-mono">Content-Range</code>.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                <span>Retry</span>
              </button>
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                <span>Open Direct Link</span>
              </a>
            </div>
          </div>
        ) : null}

        {isLoadingDoc ? (
          <div className="mx-auto my-14 flex max-w-xs flex-col items-center gap-3 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-foreground">
                Streaming {label} from storage...
              </p>
              {loadProgressPct !== null ? (
                <div className="space-y-1">
                  <div className="h-1.5 w-48 overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-200"
                      style={{ width: `${loadProgressPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-muted">{loadProgressPct}% buffered</p>
                </div>
              ) : (
                <p className="text-[11px] text-muted">
                  Negotiating HTTP byte-range headers
                </p>
              )}
            </div>
          </div>
        ) : null}

        <div
          className={cn(
            "relative mx-auto flex justify-center",
            (isLoadingDoc || loadError) && "hidden"
          )}
        >
          {isRenderingPage ? (
            <span className="pointer-events-none absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full border border-border bg-surface/90 px-2 py-0.5 text-[10px] font-medium text-muted shadow-sm backdrop-blur-sm">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              Rendering...
            </span>
          ) : null}

          <canvas
            ref={canvasRef}
            className={cn(
              "block max-w-none rounded-md shadow-card transition-[filter] duration-150",
              FILTER_CLASSES[readingFilter]
            )}
          />
        </div>
      </div>
    </div>
  );
}
