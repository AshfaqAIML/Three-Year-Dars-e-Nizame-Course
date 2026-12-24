/**
 * Runtime smoke tests for the Prompt 7 production hardening, run against the
 * dev or production server (default http://localhost:3000): the public and
 * admin-gated /api/health probe, the security-header suite on every route,
 * CSP origin coverage, and static-asset caching.
 *
 * Usage: BASE_URL=http://localhost:3000 node scripts/smoke_test_prompt7.mjs
 * For a fully-configured production build add: EXPECT_GITHUB=1 EXPECT_R2=1
 */
const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "test-admin-password-2026";

let passed = 0;
let failed = 0;

function report(ok, name, detail) {
  if (ok) {
    passed += 1;
    console.log(`ok   ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  console.log(`Smoke-testing Prompt 7 hardening on ${BASE}\n`);

  /* ---------------- Public health probe ---------------- */
  const health = await fetch(`${BASE}/api/health`, { cache: "no-store" });
  const healthJson = await health.json();
  report(health.status === 200, "GET /api/health returns 200 publicly");
  report(
    healthJson.status === "ok" &&
      healthJson.runtime === "nodejs" &&
      typeof healthJson.timestamp === "string" &&
      !Number.isNaN(Date.parse(healthJson.timestamp)),
    "public health payload is { status: ok, runtime: nodejs, timestamp }"
  );
  report(
    !("auth" in healthJson) && !("r2" in healthJson) && !("github" in healthJson),
    "public health payload hides the admin-gated configuration booleans"
  );
  report(
    (health.headers.get("cache-control") ?? "").includes("no-store"),
    "health response is not cached"
  );

  /* ---------------- Admin-gated health probe ---------------- */
  const login = await fetch(`${BASE}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  const authedHealth = await fetch(`${BASE}/api/health`, {
    headers: { Cookie: cookie },
    cache: "no-store",
  });
  const authedJson = await authedHealth.json();
  report(
    authedJson.auth === true,
    "health with admin session reports auth: true"
  );
  // When smoke-testing a fully-configured production deployment, run with
  // EXPECT_GITHUB=1 EXPECT_R2=1 so these booleans are asserted as true.
  const expectGithub = process.env.EXPECT_GITHUB === "1";
  const expectR2 = process.env.EXPECT_R2 === "1";
  report(
    authedJson.github === expectGithub,
    expectGithub
      ? "health reports github: true when GITHUB_TOKEN is configured"
      : "health reports github: false when GITHUB_TOKEN is unconfigured"
  );
  report(
    authedJson.r2 === expectR2,
    expectR2
      ? "health reports r2: true when R2 credentials are configured"
      : "health reports r2: false when R2 credentials are unconfigured"
  );
  report(
    authedJson.dataBranch === "study-data",
    "health reports the default dataBranch (study-data)"
  );

  /* ---------------- Security headers on every route ---------------- */
  const headerTargets = ["/", "/library", "/study/y1-s1-sarf-nisab", "/admin"];
  for (const target of headerTargets) {
    const res = await fetch(`${BASE}${target}`, { cache: "no-store" });
    const h = res.headers;
    report(
      res.status === 200,
      `${target} returns 200 under the strict header suite`
    );
    report(
      h.get("x-frame-options") === "DENY",
      `${target}: X-Frame-Options DENY`
    );
    report(
      h.get("x-content-type-options") === "nosniff",
      `${target}: X-Content-Type-Options nosniff`
    );
    report(
      h.get("referrer-policy") === "strict-origin-when-cross-origin",
      `${target}: Referrer-Policy strict-origin-when-cross-origin`
    );
    report(
      (h.get("permissions-policy") ?? "").startsWith("camera=(), microphone=()"),
      `${target}: Permissions-Policy present`
    );
    report(
      (h.get("strict-transport-security") ?? "").includes("max-age=63072000"),
      `${target}: HSTS max-age 2 years`
    );
    report(
      h.get("x-powered-by") === null,
      `${target}: no X-Powered-By header`
    );
  }

  /* ---------------- CSP coverage ---------------- */
  const home = await fetch(`${BASE}/`, { cache: "no-store" });
  const csp = home.headers.get("content-security-policy") ?? "";
  report(csp.length > 0, "Content-Security-Policy present on /");
  for (const [label, pattern] of [
    ["R2 presigned-PUT host (*.r2.cloudflarestorage.com)", /https:\/\/\*\.r2\.cloudflarestorage\.com/],
    ["R2 public dev domain (*.r2.dev)", /https:\/\/\*\.r2\.dev/],
    ["Google Fonts stylesheet host", /fonts\.googleapis\.com/],
    ["Google Fonts static host", /fonts\.gstatic\.com/],
    ["youtube-nocookie embeds", /https:\/\/www\.youtube-nocookie\.com/],
    ["same-origin pdf.js worker", /worker-src 'self' blob:/],
  ]) {
    report(
      pattern.test(csp),
      `CSP admits ${label}`,
      csp.slice(0, 120)
    );
  }

  /* ---------------- Static asset caching ---------------- */
  const workerRes = await fetch(`${BASE}/pdf.worker.min.mjs`);
  report(
    (workerRes.headers.get("cache-control") ?? "").includes("max-age=86400"),
    "/pdf.worker.min.mjs is cached for one day"
  );

  const homeHtml = await home.text();
  const hashedAsset = homeHtml.match(/src="\/_next\/static\/[^"]+\.js"/)?.[0];
  if (hashedAsset) {
    const assetUrl = hashedAsset.slice(5, -1);
    const assetRes = await fetch(`${BASE}${assetUrl}`);
    report(
      (assetRes.headers.get("cache-control") ?? "").includes("immutable"),
      "hashed /_next/static JS is immutable-cached"
    );
  } else {
    report(false, "hashed /_next/static JS is immutable-cached", "no hashed asset found in HTML");
  }

  /* ---------------- Regressions ---------------- */
  const curriculum = await fetch(`${BASE}/api/curriculum`, { cache: "no-store" });
  report(curriculum.status === 200, "/api/curriculum still returns 200");
  const progress = await fetch(`${BASE}/api/progress`, { cache: "no-store" });
  report(progress.status === 200, "/api/progress still returns 200");

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error("SMOKE TEST RUNNER ERROR:", error);
  process.exit(1);
});
