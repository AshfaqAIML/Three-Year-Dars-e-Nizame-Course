"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileUp,
  Link2,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteR2AssetByPublicUrl,
  extractPdfPageCount,
  formatFileSize,
  getExpectedFilename,
  uploadPdfDirectToR2,
  validatePdfFile,
  type AdminPdfAssetType,
  type UploadProgressInfo,
} from "@/lib/pdf-client";
import { isSafeHttpUrl } from "@/lib/sources";
import { cn } from "@/lib/utils";
import type { FlattenedBook, PdfAsset } from "@/types/curriculum";

interface PdfDropzoneUploaderProps {
  book: FlattenedBook;
  assetType: AdminPdfAssetType;
  title: string;
  description: string;
  asset: PdfAsset;
  highlighted?: boolean;
  onChange: (nextAsset: PdfAsset) => void;
}

export function PdfDropzoneUploader({
  book,
  assetType,
  title,
  description,
  asset,
  highlighted = false,
  onChange,
}: PdfDropzoneUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [phase, setPhase] = useState<
    "idle" | "inspecting" | "uploading" | "deleting"
  >("idle");
  const [progress, setProgress] = useState<UploadProgressInfo | null>(null);
  const [activeFileName, setActiveFileName] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);
  const [showExternalInput, setShowExternalInput] = useState<boolean>(
    Boolean(asset.external_url)
  );

  const expectedName = getExpectedFilename(book, assetType);
  const currentUrl = asset.external_url?.trim() || "";
  const isBusy = phase !== "idle";

  const handleSelectedFile = async (file: File) => {
    setErrorMessage(null);
    setSuccessNote(null);
    setActiveFileName(file.name);
    setPhase("inspecting");
    setProgress({ loaded: 0, total: file.size, percent: 0 });

    try {
      const validation = await validatePdfFile(file);
      if (!validation.ok) {
        setErrorMessage(validation.error);
        setPhase("idle");
        return;
      }

      const detectedPages = await extractPdfPageCount(file);
      setPhase("uploading");

      const result = await uploadPdfDirectToR2({
        book,
        assetType,
        file,
        precomputedPages: detectedPages,
        onProgress: (info) => setProgress(info),
        onXhrCreated: (xhr) => {
          xhrRef.current = xhr;
        },
      });

      xhrRef.current = null;
      setPhase("idle");
      setShowExternalInput(true);

      onChange({
        ...asset,
        available: true,
        external_url: result.publicUrl,
        file_path: asset.file_path || `/${result.objectKey}`,
        pages: result.pages ?? asset.pages,
      });

      setSuccessNote(
        `Uploaded ${result.fileName} (${formatFileSize(result.fileSize)})${
          result.pages ? ` · ${result.pages} pages detected` : ""
        }. Click "Save & Commit to GitHub" below to publish.`
      );
    } catch (error) {
      xhrRef.current = null;
      setPhase("idle");
      setErrorMessage(
        error instanceof Error ? error.message : "Upload failed unexpectedly."
      );
    }
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      void handleSelectedFile(file);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isBusy) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleSelectedFile(file);
    }
  };

  const handleCancelUpload = () => {
    xhrRef.current?.abort();
    xhrRef.current = null;
    setPhase("idle");
  };

  const handleDeleteFromR2 = async () => {
    if (!currentUrl || isBusy) return;
    setErrorMessage(null);
    setSuccessNote(null);
    setPhase("deleting");

    const result = await deleteR2AssetByPublicUrl(currentUrl);
    setPhase("idle");

    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }

    onChange({
      ...asset,
      available: false,
      external_url: null,
      pages: null,
    });
    setSuccessNote(
      `Deleted ${result.objectKey} from Cloudflare R2. Click "Save & Commit to GitHub" to update the syllabus.`
    );
  };

  return (
    <div
      className={cn(
        "rounded-2xl border bg-background p-4 space-y-3 transition-colors",
        highlighted ? "border-gold ring-2 ring-gold/25" : "border-border"
      )}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-foreground">{title}</h3>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                asset.available && currentUrl
                  ? "bg-emerald-600/15 text-emerald-800 dark:text-emerald-300"
                  : "bg-surface-muted text-muted"
              )}
            >
              {asset.available && currentUrl ? "Ready" : "Missing"}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-muted">{description}</p>
        </div>

        {currentUrl && isSafeHttpUrl(currentUrl) ? (
          <a
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-primary hover:border-primary/40"
          >
            <span>Open PDF</span>
            <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        ) : null}
      </div>

      {/* Drag & Drop Target */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!isBusy) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "rounded-xl border-2 border-dashed p-4 text-center transition-colors",
          isDragging
            ? "border-primary bg-primary/10"
            : "border-border bg-surface-muted/40 hover:border-gold/60"
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          disabled={isBusy}
          onChange={handleFileInputChange}
          className="hidden"
        />

        {phase === "inspecting" || phase === "uploading" ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-foreground">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" aria-hidden />
                <span className="truncate">
                  {phase === "inspecting"
                    ? `Reading page count for ${activeFileName ?? "PDF"}...`
                    : `Uploading ${activeFileName ?? "PDF"} to Cloudflare R2...`}
                </span>
              </span>
              {phase === "uploading" ? (
                <button
                  type="button"
                  onClick={handleCancelUpload}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-muted hover:text-foreground"
                >
                  <X className="h-3 w-3" aria-hidden />
                  <span>Cancel</span>
                </button>
              ) : null}
            </div>

            {progress ? (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-150"
                    style={{ width: `${progress.percent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted">
                  <span>
                    {formatFileSize(progress.loaded)} / {formatFileSize(progress.total)}
                  </span>
                  <span className="font-semibold text-primary">
                    {progress.percent}%
                  </span>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <FileUp className="h-5 w-5 text-primary" aria-hidden />
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-foreground">
                Drag &amp; drop a PDF here, or{" "}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isBusy}
                  className="text-primary underline hover:opacity-80"
                >
                  browse files
                </button>
              </p>
              <p className="text-[11px] text-muted">
                Schema filename:{" "}
                <code className="rounded bg-surface px-1 py-0.5 text-[10px] text-foreground">
                  {expectedName}
                </code>{" "}
                &middot; Max 250 MB &middot; Auto-extracts page count
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Feedback Alerts */}
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p className="leading-relaxed">{errorMessage}</p>
        </div>
      ) : null}

      {successNote ? (
        <div
          aria-live="polite"
          className="flex items-start gap-2 rounded-xl border border-emerald-600/30 bg-emerald-600/10 p-3 text-xs text-emerald-800 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p className="leading-relaxed">{successNote}</p>
        </div>
      ) : null}

      {/* External URL Override & Metadata Controls */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowExternalInput((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
          >
            <Link2 className="h-3.5 w-3.5" aria-hidden />
            <span>
              {showExternalInput
                ? "Hide Direct URL / Metadata"
                : "Paste External PDF URL Override"}
            </span>
          </button>

          {currentUrl ? (
            <button
              type="button"
              onClick={() => void handleDeleteFromR2()}
              disabled={isBusy}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-50 dark:text-red-400"
            >
              <Trash2 className="h-3 w-3" aria-hidden />
              <span>
                {phase === "deleting" ? "Deleting..." : "Delete from R2"}
              </span>
            </button>
          ) : null}
        </div>

        {showExternalInput ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_110px_auto]">
            <label className="space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                Direct PDF URL (R2 or External)
              </span>
              <input
                type="url"
                value={currentUrl}
                onChange={(event) => {
                  const val = event.target.value;
                  onChange({
                    ...asset,
                    external_url: val.trim() ? val : null,
                    available: val.trim().length > 0 ? true : asset.available,
                  });
                }}
                placeholder="https://books.yourdomain.com/books/..."
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground placeholder:text-muted focus:border-primary/50 focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                Pages
              </span>
              <input
                type="number"
                min={0}
                max={100000}
                value={asset.pages ?? ""}
                onChange={(event) => {
                  const raw = event.target.value.trim();
                  const parsed = raw === "" ? null : Number(raw);
                  onChange({
                    ...asset,
                    pages:
                      parsed !== null && Number.isInteger(parsed) && parsed >= 0
                        ? parsed
                        : null,
                  });
                }}
                placeholder="Auto"
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground placeholder:text-muted focus:border-primary/50 focus:outline-none"
              />
            </label>

            <label className="flex h-9 items-center gap-2 self-end rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={asset.available}
                onChange={(event) =>
                  onChange({ ...asset, available: event.target.checked })
                }
                className="h-3.5 w-3.5 accent-primary"
              />
              <span>Available</span>
            </label>
          </div>
        ) : null}
      </div>
    </div>
  );
}
