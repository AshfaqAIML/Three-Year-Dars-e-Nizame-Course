import { NextResponse } from "next/server";

export const ADMIN_SESSION_COOKIE = "dars_admin_session";
export const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

export interface AdminSessionPayload {
  role: "admin";
  iat: number;
  exp: number;
  nonce: string;
}

export class AuthConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthConfigError";
  }
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function assertServerOnly(): void {
  if (typeof window !== "undefined") {
    throw new Error("lib/auth.ts must only be imported in server-side runtime code.");
  }
}

function getAuthSecrets(): { adminPassword: string; sessionSecret: string } {
  assertServerOnly();

  const adminPassword = process.env.ADMIN_PASSWORD ?? "";
  const sessionSecret = process.env.SESSION_SECRET ?? "";

  const missing: string[] = [];
  if (!adminPassword) missing.push("ADMIN_PASSWORD");
  if (!sessionSecret) missing.push("SESSION_SECRET");

  if (missing.length > 0) {
    throw new AuthConfigError(
      `Missing authentication environment variable(s): ${missing.join(", ")}`
    );
  }

  if (sessionSecret.length < 16) {
    throw new AuthConfigError(
      "SESSION_SECRET must be at least 16 characters long."
    );
  }

  return { adminPassword, sessionSecret };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes[i];
    if (byte !== undefined) {
      binary += String.fromCharCode(byte);
    }
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(input: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) return null;

  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const paddingLength = (4 - (base64.length % 4)) % 4;
  const padded = base64 + "=".repeat(paddingLength);

  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function importHmacKey(
  secret: string,
  usages: KeyUsage[]
): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    usages
  );
}

/**
 * Constant-time string comparison using SHA-256 digests so neither character
 * values nor password lengths leak via response timing.
 */
async function timingSafeEqualStrings(a: string, b: string): Promise<boolean> {
  const [digestA, digestB] = await Promise.all([
    crypto.subtle.digest("SHA-256", textEncoder.encode(a)),
    crypto.subtle.digest("SHA-256", textEncoder.encode(b)),
  ]);

  const bytesA = new Uint8Array(digestA);
  const bytesB = new Uint8Array(digestB);
  if (bytesA.length !== bytesB.length) return false;

  let diff = 0;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }
  return diff === 0;
}

function generateNonceHex(byteCount = 16): string {
  const buffer = new Uint8Array(byteCount);
  crypto.getRandomValues(buffer);
  let hex = "";
  for (let i = 0; i < buffer.length; i += 1) {
    const value = buffer[i] ?? 0;
    hex += value.toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Verifies the submitted password against ADMIN_PASSWORD in constant time.
 */
export async function verifyAdminPassword(candidate: string): Promise<boolean> {
  const { adminPassword } = getAuthSecrets();
  if (!candidate) return false;
  return timingSafeEqualStrings(candidate, adminPassword);
}

/**
 * Signs an admin session payload using HMAC-SHA256 via Web Crypto API.
 */
export async function createSessionToken(
  ttlSeconds: number = ADMIN_SESSION_TTL_SECONDS
): Promise<{ token: string; payload: AdminSessionPayload }> {
  const { sessionSecret } = getAuthSecrets();

  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload: AdminSessionPayload = {
    role: "admin",
    iat: nowSeconds,
    exp: nowSeconds + ttlSeconds,
    nonce: generateNonceHex(16),
  };

  const encodedPayload = bytesToBase64Url(
    textEncoder.encode(JSON.stringify(payload))
  );

  const key = await importHmacKey(sessionSecret, ["sign"]);
  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    textEncoder.encode(encodedPayload)
  );
  const encodedSignature = bytesToBase64Url(new Uint8Array(signatureBuffer));

  return {
    token: `${encodedPayload}.${encodedSignature}`,
    payload,
  };
}

/**
 * Verifies signature integrity and expiry of a signed session cookie token.
 * Returns null if invalid, tampered, expired, or misconfigured.
 */
export async function verifySessionToken(
  token: string | null | undefined
): Promise<AdminSessionPayload | null> {
  if (!token) return null;

  let sessionSecret: string;
  try {
    sessionSecret = getAuthSecrets().sessionSecret;
  } catch {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const encodedPayload = parts[0];
  const encodedSignature = parts[1];
  if (!encodedPayload || !encodedSignature) return null;

  const signatureBytes = base64UrlToBytes(encodedSignature);
  if (!signatureBytes) return null;

  try {
    const key = await importHmacKey(sessionSecret, ["verify"]);
    const isValidSignature = await crypto.subtle.verify(
      "HMAC",
      key,
      new Uint8Array(signatureBytes),
      textEncoder.encode(encodedPayload)
    );
    if (!isValidSignature) return null;

    const payloadBytes = base64UrlToBytes(encodedPayload);
    if (!payloadBytes) return null;

    const parsed: unknown = JSON.parse(textDecoder.decode(payloadBytes));
    if (typeof parsed !== "object" || parsed === null) return null;

    const record = parsed as Record<string, unknown>;
    if (
      record.role !== "admin" ||
      typeof record.iat !== "number" ||
      typeof record.exp !== "number" ||
      typeof record.nonce !== "string"
    ) {
      return null;
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (record.exp <= nowSeconds) return null;

    return {
      role: "admin",
      iat: record.iat,
      exp: record.exp,
      nonce: record.nonce,
    };
  } catch {
    return null;
  }
}

/**
 * Extracts the admin session token from the incoming HTTP Cookie header.
 */
export function getSessionCookieFromRequest(request: Request): string | null {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;

  const segments = cookieHeader.split(";");
  for (const segment of segments) {
    const trimmed = segment.trim();
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;

    const name = trimmed.slice(0, eqIndex).trim();
    if (name !== ADMIN_SESSION_COOKIE) continue;

    const rawValue = trimmed.slice(eqIndex + 1).trim();
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }

  return null;
}

/**
 * Checks whether the current request carries a valid signed admin session cookie.
 */
export async function getAdminSession(
  request: Request
): Promise<AdminSessionPayload | null> {
  const token = getSessionCookieFromRequest(request);
  return verifySessionToken(token);
}

/**
 * Lightweight same-origin guard for mutating endpoints.
 * Allows requests without an Origin header (e.g., curl / server calls) and
 * rejects cross-origin browser requests whose Origin host mismatches the request host.
 */
export function isSameOriginRequest(request: Request): boolean {
  const originHeader = request.headers.get("origin");
  if (!originHeader) return true;

  let originHost: string;
  try {
    originHost = new URL(originHeader).host.toLowerCase();
  } catch {
    return false;
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = request.headers.get("host")?.trim();
  const requestHost = (forwardedHost || hostHeader || new URL(request.url).host).toLowerCase();

  return originHost === requestHost;
}

/**
 * Builds cookie attributes compatible with Vercel HTTPS production and local
 * HTTP development (localhost:3000).
 */
export function getSessionCookieOptions(
  request: Request,
  maxAgeSeconds: number
): {
  httpOnly: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
  secure: boolean;
} {
  const url = new URL(request.url);
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const isHttps = url.protocol === "https:" || forwardedProto === "https";

  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds,
    secure: isHttps,
  };
}

/**
 * Route guard helper for protected API endpoints.
 * Returns `{ ok: true, session }` when authorized, or a ready 401/403 NextResponse.
 */
export async function requireAdminSession(
  request: Request
): Promise<
  | { ok: true; session: AdminSessionPayload }
  | { ok: false; response: NextResponse }
> {
  if (!isSameOriginRequest(request)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Cross-origin request rejected." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  const session = await getAdminSession(request);
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Administrator authentication required." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  return { ok: true, session };
}
