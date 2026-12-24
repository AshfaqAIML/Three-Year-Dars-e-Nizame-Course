import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { isGitHubConfigured } from "@/lib/github";
import { getR2Config } from "@/lib/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

/**
 * GET /api/health — production health probe.
 *
 * Public shape (no session required):
 *   { "status": "ok", "runtime": "nodejs", "timestamp": "<ISO 8601 UTC>" }
 *
 * With a valid admin session cookie the response is extended with the
 * configuration booleans used by the deployment QA checklist:
 *   { ..., "auth": true, "github": <PAT + repo configured>,
 *     "r2": <R2 credentials + bucket configured>,
 *     "dataBranch": "<configured progress-sync branch>" }
 */
export async function GET(request: Request): Promise<NextResponse> {
  const publicPayload = {
    status: "ok",
    runtime: "nodejs",
    timestamp: new Date().toISOString(),
  };

  const session = await getAdminSession(request);
  if (!session) {
    return NextResponse.json(publicPayload, { headers: NO_STORE_HEADERS });
  }

  let r2Configured = false;
  try {
    getR2Config();
    r2Configured = true;
  } catch {
    r2Configured = false;
  }

  return NextResponse.json(
    {
      ...publicPayload,
      auth: true,
      github: isGitHubConfigured(),
      r2: r2Configured,
      dataBranch: process.env.GITHUB_DATA_BRANCH?.trim() || "study-data",
    },
    { headers: NO_STORE_HEADERS }
  );
}
