import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export type PdfAssetType = "matn" | "sharh" | "past_paper";

export interface PresignRequestPayload {
  bookId: string;
  year: number;
  semester: number;
  subjectSlug: string;
  assetType: PdfAssetType;
  fileName: string;
  contentType: string;
  fileSize: number;
}

export interface PresignResponsePayload {
  uploadUrl: string;
  publicUrl: string;
  objectKey: string;
  expiresIn: number;
  maxUploadBytes: number;
}

export interface DeleteStoragePayload {
  objectKey?: string;
  publicUrl?: string;
}

export interface R2ServerConfig {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicBaseUrl: string;
}

export class R2ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "R2ConfigError";
  }
}

export const DEFAULT_MAX_UPLOAD_MB = 250;
export const PRESIGN_EXPIRES_SECONDS = 600; // 10 minutes
export const ALLOWED_PDF_CONTENT_TYPE = "application/pdf";

const VALID_ACCOUNT_ID = /^[a-zA-Z0-9-]+$/;
const VALID_OBJECT_KEY =
  /^books\/year-\d{1,2}\/semester-\d{1,2}\/[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9_-]*\.pdf$/;

function assertServerOnly(): void {
  if (typeof window !== "undefined") {
    throw new Error("lib/r2.ts must only be imported in server-side runtime code.");
  }
}

/**
 * Reads and validates server-side Cloudflare R2 configuration.
 * Never expose account credentials or secret keys to client bundles.
 */
export function getR2Config(): R2ServerConfig {
  assertServerOnly();

  const accountId = process.env.R2_ACCOUNT_ID?.trim() ?? "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() ?? "";
  const bucketName = process.env.R2_BUCKET_NAME?.trim() ?? "";
  const publicBaseUrl = process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim() ?? "";

  const missing: string[] = [];
  if (!accountId) missing.push("R2_ACCOUNT_ID");
  if (!accessKeyId) missing.push("R2_ACCESS_KEY_ID");
  if (!secretAccessKey) missing.push("R2_SECRET_ACCESS_KEY");
  if (!bucketName) missing.push("R2_BUCKET_NAME");
  if (!publicBaseUrl) missing.push("NEXT_PUBLIC_R2_PUBLIC_URL");

  if (missing.length > 0) {
    throw new R2ConfigError(
      `Missing Cloudflare R2 environment variable(s): ${missing.join(", ")}`
    );
  }

  if (!VALID_ACCOUNT_ID.test(accountId)) {
    throw new R2ConfigError("R2_ACCOUNT_ID contains invalid characters.");
  }

  let parsedPublicUrl: URL;
  try {
    parsedPublicUrl = new URL(publicBaseUrl);
  } catch {
    throw new R2ConfigError("NEXT_PUBLIC_R2_PUBLIC_URL must be a valid URL.");
  }

  if (parsedPublicUrl.protocol !== "https:" && parsedPublicUrl.protocol !== "http:") {
    throw new R2ConfigError("NEXT_PUBLIC_R2_PUBLIC_URL must use http:// or https://.");
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicBaseUrl: publicBaseUrl.replace(/\/+$/, ""),
  };
}

/**
 * Returns the maximum permitted PDF upload size in bytes.
 * Configurable via optional R2_MAX_UPLOAD_MB (defaults to 250 MB).
 */
export function getR2MaxUploadBytes(): number {
  const raw = process.env.R2_MAX_UPLOAD_MB;
  if (!raw) return DEFAULT_MAX_UPLOAD_MB * 1024 * 1024;

  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_MAX_UPLOAD_MB * 1024 * 1024;
  }

  const clampedMb = Math.min(5000, Math.max(1, Math.floor(parsed)));
  return clampedMb * 1024 * 1024;
}

/**
 * Creates a Cloudflare R2 S3-compatible client for the Node.js serverless
 * runtime (Vercel). Disables automatic flexible CRC32 checksum headers so
 * browser presigned PUTs do not fail with signature or CORS header
 * mismatches against R2. Forces path-style addressing
 * (https://{account}.r2.cloudflarestorage.com/{bucket}/{key}) so presigned
 * URLs match Cloudflare's documented format regardless of SDK version.
 */
export function createR2Client(config: R2ServerConfig = getR2Config()): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

/**
 * Converts arbitrary input into a safe lowercase kebab-case path segment.
 */
export function sanitizePathSegment(input: string, fallback: string, maxLen = 100): string {
  const cleaned = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (cleaned.length === 0) return fallback;
  return cleaned.slice(0, maxLen).replace(/-+$/g, "") || fallback;
}

/**
 * Generates a deterministic R2 object key matching the syllabus layout:
 * books/year-{year}/semester-{semester}/{subject_slug}/{filename}.pdf
 */
export function buildPdfObjectKey(params: {
  year: number;
  semester: number;
  subjectSlug: string;
  fileName: string;
  bookId: string;
  assetType: PdfAssetType;
}): string {
  const safeSubject = sanitizePathSegment(params.subjectSlug, "general", 80);

  // Strip any directory components from the user-supplied filename
  const rawBaseName = params.fileName.trim().split(/[/\\]/).pop() ?? "";
  const withoutExtension = rawBaseName.replace(/\.pdf$/i, "");

  // Fall back to bookId + assetType if filename is non-ASCII only (e.g. Arabic/Urdu name)
  const fallbackName = `${sanitizePathSegment(params.bookId, "book", 80)}-${params.assetType.replace("_", "-")}`;
  const safeFileBase = sanitizePathSegment(withoutExtension, fallbackName, 120);

  const objectKey = `books/year-${params.year}/semester-${params.semester}/${safeSubject}/${safeFileBase}.pdf`;

  if (!isValidR2ObjectKey(objectKey)) {
    throw new Error("Generated R2 object key failed safety validation.");
  }

  return objectKey;
}

/**
 * Verifies an R2 key strictly stays within the syllabus PDF prefix with no traversal.
 */
export function isValidR2ObjectKey(key: string): boolean {
  if (!key || key.includes("..") || key.includes("//") || key.includes("\\")) {
    return false;
  }
  return VALID_OBJECT_KEY.test(key);
}

/**
 * Constructs the public CDN URL from NEXT_PUBLIC_R2_PUBLIC_URL + objectKey.
 */
export function buildPublicR2Url(objectKey: string, publicBaseUrl?: string): string {
  const base = (publicBaseUrl ?? process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "")
    .trim()
    .replace(/\/+$/, "");

  if (!base) {
    throw new R2ConfigError(
      "Missing Cloudflare R2 environment variable(s): NEXT_PUBLIC_R2_PUBLIC_URL"
    );
  }

  const normalizedKey = objectKey
    .replace(/^\/+/, "")
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  return `${base}/${normalizedKey}`;
}

/**
 * Extracts and validates the R2 object key from a public CDN URL belonging
 * strictly to this app's configured NEXT_PUBLIC_R2_PUBLIC_URL origin.
 */
export function extractObjectKeyFromPublicUrl(
  publicUrl: string,
  configuredBaseUrl?: string
): string | null {
  const base = (configuredBaseUrl ?? process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "")
    .trim()
    .replace(/\/+$/, "");

  if (!base) return null;

  let baseParsed: URL;
  let targetParsed: URL;
  try {
    baseParsed = new URL(base);
    targetParsed = new URL(publicUrl.trim());
  } catch {
    return null;
  }

  if (targetParsed.origin !== baseParsed.origin) return null;

  const basePathPrefix = baseParsed.pathname.replace(/\/+$/, "");
  let relativePath = targetParsed.pathname;

  if (basePathPrefix.length > 0) {
    if (!relativePath.startsWith(`${basePathPrefix}/`)) return null;
    relativePath = relativePath.slice(basePathPrefix.length);
  }

  let decodedKey: string;
  try {
    decodedKey = decodeURIComponent(relativePath).replace(/^\/+/, "");
  } catch {
    return null;
  }

  return isValidR2ObjectKey(decodedKey) ? decodedKey : null;
}

/**
 * Creates a short-lived presigned PUT URL (default 10 minutes) so browsers upload
 * heavy PDFs directly to Cloudflare R2 without hitting serverless body size limits.
 *
 * Note: The browser PUT request must send `Content-Type: application/pdf`.
 */
export async function createPresignedUploadUrl(params: {
  objectKey: string;
  contentType?: string;
  expiresInSeconds?: number;
  config?: R2ServerConfig;
}): Promise<string> {
  const config = params.config ?? getR2Config();
  const client = createR2Client(config);

  const command = new PutObjectCommand({
    Bucket: config.bucketName,
    Key: params.objectKey,
    ContentType: params.contentType ?? ALLOWED_PDF_CONTENT_TYPE,
  });

  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? PRESIGN_EXPIRES_SECONDS,
  });
}

/**
 * Deletes an object from Cloudflare R2 after key validation.
 */
export async function deleteR2Object(
  objectKey: string,
  config: R2ServerConfig = getR2Config()
): Promise<void> {
  if (!isValidR2ObjectKey(objectKey)) {
    throw new Error("Refused to delete an invalid R2 object key.");
  }

  const client = createR2Client(config);
  const command = new DeleteObjectCommand({
    Bucket: config.bucketName,
    Key: objectKey,
  });

  await client.send(command);
}
