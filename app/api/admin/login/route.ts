import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_TTL_SECONDS,
  AuthConfigError,
  createSessionToken,
  getAdminSession,
  getSessionCookieOptions,
  isSameOriginRequest,
  verifyAdminPassword,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

/**
 * GET /api/admin/login
 * Allows client views (e.g., Reader upload shortcut, Admin gate) to check session status.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const session = await getAdminSession(request);
  if (!session) {
    return NextResponse.json(
      { authenticated: false, expiresAt: null },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      expiresAt: new Date(session.exp * 1000).toISOString(),
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

/**
 * POST /api/admin/login
 * Verifies ADMIN_PASSWORD and sets an HTTP-only HMAC-SHA256 signed session cookie.
 */
export async function POST(request: Request): Promise<NextResponse> {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "Cross-origin login request rejected." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const record =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>)
      : null;
  const password = typeof record?.password === "string" ? record.password : "";

  if (password.length === 0) {
    return NextResponse.json(
      { error: "Password is required." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const valid = await verifyAdminPassword(password);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid administrator password." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const { token, payload } = await createSessionToken(ADMIN_SESSION_TTL_SECONDS);
    const response = NextResponse.json(
      {
        authenticated: true,
        expiresAt: new Date(payload.exp * 1000).toISOString(),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );

    response.cookies.set(
      ADMIN_SESSION_COOKIE,
      token,
      getSessionCookieOptions(request, ADMIN_SESSION_TTL_SECONDS)
    );

    return response;
  } catch (error) {
    if (error instanceof AuthConfigError) {
      return NextResponse.json(
        { error: error.message },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: "Authentication service error." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
