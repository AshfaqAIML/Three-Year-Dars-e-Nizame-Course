"use client";

import type { FlattenedBook, PdfAsset } from "@/types/curriculum";

export type AdminPdfAssetType = "matn" | "sharh" | "past_paper";

export interface UploadProgressInfo {
  loaded: number;
  total: number;
  percent: number;
}

export interface DirectR2UploadResult {
  publicUrl: string;
  objectKey: string;
  pages: number | null;
  fileSize: number;
  fileName: string;
}

export interface BulkFileMatch {
  bookId: string | null;
  assetType: AdminPdfAssetType;
  confidence: "exact" | "suggested" | "unmatched";
  reason: string;
}

export const CLIENT_DEFAULT_MAX_MB = 250;

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

/**
 * Validates extension, file size, MIME type, and actual `%PDF-` header magic bytes
 * so corrupted or renamed non-PDF files are rejected before requesting an R2 URL.
 */
export async function validatePdfFile(
  file: File,
  maxMb: number = CLIENT_DEFAULT_MAX_MB
): Promise<{ ok: true } | { ok: false; error: string }> {
  const lowerName = file.name.trim().toLowerCase();
  if (!lowerName.endsWith(".pdf")) {
    return {
      ok: false,
      error: `"${file.name}" does not have a .pdf extension. Only PDF documents are allowed.`,
    };
  }

  if (file.size <= 0) {
    return { ok: false, error: `"${file.name}" is empty (0 bytes).` };
  }

  const maxBytes = maxMb * 1024 * 1024;
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `"${file.name}" (${formatFileSize(file.size)}) exceeds the ${maxMb} MB upload limit.`,
    };
  }

  // Some Windows browsers leave file.type empty for local PDFs; check magic bytes either way
  if (file.type && file.type.toLowerCase() !== "application/pdf") {
    return {
      ok: false,
      error: `"${file.name}" has MIME type "${file.type}". Expected "application/pdf".`,
    };
  }

  try {
    const headerSlice = await file.slice(0, 5).arrayBuffer();
    const bytes = new Uint8Array(headerSlice);
    const header = String.fromCharCode(
      bytes[0] ?? 0,
      bytes[1] ?? 0,
      bytes[2] ?? 0,
      bytes[3] ?? 0,
      bytes[4] ?? 0
    );
    if (header !== "%PDF-") {
      return {
        ok: false,
        error: `"${file.name}" is not a valid PDF document (missing %PDF- header).`,
      };
    }
  } catch {
    return {
      ok: false,
      error: `Could not read "${file.name}" from disk. Check file permissions and try again.`,
    };
  }

  return { ok: true };
}

/**
 * Extracts the exact page count of a local PDF client-side using pdfjs-dist
 * (already installed in Prompt 5 with /pdf.worker.min.mjs) and destroys the
 * document immediately afterward to keep laptop RAM usage low.
 */
export async function extractPdfPageCount(file: File): Promise<number | null> {
  try {
    const pdfjsLib = await import("pdfjs-dist");
    pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      isEvalSupported: false,
      disableFontFace: true,
    });

    const doc = await loadingTask.promise;
    const pageCount = doc.numPages;
    await doc.destroy();

    return Number.isInteger(pageCount) && pageCount > 0 ? pageCount : null;
  } catch {
    return null;
  }
}

interface PresignApiResponse {
  uploadUrl?: string;
  publicUrl?: string;
  objectKey?: string;
  error?: string;
}

/**
 * Requests a 10-minute presigned PUT URL from /api/storage/presign and streams
 * the PDF directly from the browser to Cloudflare R2 using XMLHttpRequest so
 * callers get real-time percentage upload progress and clear CORS diagnostics.
 */
export async function uploadPdfDirectToR2(params: {
  book: FlattenedBook;
  assetType: AdminPdfAssetType;
  file: File;
  precomputedPages?: number | null;
  onProgress?: (progress: UploadProgressInfo) => void;
  onXhrCreated?: (xhr: XMLHttpRequest) => void;
}): Promise<DirectR2UploadResult> {
  const validation = await validatePdfFile(params.file);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const pages =
    params.precomputedPages !== undefined
      ? params.precomputedPages
      : await extractPdfPageCount(params.file);

  const presignRes = await fetch("/api/storage/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bookId: params.book.id,
      year: params.book.year,
      semester: params.book.semester,
      subjectSlug: params.book.subject_slug,
      assetType: params.assetType,
      fileName: params.file.name,
      contentType: "application/pdf",
      fileSize: params.file.size,
    }),
  });

  let presignJson: PresignApiResponse = {};
  try {
    presignJson = (await presignRes.json()) as PresignApiResponse;
  } catch {
    // Non-JSON response handled below
  }

  if (presignRes.status === 401 || presignRes.status === 403) {
    throw new Error(
      "Your admin session expired. Sign in again at /admin/login and retry."
    );
  }

  if (presignRes.status === 503) {
    throw new Error(
      presignJson.error ||
        "Cloudflare R2 environment variables are not configured on the server."
    );
  }

  if (!presignRes.ok || !presignJson.uploadUrl || !presignJson.publicUrl || !presignJson.objectKey) {
    throw new Error(
      presignJson.error ||
        `Failed to obtain presigned R2 upload URL (HTTP ${presignRes.status}).`
    );
  }

  const { uploadUrl, publicUrl, objectKey } = presignJson;

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    params.onXhrCreated?.(xhr);

    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", "application/pdf");

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || event.total <= 0) return;
      const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
      params.onProgress?.({
        loaded: event.loaded,
        total: event.total,
        percent,
      });
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        params.onProgress?.({
          loaded: params.file.size,
          total: params.file.size,
          percent: 100,
        });
        resolve();
        return;
      }

      if (xhr.status === 403) {
        reject(
          new Error(
            "Cloudflare R2 rejected the upload (HTTP 403). Verify R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY have Object Write permission on this bucket and that the presigned URL did not expire."
          )
        );
        return;
      }

      reject(
        new Error(
          `Cloudflare R2 upload failed with HTTP ${xhr.status}. Check bucket status and try again.`
        )
      );
    };

    xhr.onerror = () => {
      const origin =
        typeof window !== "undefined" ? window.location.origin : "this domain";
      reject(
        new Error(
          `Direct upload to Cloudflare R2 was blocked by the browser (likely a CORS policy error). Ensure your R2 bucket CORS policy allows PUT and Content-Type from ${origin} (see docs/cloudflare-r2-setup.md).`
        )
      );
    };

    xhr.onabort = () => {
      reject(new Error("Upload cancelled."));
    };

    xhr.send(params.file);
  });

  return {
    publicUrl,
    objectKey,
    pages,
    fileSize: params.file.size,
    fileName: params.file.name,
  };
}

/**
 * Deletes an existing R2 PDF by its public URL via DELETE /api/storage/delete.
 */
export async function deleteR2AssetByPublicUrl(
  publicUrl: string
): Promise<{ ok: true; objectKey: string } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/storage/delete", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ publicUrl }),
    });

    const json = (await res.json().catch(() => ({}))) as {
      deleted?: boolean;
      objectKey?: string;
      error?: string;
    };

    if (!res.ok) {
      return {
        ok: false,
        error: json.error || `Failed to delete R2 object (HTTP ${res.status}).`,
      };
    }

    return { ok: true, objectKey: json.objectKey ?? "" };
  } catch {
    return { ok: false, error: "Network error while requesting R2 deletion." };
  }
}

function normalizeFileKey(name: string): string {
  const base = name.trim().split(/[/\\]/).pop() ?? "";
  return base
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\.pdf$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getBasenameFromPath(path: string | null | undefined): string | null {
  if (!path) return null;
  const trimmed = path.trim();
  if (!trimmed) return null;
  const withoutQuery = trimmed.split("?")[0] ?? trimmed;
  const base = withoutQuery.split(/[/\\]/).pop() ?? "";
  return base.length > 0 ? base : null;
}

export function getExpectedFilename(
  book: FlattenedBook,
  assetType: AdminPdfAssetType
): string {
  if (assetType === "matn") {
    const existing = getBasenameFromPath(book.resources.arabic_matn_pdf.file_path);
    return existing ?? `${book.id}-matn.pdf`;
  }
  if (assetType === "sharh") {
    const existing = getBasenameFromPath(book.resources.urdu_sharh_pdf.file_path);
    return existing ?? `${book.id}-sharh.pdf`;
  }
  const past = book.resources.past_papers_pdf;
  const existing =
    typeof past === "string"
      ? getBasenameFromPath(past)
      : getBasenameFromPath(past?.file_path);
  return existing ?? `${book.id}-past-papers.pdf`;
}

function inferAssetTypeFromFilename(normalizedBase: string): AdminPdfAssetType {
  if (
    normalizedBase.includes("past-paper") ||
    normalizedBase.includes("pastpaper") ||
    normalizedBase.includes("exam") ||
    normalizedBase.includes("paper")
  ) {
    return "past_paper";
  }
  if (
    normalizedBase.includes("sharh") ||
    normalizedBase.includes("shuruhat") ||
    normalizedBase.includes("urdu") ||
    normalizedBase.includes("tashreeh") ||
    normalizedBase.includes("tarjuma")
  ) {
    return "sharh";
  }
  return "matn";
}

function tokenizeSlug(slug: string): string[] {
  const stopWords = new Set([
    "al",
    "ul",
    "us",
    "un",
    "ur",
    "fi",
    "of",
    "the",
    "and",
    "matn",
    "sharh",
    "urdu",
    "arabic",
    "pdf",
    "book",
    "vol",
    "part",
    "past",
    "paper",
    "papers",
  ]);
  return slug
    .split("-")
    .filter((token) => token.length >= 2 && !stopWords.has(token));
}

function getPastPaperFilePath(
  past: string | PdfAsset | null | undefined
): string | null {
  if (!past) return null;
  if (typeof past === "string") return past;
  return past.file_path;
}

/**
 * Matches a dropped PDF filename against every syllabus book's schema file_path,
 * book ID, or normalized title slug for Bulk Upload Checklist Mode.
 */
export function matchFilenameToBook(
  fileName: string,
  books: readonly FlattenedBook[]
): BulkFileMatch {
  const normalized = normalizeFileKey(fileName);
  const inferredAsset = inferAssetTypeFromFilename(normalized);

  if (!normalized) {
    return {
      bookId: null,
      assetType: inferredAsset,
      confidence: "unmatched",
      reason: "Filename could not be normalized.",
    };
  }

  // Pass 1: Exact schema filename match against file_path or book.id patterns
  for (const book of books) {
    const matnKey = normalizeFileKey(
      book.resources.arabic_matn_pdf.file_path ?? ""
    );
    const sharhKey = normalizeFileKey(
      book.resources.urdu_sharh_pdf.file_path ?? ""
    );
    const pastKey = normalizeFileKey(
      getPastPaperFilePath(book.resources.past_papers_pdf) ?? ""
    );
    const idKey = normalizeFileKey(book.id);

    if (matnKey && normalized === matnKey) {
      return {
        bookId: book.id,
        assetType: "matn",
        confidence: "exact",
        reason: "Exact match with schema arabic_matn_pdf filename",
      };
    }
    if (sharhKey && normalized === sharhKey) {
      return {
        bookId: book.id,
        assetType: "sharh",
        confidence: "exact",
        reason: "Exact match with schema urdu_sharh_pdf filename",
      };
    }
    if (pastKey && normalized === pastKey) {
      return {
        bookId: book.id,
        assetType: "past_paper",
        confidence: "exact",
        reason: "Exact match with schema past_papers_pdf filename",
      };
    }
    if (
      normalized === idKey ||
      normalized === `${idKey}-matn` ||
      normalized === `${idKey}-sharh` ||
      normalized === `${idKey}-past-paper` ||
      normalized === `${idKey}-past-papers`
    ) {
      return {
        bookId: book.id,
        assetType: inferredAsset,
        confidence: "exact",
        reason: "Matched book ID naming pattern",
      };
    }
  }

  // Pass 2: Token overlap against book title + subject + schema filenames
  const fileTokens = new Set(tokenizeSlug(normalized));
  if (fileTokens.size === 0) {
    return {
      bookId: null,
      assetType: inferredAsset,
      confidence: "unmatched",
      reason: "No recognizable title tokens found — select book manually.",
    };
  }

  let bestBook: FlattenedBook | null = null;
  let bestScore = 0;

  for (const book of books) {
    const candidateSlug = normalizeFileKey(
      `${book.title} ${book.resources.arabic_matn_pdf.file_path ?? ""} ${
        book.resources.urdu_sharh_pdf.file_path ?? ""
      }`
    );
    const bookTokens = new Set(tokenizeSlug(candidateSlug));
    let matches = 0;
    let charWeight = 0;

    fileTokens.forEach((token) => {
      if (bookTokens.has(token)) {
        matches += 1;
        charWeight += token.length;
      }
    });

    const score = matches * 10 + charWeight;
    if (matches >= 1 && score > bestScore) {
      bestScore = score;
      bestBook = book;
    }
  }

  if (bestBook && bestScore >= 14) {
    return {
      bookId: bestBook.id,
      assetType: inferredAsset,
      confidence: "suggested",
      reason: `Suggested match by title keywords (${bestBook.title})`,
    };
  }

  return {
    bookId: null,
    assetType: inferredAsset,
    confidence: "unmatched",
    reason: "No automatic match — choose target book and slot manually.",
  };
}
