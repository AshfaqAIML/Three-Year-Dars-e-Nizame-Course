import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import {
  R2ConfigError,
  deleteR2Object,
  extractObjectKeyFromPublicUrl,
  getR2Config,
  isValidR2ObjectKey,
  type DeleteStoragePayload,
} from "@/lib/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

function parseDeletePayload(raw: unknown): DeleteStoragePayload | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;

  const objectKey =
    typeof record.objectKey === "string" && record.objectKey.trim().length > 0
      ? record.objectKey.trim()
      : undefined;

  const publicUrl =
    typeof record.publicUrl === "string" && record.publicUrl.trim().length > 0
      ? record.publicUrl.trim()
      : undefined;

  if (!objectKey && !publicUrl) return null;
  return { objectKey, publicUrl };
}

/**
 * DELETE /api/storage/delete (Admin Protected)
 * Safely removes a replaced syllabus PDF from Cloudflare R2 after verifying
 * the key strictly resides under books/year-{n}/semester-{n}/{subject}/{file}.pdf.
 */
export async function DELETE(request: Request): Promise<NextResponse> {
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

  const payload = parseDeletePayload(rawBody);
  if (!payload) {
    return NextResponse.json(
      { error: "Provide either objectKey or publicUrl to delete." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const config = getR2Config();

    let resolvedKey: string | null = null;
    if (payload.objectKey) {
      const normalized = payload.objectKey.replace(/^\/+/, "");
      resolvedKey = isValidR2ObjectKey(normalized) ? normalized : null;
    } else if (payload.publicUrl) {
      resolvedKey = extractObjectKeyFromPublicUrl(
        payload.publicUrl,
        config.publicBaseUrl
      );
    }

    if (!resolvedKey) {
      return NextResponse.json(
        {
          error:
            "Invalid R2 object key or URL. Only PDFs under books/year-{n}/semester-{n}/{subject}/{file}.pdf belonging to this bucket can be deleted.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    await deleteR2Object(resolvedKey, config);

    return NextResponse.json(
      { deleted: true, objectKey: resolvedKey },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    if (error instanceof R2ConfigError) {
      return NextResponse.json(
        { error: error.message },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: "Failed to delete PDF from Cloudflare R2." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
