/**
 * Static + config-level tests for the Prompt 7 production hardening:
 * Node.js runtime exports on every API route, the vercel.json zero-rebuild-loop
 * policy, the .env.example variable inventory, and the actual security-header
 * suite produced by next.config.mjs (loaded for real, not grepped).
 *
 * Usage: npm run test:prompt7   (from the project root)
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const ROOT = path.join(__dirname, "..");

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok   ${name}`);
}

(async () => {
  /* -------- 1. Every API route exports nodejs runtime + force-dynamic -------- */
  const routeFiles = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === "route.ts") routeFiles.push(full);
    }
  })(path.join(ROOT, "app", "api"));

  const routeBasenames = routeFiles.map((f) =>
    path.relative(path.join(ROOT, "app"), f)
  );
  check(
    `all ${routeBasenames.length} API routes export runtime="nodejs" and dynamic="force-dynamic"`,
    () => {
      assert.ok(routeBasenames.length >= 8, "expected at least 8 routes incl. health");
      for (let i = 0; i < routeFiles.length; i += 1) {
        const source = fs.readFileSync(routeFiles[i], "utf8");
        assert.ok(
          source.includes('export const runtime = "nodejs"'),
          `${routeBasenames[i]} missing runtime="nodejs"`
        );
        assert.ok(
          source.includes('export const dynamic = "force-dynamic"'),
          `${routeBasenames[i]} missing dynamic="force-dynamic"`
        );
      }
    }
  );
  check("health route exists at app/api/health/route.ts", () => {
    assert.ok(
      routeBasenames.some((name) => name === path.join("api", "health", "route.ts"))
    );
  });

  /* -------- 2. vercel.json zero-rebuild-loop policy -------- */
  const vercel = JSON.parse(
    fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8")
  );
  check("vercel.json disables deployments for the study-data branch", () => {
    assert.equal(vercel.framework, "nextjs");
    assert.deepEqual(vercel.git, {
      deploymentEnabled: { "study-data": false },
    });
  });

  /* -------- 3. .env.example documents 12+ variables -------- */
  const envExample = fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");
  const envVars = [...envExample.matchAll(/^([A-Z][A-Z0-9_]+)=/gm)].map(
    (m) => m[1]
  );
  check(`.env.example lists all ${envVars.length} required variables`, () => {
    assert.ok(envVars.length >= 12, `only ${envVars.length} variables listed`);
    for (const required of [
      "ADMIN_PASSWORD",
      "SESSION_SECRET",
      "R2_ACCOUNT_ID",
      "R2_ACCESS_KEY_ID",
      "R2_SECRET_ACCESS_KEY",
      "R2_BUCKET_NAME",
      "NEXT_PUBLIC_R2_PUBLIC_URL",
      "GITHUB_OWNER",
      "GITHUB_REPO",
      "GITHUB_BRANCH",
      "GITHUB_DATA_BRANCH",
      "GITHUB_TOKEN",
    ]) {
      assert.ok(envVars.includes(required), `missing ${required}`);
    }
  });

  /* -------- 4. next.config.mjs header suite (loaded, not grepped) -------- */
  const configUrl = pathToFileURL(path.join(ROOT, "next.config.mjs")).href;
  const { default: nextConfig } = await import(configUrl);

  check("next.config disables the X-Powered-By header", () => {
    assert.equal(nextConfig.poweredByHeader, false);
  });

  const headerGroups = await nextConfig.headers();
  const globalGroup = headerGroups.find(
    (group) => group.source === "/:path*"
  );
  const staticGroup = headerGroups.find(
    (group) => group.source === "/_next/static/:path*"
  );
  const workerGroup = headerGroups.find(
    (group) => group.source === "/pdf.worker.min.mjs"
  );

  check("security headers are applied to every route", () => {
    assert.ok(globalGroup, "missing global header group");
    const headerMap = Object.fromEntries(
      globalGroup.headers.map((h) => [h.key.toLowerCase(), h.value])
    );
    assert.equal(headerMap["x-frame-options"], "DENY");
    assert.equal(headerMap["x-content-type-options"], "nosniff");
    assert.equal(headerMap["referrer-policy"], "strict-origin-when-cross-origin");
    assert.match(headerMap["permissions-policy"], /^camera=\(\), microphone=\(\)/);
    assert.match(
      headerMap["strict-transport-security"],
      /max-age=63072000; includeSubDomains; preload/
    );
  });

  check("dynamic CSP admits R2 delivery + uploads, Google Fonts, and youtube-nocookie", () => {
    const headerMap = Object.fromEntries(
      globalGroup.headers.map((h) => [h.key.toLowerCase(), h.value])
    );
    const csp = headerMap["content-security-policy"];
    assert.ok(csp, "missing CSP");
    assert.match(csp, /https:\/\/\*\.r2\.cloudflarestorage\.com/);
    assert.match(csp, /https:\/\/\*\.r2\.dev/);
    assert.match(csp, /https:\/\/fonts\.googleapis\.com/);
    assert.match(csp, /https:\/\/fonts\.gstatic\.com/);
    assert.match(csp, /https:\/\/www\.youtube-nocookie\.com/);
    assert.match(csp, /worker-src 'self' blob:/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.match(csp, /object-src 'none'/);
    assert.match(csp, /upgrade-insecure-requests/);
  });

  check("CSP picks up NEXT_PUBLIC_R2_PUBLIC_URL from the environment", async () => {
    // Re-import with the variable set to a realistic custom domain.
    const previous = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://books.madrasa-example.org/";
    delete require.cache[configUrl];
    const { default: fresh } = await import(
      `${configUrl}?r2=${encodeURIComponent(previous ?? "unset")}`
    );
    const groups = await fresh.headers();
    const csp = groups
      .find((g) => g.source === "/:path*")
      .headers.find((h) => h.key === "Content-Security-Policy").value;
    assert.match(csp, /https:\/\/books\.madrasa-example\.org/);
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL = previous;
  });

  check("static assets and the pdf.js worker get cache-control rules", () => {
    assert.ok(staticGroup, "missing /_next/static header group");
    assert.equal(
      staticGroup.headers[0].value,
      "public, max-age=31536000, immutable"
    );
    assert.ok(workerGroup, "missing pdf.worker.min.mjs header group");
    assert.equal(workerGroup.headers[0].value, "public, max-age=86400");
  });

  console.log(`\n${passed} / ${passed} checks passed (Prompt 7 hardening)`);
})().catch((error) => {
  console.error("PROMPT 7 TEST RUNNER ERROR:", error);
  process.exit(1);
});
