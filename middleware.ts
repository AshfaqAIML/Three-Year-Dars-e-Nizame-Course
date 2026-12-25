import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Safe migration for the Prompt 9 route restructure: the curriculum
 * dashboard previously lived at "/" and was deep-linkable as
 * "/?year=N&semester=N" (sidebar year navigation). Those addresses now
 * belong to the public homepage, so dashboard deep links are permanently
 * redirected to /dashboard with their parameters preserved.
 */
export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  if (pathname === "/" && searchParams.has("year")) {
    const dashboard = new URL("/dashboard", request.url);
    /* A new URL built from a bare path drops the base query — carry it over. */
    dashboard.search = searchParams.toString();
    return NextResponse.redirect(dashboard, 308);
  }

  return NextResponse.next();
}

/* Only the root path can carry legacy dashboard parameters. */
export const config = {
  matcher: ["/"],
};
