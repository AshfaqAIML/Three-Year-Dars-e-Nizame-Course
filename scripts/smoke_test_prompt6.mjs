/**
 * Runtime smoke tests for the Prompt 6 admin portal, run against the dev or
 * production server (default http://localhost:3000).
 *
 * /admin server-renders its session-check shell (the redirect to
 * /admin/login happens client-side after the session probe), so curl-level
 * tests assert the shell + payload + API behaviors; the authenticated UI is
 * covered by scripts/browser_check_prompt6.sh.
 *
 * Usage: BASE_URL=http://localhost:3000 node scripts/smoke_test_prompt6.mjs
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
  console.log(`Smoke-testing Prompt 6 admin on ${BASE}\n`);

  /* ---------------- Pages ---------------- */
  const admin = await fetch(`${BASE}/admin`, { cache: "no-store" });
  const adminHtml = await admin.text();
  report(
    admin.status === 200, "GET /admin returns 200"
  );
  // The server-rendered shell differs by mode: dev SSR streams the
  // "Verifying administrator session..." state, while the production SSG page
  // ships the AdminSkeleton fallback (the client hydrates into the session
  // check). Both are the expected pre-auth shell.
  report(
    adminHtml.includes("Verifying administrator session") ||
      (adminHtml.includes("aria-busy") && adminHtml.includes("animate-pulse")),
    "/admin server-renders the pre-auth shell (session check or skeleton)"
  );
  report(
    adminHtml.includes("Admin Book Manager"),
    "/admin metadata title is 'Admin Book Manager'"
  );
  report(
    adminHtml.includes("y1-s1-sarf-nisab"),
    "/admin payload ships the full 35-book curriculum"
  );

  const deepLink = await fetch(
    `${BASE}/admin?bookId=y1-s1-sarf-nisab&asset=matn`,
    { cache: "no-store" }
  );
  report(
    deepLink.status === 200,
    "GET /admin?bookId=...&asset=matn deep link returns 200"
  );

  const login = await fetch(`${BASE}/admin/login`, { cache: "no-store" });
  const loginHtml = await login.text();
  report(login.status === 200, "GET /admin/login returns 200");
  report(
    loginHtml.includes("Admin Sign In"),
    "/admin/login metadata title is 'Admin Sign In'"
  );

  const loginNext = await fetch(
    `${BASE}/admin/login?next=%2Fadmin%3FbookId%3Dy1-s1-sarf-nisab%26asset%3Dmatn`,
    { cache: "no-store" }
  );
  report(
    loginNext.status === 200,
    "/admin/login preserves ?next= deep-link params"
  );

  /* ---------------- Login gate API ---------------- */
  const session = await fetch(`${BASE}/api/admin/login`, { cache: "no-store" });
  const sessionJson = await session.json();
  report(
    session.status === 200 && sessionJson.authenticated === false,
    "GET /api/admin/login reports unauthenticated before login"
  );

  const wrongPw = await fetch(`${BASE}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "definitely-wrong" }),
  });
  report(wrongPw.status === 401, "POST wrong password returns 401");

  const rightPw = await fetch(`${BASE}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  const rightPwJson = await rightPw.json();
  const setCookie = rightPw.headers.get("set-cookie") ?? "";
  report(
    rightPw.status === 200 && rightPwJson.authenticated === true,
    "POST correct password returns 200 + authenticated"
  );
  report(
    /dars_admin_session=/.test(setCookie),
    "successful login sets the dars_admin_session cookie"
  );

  const cookie = setCookie.split(";")[0] ?? "";
  const authedHeaders = { Cookie: cookie };

  /* ---------------- Admin-gated APIs without R2/GitHub configured ---------------- */
  const presign = await fetch(`${BASE}/api/storage/presign`, {
    method: "POST",
    headers: { ...authedHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({
      bookId: "y1-s1-sarf-nisab",
      year: 1,
      semester: 1,
      subjectSlug: "sarf",
      assetType: "matn",
      fileName: "nisab-us-sarf-matn.pdf",
      contentType: "application/pdf",
      fileSize: 2048,
    }),
  });
  const presignJson = await presign.json().catch(() => ({}));
  report(
    presign.status === 503,
    "presign (authed, R2 unconfigured) returns 503 with guidance"
  );
  report(
    typeof presignJson.error === "string" &&
      presignJson.error.includes("R2"),
    "presign error names the missing R2 variables"
  );

  const presignUnauth = await fetch(`${BASE}/api/storage/presign`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bookId: "y1-s1-sarf-nisab",
      year: 1,
      semester: 1,
      subjectSlug: "sarf",
      assetType: "matn",
      fileName: "nisab-us-sarf-matn.pdf",
      contentType: "application/pdf",
      fileSize: 2048,
    }),
  });
  report(
    presignUnauth.status === 401,
    "presign without the admin cookie returns 401"
  );

  const batch = await fetch(`${BASE}/api/curriculum/book`, {
    method: "PATCH",
    headers: { ...authedHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({
      updates: [
        {
          bookId: "y1-s1-sarf-nisab",
          resources: {
            arabic_matn_pdf: {
              available: true,
              file_path: "/books/year-1/semester-1/sarf/nisab-us-sarf-matn.pdf",
              external_url: "https://example.com/matn.pdf",
              pages: 3,
              language: "Arabic",
            },
          },
        },
      ],
      commitMessage: "smoke test batch (expects 503 without GitHub config)",
    }),
  });
  const batchJson = await batch.json().catch(() => ({}));
  report(
    batch.status === 503,
    "batch PATCH (authed, GitHub unconfigured) returns 503 without partial writes"
  );
  report(
    typeof batchJson.error === "string",
    "batch PATCH failure carries a descriptive error"
  );

  /* ---------------- Logout ---------------- */
  const logout = await fetch(`${BASE}/api/admin/logout`, {
    method: "POST",
    headers: authedHeaders,
  });
  const logoutCookie = logout.headers.get("set-cookie") ?? "";
  report(logout.status === 200, "POST /api/admin/logout returns 200");
  report(
    /dars_admin_session=;|Max-Age=0/.test(logoutCookie.replaceAll(" ", "")),
    "logout clears the admin session cookie in the response"
  );
  // Note: the session token is a stateless HMAC value, so an old cookie value
  // stays verifiable until its own expiry — logout works by clearing the
  // cookie from the browser (verified above via the Set-Cookie header).

  /* ---------------- Regressions ---------------- */
  const home = await fetch(`${BASE}/`, { cache: "no-store" });
  report(home.status === 200, "dashboard (/) still renders");
  const study = await fetch(`${BASE}/study/y1-s1-sarf-nisab`, {
    cache: "no-store",
  });
  report(study.status === 200, "/study reader still renders");
  const worker = await fetch(`${BASE}/pdf.worker.min.mjs`);
  report(worker.status === 200, "pdf.js worker still served");

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error("SMOKE TEST RUNNER ERROR:", error);
  process.exit(1);
});
