import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import {
  ALLOWED_PDF_CONTENT_TYPE,
  PRESIGN_EXPIRES_SECONDS,
  R2ConfigError,
  buildPdfObjectKey,
  buildPublicR2Url,
  createPresignedUploadUrl,
  getR2Config,
  getR2MaxUploadBytes,
  type PdfAssetType,
  type PresignRequestPayload,
  type PresignResponsePayload,
} from "@/lib/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const VALID_BOOK_ID = /^[a-zA-Z0-9_-]{1,120}$/;

function isPdfAssetType(value: unknown): value is PdfAssetType {
  return value === "matn" || value === "sharh" || value === "past_paper";
}

function validatePresignPayload(
  raw: unknown,
  maxBytes: number
):
  | { ok: true; data: PresignRequestPayload }
  | { ok: false; error: string; status: 400 | 413 } {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, error: "Request body must be a JSON object.", status: 400 };
  }

  const record = raw as Record<string, unknown>;

  const bookId = typeof record.bookId === "string" ? record.bookId.trim() : "";
  if (!VALID_BOOK_ID.test(bookId)) {
    return { ok: false, error: "Invalid or missing bookId.", status: 400 };
  }

  const year = record.year;
  if (typeof year !== "number" || !Number.isInteger(year) || year < 1 || year > 10) {
    return { ok: false, error: "year must be an integer between 1 and 10.", status: 400 };
  }

  const semester = record.semester;
  if (
    typeof semester !== "number" ||
    !Number.isInteger(semester) ||
    semester < 1 ||
    semester > 20
  ) {
    return { ok: false, error: "semester must be an integer between 1 and 20.", status: 400 };
  }

  const subjectSlug =
    typeof record.subjectSlug === "string" ? record.subjectSlug.trim() : "";
  if (!subjectSlug || subjectSlug.length > 80) {
    return { ok: false, error: "Invalid or missing subjectSlug.", status: 400 };
  }

  const assetType = record.assetType;
  if (!isPdfAssetType(assetType)) {
    return {
      ok: false,
      error: 'assetType must be one of "matn", "sharh", or "past_paper".',
      status: 400,
    };
  }

  const fileName = typeof record.fileName === "string" ? record.fileName.trim() : "";
  if (!fileName || fileName.length > 255) {
    return { ok: false, error: "Invalid or missing fileName.", status: 400 };
  }
  if (!fileName.toLowerCase().endsWith(".pdf")) {
    return { ok: false, error: "Only .pdf files are permitted.", status: 400 };
  }

  const contentType =
    typeof record.contentType === "string"
      ? record.contentType.trim().toLowerCase()
      : "";
  if (contentType !== ALLOWED_PDF_CONTENT_TYPE) {
    return {
      ok: false,
      error: `Only MIME type "${ALLOWED_PDF_CONTENT_TYPE}" is permitted.`,
      status: 400,
    };
  }

  const fileSize = record.fileSize;
  if (typeof fileSize !== "number" || !Number.isFinite(fileSize) || fileSize <= 0) {
    return { ok: false, error: "fileSize must be a positive number of bytes.", status: 400 };
  }

  if (fileSize > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      error: `File exceeds the maximum allowed upload size of ${maxMb} MB.`,
      status: 413,
    };
  }

  return {
    ok: true,
    data: {
      bookId,
      year,
      semester,
      subjectSlug,
      assetType,
      fileName,
      contentType: ALLOWED_PDF_CONTENT_TYPE,
      fileSize: Math.ceil(fileSize),
    },
  };
}

/**
 * POST /api/storage/presign (Admin Protected)
 * Validates PDF metadata and returns a 10-minute presigned Cloudflare R2 PUT URL
 * so the browser uploads multi-volume PDFs directly to object storage.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdminSession(request);
  if (!auth.ok) return auth.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const maxUploadBytes = getR2MaxUploadBytes();
  const validation = validatePresignPayload(rawBody, maxUploadBytes);
  if (!validation.ok) {
    return NextResponse.json(
      { error: validation.error },
      { status: validation.status, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const config = getR2Config();
    const { bookId, year, semester, subjectSlug, assetType, fileName } = validation.data;

    const objectKey = buildPdfObjectKey({
      bookId,
      year,
      semester,
      subjectSlug,
      assetType,
      fileName,
    });

    const uploadUrl = await createPresignedUploadUrl({
      objectKey,
      contentType: ALLOWED_PDF_CONTENT_TYPE,
      expiresInSeconds: PRESIGN_EXPIRES_SECONDS,
      config,
    });

    const publicUrl = buildPublicR2Url(objectKey, config.publicBaseUrl);

    const payload: PresignResponsePayload = {
      uploadUrl,
      publicUrl,
      objectKey,
      expiresIn: PRESIGN_EXPIRES_SECONDS,
      maxUploadBytes,
    };

    return NextResponse.json(payload, { status: 200, headers: NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof R2ConfigError) {
      return NextResponse.json(
        { error: error.message },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: "Failed to generate Cloudflare R2 upload URL." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
