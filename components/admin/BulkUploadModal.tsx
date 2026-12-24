"use client";

import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileUp,
  GitCommitHorizontal,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import { resolvePdfUrl } from "@/lib/curriculum";
import {
  extractPdfPageCount,
  formatFileSize,
  getExpectedFilename,
  matchFilenameToBook,
  uploadPdfDirectToR2,
  validatePdfFile,
  type AdminPdfAssetType,
} from "@/lib/pdf-client";
import { cn, formatOrderBadge } from "@/lib/utils";
import type { CurriculumBook, FlattenedBook, PdfAsset } from "@/types/curriculum";

interface BulkUploadModalProps {
  books: FlattenedBook[];
  onClose: () => void;
  onBatchCommitted: (updatedBooks: CurriculumBook[], commitSha: string | null) => void;
}

type QueueStatus =
  | "pending"
  | "inspecting"
  | "uploading"
  | "uploaded"
  | "committed"
  | "error";

interface BulkQueueItem {
  localId: string;
  file: File;
  bookId: string | null;
  assetType: AdminPdfAssetType;
  confidence: "exact" | "suggested" | "unmatched";
  matchReason: string;
  status: QueueStatus;
  progressPct: number;
  pages: number | null;
  publicUrl: string | null;
  objectKey: string | null;
  error: string | null;
}

export function BulkUploadModal({
  books,
  onClose,
  onBatchCommitted,
}: BulkUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [queue, setQueue] = useState<BulkQueueItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [commitResult, setCommitResult] = useState<{
    sha: string | null;
    url: string | null;
    count: number;
  } | null>(null);
  const [copiedGuide, setCopiedGuide] = useState(false);

  const booksById = useMemo(() => {
    const map = new Map<string, FlattenedBook>();
    for (const book of books) {
      map.set(book.id, book);
    }
    return map;
  }, [books]);

  const missingFilenamesList = useMemo(() => {
    const lines: string[] = [];
    for (const book of books) {
      const matnReady =
        book.resources.arabic_matn_pdf.available &&
        resolvePdfUrl(book.resources.arabic_matn_pdf) !== null;
      const sharhReady =
        book.resources.urdu_sharh_pdf.available &&
        resolvePdfUrl(book.resources.urdu_sharh_pdf) !== null;

      if (!matnReady) {
        lines.push(`${getExpectedFilename(book, "matn")}  # ${book.title} (Matn)`);
      }
      if (!sharhReady) {
        lines.push(`${getExpectedFilename(book, "sharh")}  # ${book.title} (Sharh)`);
      }
    }
    return lines;
  }, [books]);

  const enqueueFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    setGlobalError(null);
    setCommitResult(null);

    const nextItems: BulkQueueItem[] = incoming.map((file, idx) => {
      const match = matchFilenameToBook(file.name, books);
      return {
        localId: `${Date.now()}-${idx}-${file.name}`,
        file,
        bookId: match.bookId,
        assetType: match.assetType,
        confidence: match.confidence,
        matchReason: match.reason,
        status: "pending",
        progressPct: 0,
        pages: null,
        publicUrl: null,
        objectKey: null,
        error: null,
      };
    });

    setQueue((prev) => [...prev, ...nextItems]);
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      enqueueFiles(event.target.files);
    }
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isRunning) return;
    enqueueFiles(event.dataTransfer.files);
  };

  const updateItem = (localId: string, patch: Partial<BulkQueueItem>) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.localId === localId ? { ...item, ...patch } : item
      )
    );
  };

  const removeItem = (localId: string) => {
    setQueue((prev) => prev.filter((item) => item.localId !== localId));
  };

  const handleCopyChecklist = async () => {
    try {
      await navigator.clipboard.writeText(missingFilenamesList.join("\n"));
      setCopiedGuide(true);
      setTimeout(() => setCopiedGuide(false), 2000);
    } catch {
      setGlobalError("Clipboard permission denied.");
    }
  };

  const readyToUploadItems = queue.filter(
    (item) =>
      item.bookId !== null &&
      (item.status === "pending" || item.status === "error" || item.status === "uploaded")
  );

  const handleRunBatch = async () => {
    if (isRunning || readyToUploadItems.length === 0) return;

    setIsRunning(true);
    setGlobalError(null);
    setCommitResult(null);

    const uploadedItems: Array<{
      localId: string;
      bookId: string;
      assetType: AdminPdfAssetType;
      publicUrl: string;
      objectKey: string;
      pages: number | null;
    }> = [];

    for (const item of readyToUploadItems) {
      const book = item.bookId ? booksById.get(item.bookId) : undefined;
      if (!book) continue;

      // Reuse already-uploaded R2 URLs if a previous commit failed and the user retries
      if (item.status === "uploaded" && item.publicUrl && item.objectKey) {
        uploadedItems.push({
          localId: item.localId,
          bookId: book.id,
          assetType: item.assetType,
          publicUrl: item.publicUrl,
          objectKey: item.objectKey,
          pages: item.pages,
        });
        continue;
      }

      updateItem(item.localId, {
        status: "inspecting",
        progressPct: 0,
        error: null,
      });

      const validation = await validatePdfFile(item.file);
      if (!validation.ok) {
        updateItem(item.localId, { status: "error", error: validation.error });
        continue;
      }

      const pages = await extractPdfPageCount(item.file);
      updateItem(item.localId, { status: "uploading", pages });

      try {
        const result = await uploadPdfDirectToR2({
          book,
          assetType: item.assetType,
          file: item.file,
          precomputedPages: pages,
          onProgress: (info) =>
            updateItem(item.localId, { progressPct: info.percent }),
        });

        updateItem(item.localId, {
          status: "uploaded",
          progressPct: 100,
          pages: result.pages,
          publicUrl: result.publicUrl,
          objectKey: result.objectKey,
          error: null,
        });

        uploadedItems.push({
          localId: item.localId,
          bookId: book.id,
          assetType: item.assetType,
          publicUrl: result.publicUrl,
          objectKey: result.objectKey,
          pages: result.pages,
        });
      } catch (error) {
        updateItem(item.localId, {
          status: "error",
          error: error instanceof Error ? error.message : "Upload failed.",
        });
      }
    }

    if (uploadedItems.length === 0) {
      setIsRunning(false);
      setGlobalError(
        "No files succeeded during R2 upload. Fix the highlighted errors and retry."
      );
      return;
    }

    // Consolidate all uploaded PDFs per book into a single GitHub commit
    const groupedByBook = new Map<
      string,
      {
        arabic_matn_pdf?: Partial<PdfAsset>;
        urdu_sharh_pdf?: Partial<PdfAsset>;
        past_papers_pdf?: Partial<PdfAsset>;
      }
    >();

    for (const entry of uploadedItems) {
      const existing = groupedByBook.get(entry.bookId) ?? {};
      const patch: Partial<PdfAsset> = {
        available: true,
        external_url: entry.publicUrl,
        file_path: `/${entry.objectKey}`,
        ...(entry.pages !== null ? { pages: entry.pages } : {}),
      };

      if (entry.assetType === "matn") {
        existing.arabic_matn_pdf = patch;
      } else if (entry.assetType === "sharh") {
        existing.urdu_sharh_pdf = patch;
      } else {
        existing.past_papers_pdf = patch;
      }
      groupedByBook.set(entry.bookId, existing);
    }

    const updatesPayload = Array.from(groupedByBook.entries()).map(
      ([bookId, resources]) => ({
        bookId,
        resources,
      })
    );

    try {
      const commitRes = await fetch("/api/curriculum/book", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          updates: updatesPayload,
          commitMessage: `chore(curriculum): bulk attach ${uploadedItems.length} PDF${
            uploadedItems.length === 1 ? "" : "s"
          } across ${updatesPayload.length} book${
            updatesPayload.length === 1 ? "" : "s"
          }`,
        }),
      });

      const commitJson = (await commitRes.json().catch(() => ({}))) as {
        updated?: boolean;
        books?: CurriculumBook[];
        commitSha?: string | null;
        commitUrl?: string | null;
        error?: string;
      };

      if (!commitRes.ok || !commitJson.updated || !commitJson.books) {
        setGlobalError(
          commitJson.error ||
            `R2 uploads finished, but the consolidated GitHub commit failed (HTTP ${commitRes.status}). Click retry to commit without re-uploading.`
        );
        setIsRunning(false);
        return;
      }

      const committedIds = new Set(uploadedItems.map((u) => u.localId));
      setQueue((prev) =>
        prev.map((item) =>
          committedIds.has(item.localId)
            ? { ...item, status: "committed" }
            : item
        )
      );

      setCommitResult({
        sha: commitJson.commitSha ?? null,
        url: commitJson.commitUrl ?? null,
        count: uploadedItems.length,
      });

      onBatchCommitted(commitJson.books, commitJson.commitSha ?? null);
    } catch {
      setGlobalError(
        "R2 uploads succeeded, but the network request to /api/curriculum/book failed. Click retry to commit without re-uploading."
      );
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bulk PDF upload checklist mode"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={() => {
          if (!isRunning) onClose();
        }}
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border bg-surface-muted/60 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Bulk Upload Checklist Mode
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Drop multiple renamed PDFs (e.g.{" "}
              <code className="rounded bg-background px-1 py-0.5 text-[11px] text-primary">
                mukhtasar-al-quduri-matn.pdf
              </code>
              ) to auto-match books, stream all files to Cloudflare R2, and save
              in one consolidated GitHub commit.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isRunning}
            aria-label="Close bulk upload modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted hover:text-foreground disabled:opacity-40"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        {/* Body */}
        <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto p-5">
          {/* Multi-file dropzone */}
          <div
            onDragOver={(event) => {
              event.preventDefault();
              if (!isRunning) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={cn(
              "rounded-2xl border-2 border-dashed p-6 text-center transition-colors",
              isDragging
                ? "border-primary bg-primary/10"
                : "border-border bg-surface-muted/40 hover:border-gold/60"
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="application/pdf,.pdf"
              disabled={isRunning}
              onChange={handleInputChange}
              className="hidden"
            />
            <FileUp className="mx-auto h-6 w-6 text-primary" aria-hidden />
            <p className="mt-2 text-sm font-semibold text-foreground">
              Drop multiple PDFs here, or{" "}
              <button
                type="button"
                disabled={isRunning}
                onClick={() => fileInputRef.current?.click()}
                className="text-primary underline hover:opacity-80"
              >
                select files
              </button>
            </p>
            <p className="mt-1 text-xs text-muted">
              Matches schema filenames, book IDs, or title keywords automatically.
              You can adjust any match below before uploading.
            </p>
          </div>

          {/* Copyable missing filename reference */}
          {missingFilenamesList.length > 0 ? (
            <details className="rounded-xl border border-border bg-background p-3">
              <summary className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-foreground">
                <span>
                  Missing Schema Filenames Reference ({missingFilenamesList.length}{" "}
                  remaining)
                </span>
                <button
                  type="button"
                  onClick={(event) => {
                    event.preventDefault();
                    void handleCopyChecklist();
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-primary hover:bg-surface-muted"
                >
                  {copiedGuide ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" aria-hidden />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden />
                      <span>Copy Checklist</span>
                    </>
                  )}
                </button>
              </summary>
              <pre className="scrollbar-thin mt-2 max-h-40 overflow-auto rounded-lg bg-surface-muted/70 p-2.5 font-mono text-[11px] text-foreground">
                {missingFilenamesList.join("\n")}
              </pre>
            </details>
          ) : null}

          {/* Queue Table */}
          {queue.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">
                  Upload Queue ({queue.length} file{queue.length === 1 ? "" : "s"})
                </span>
                {!isRunning ? (
                  <button
                    type="button"
                    onClick={() => setQueue([])}
                    className="text-xs font-medium text-muted hover:text-foreground"
                  >
                    Clear queue
                  </button>
                ) : null}
              </div>

              <div className="space-y-2">
                {queue.map((item) => (
                  <div
                    key={item.localId}
                    className="rounded-xl border border-border bg-background p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-xs font-bold text-foreground">
                            {item.file.name}
                          </p>
                          <span className="text-[11px] text-muted">
                            ({formatFileSize(item.file.size)})
                          </span>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                              item.confidence === "exact" &&
                                "bg-emerald-600/15 text-emerald-800 dark:text-emerald-300",
                              item.confidence === "suggested" &&
                                "bg-gold/20 text-foreground",
                              item.confidence === "unmatched" &&
                                "bg-red-500/15 text-red-700 dark:text-red-300"
                            )}
                          >
                            {item.confidence === "exact"
                              ? "Exact Match"
                              : item.confidence === "suggested"
                              ? "Suggested"
                              : "Select Book"}
                          </span>
                          {item.pages ? (
                            <span className="text-[11px] text-muted">
                              {item.pages} pages
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {item.matchReason}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {item.status === "committed" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" aria-hidden />
                            Committed
                          </span>
                        ) : item.status === "uploaded" ? (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                            On R2 (Pending commit)
                          </span>
                        ) : item.status === "uploading" ||
                          item.status === "inspecting" ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                            {item.status === "inspecting"
                              ? "Counting pages..."
                              : `${item.progressPct}%`}
                          </span>
                        ) : null}

                        {!isRunning && item.status !== "committed" ? (
                          <button
                            type="button"
                            onClick={() => removeItem(item.localId)}
                            aria-label={`Remove ${item.file.name}`}
                            className="rounded-md p-1 text-muted hover:bg-surface-muted hover:text-foreground"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden />
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {/* Manual Book & Asset Slot Selectors */}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_160px]">
                      <select
                        aria-label={`Target book for ${item.file.name}`}
                        disabled={isRunning || item.status === "committed"}
                        value={item.bookId ?? ""}
                        onChange={(event) =>
                          updateItem(item.localId, {
                            bookId: event.target.value || null,
                            confidence: event.target.value ? "exact" : "unmatched",
                          })
                        }
                        className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground focus:outline-none disabled:opacity-60"
                      >
                        <option value="">— Select Syllabus Book —</option>
                        {books.map((book) => (
                          <option key={book.id} value={book.id}>
                            {formatOrderBadge(book.order)} · Y{book.year} S
                            {book.semester} · {book.title}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label={`Asset slot for ${item.file.name}`}
                        disabled={isRunning || item.status === "committed"}
                        value={item.assetType}
                        onChange={(event) =>
                          updateItem(item.localId, {
                            assetType: event.target.value as AdminPdfAssetType,
                          })
                        }
                        className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground focus:outline-none disabled:opacity-60"
                      >
                        <option value="matn">Arabic Matn PDF</option>
                        <option value="sharh">Urdu Sharh PDF</option>
                        <option value="past_paper">Past Papers PDF</option>
                      </select>
                    </div>

                    {item.status === "uploading" ? (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-150"
                          style={{ width: `${item.progressPct}%` }}
                        />
                      </div>
                    ) : null}

                    {item.error ? (
                      <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                        {item.error}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="border-t border-border bg-surface-muted/60 px-5 py-3.5 space-y-2.5">
          {globalError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-700 dark:text-red-300"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <p className="leading-relaxed">{globalError}</p>
            </div>
          ) : null}

          {commitResult ? (
            <div
              aria-live="polite"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-600/30 bg-emerald-600/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
                Uploaded &amp; committed {commitResult.count} PDF
                {commitResult.count === 1 ? "" : "s"} in 1 GitHub commit
                {commitResult.sha ? ` (${commitResult.sha.slice(0, 7)})` : ""}
              </span>
              {commitResult.url ? (
                <a
                  href={commitResult.url}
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

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isRunning}
              className="rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted disabled:opacity-50"
            >
              Close
            </button>

            <button
              type="button"
              onClick={() => void handleRunBatch()}
              disabled={isRunning || readyToUploadItems.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {isRunning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  <span>Uploading to R2 &amp; Committing...</span>
                </>
              ) : (
                <>
                  <GitCommitHorizontal className="h-4 w-4" aria-hidden />
                  <span>
                    Upload {readyToUploadItems.length} Matched PDF
                    {readyToUploadItems.length === 1 ? "" : "s"} &amp; Commit
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
