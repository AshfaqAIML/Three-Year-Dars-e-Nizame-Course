/**
 * Runtime smoke tests for the Prompt 3 API routes, run against a production
 * `next start` server.
 *
 * Mode A (default) — server WITHOUT GITHUB_* environment variables:
 *   ADMIN_PASSWORD=... BASE_URL=http://localhost:3112 node scripts/smoke_test_prompt3.mjs
 * Mode B — server with intentionally INVALID GITHUB_* credentials (the engine
 * must degrade gracefully, never crash, never leak internals):
 *   GITHUB_FAKE=1 ADMIN_PASSWORD=... BASE_URL=http://localhost:3111 node scripts/smoke_test_prompt3.mjs
 */
const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "test-admin-password-2026";
const GITHUB_FAKE = process.env.GITHUB_FAKE === "1";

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

async function api(pathname, options = {}) {
  const response = await fetch(`${BASE}${pathname}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...(options.headers ?? {}),
    },
    redirect: "manual",
  });
  const text = await response.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  return { response, body, text };
}

async function main() {
  console.log(`Smoke-testing ${BASE}${GITHUB_FAKE ? " (fake GitHub credentials)" : " (no GitHub env)"}\n`);

  /* Login once and reuse the session cookie. */
  const login = await api("/api/admin/login", {
    method: "POST",
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  const sessionCookie = login.response.headers
    .get("set-cookie")
    ?.split(";")[0];
  report(
    login.response.status === 200 && Boolean(sessionCookie),
    "admin login mints a session cookie for protected checks"
  );

  /* ---------------- GET /api/curriculum ---------------- */
  const curriculum = await api("/api/curriculum");
  const curriculumBody = curriculum.body ?? {};
  const totalBooks = (curriculumBody.curriculum?.years ?? []).reduce(
    (sum, year) =>
      sum +
      (year.semesters ?? []).reduce(
        (inner, semester) => inner + (semester.books?.length ?? 0),
        0
      ),
    0
  );
  report(
    curriculum.response.status === 200 &&
      curriculumBody.curriculum?.$schema_version === "1.0.0" &&
      totalBooks === 35,
    `GET /api/curriculum serves the full 35-book syllabus (${totalBooks} books)`
  );
  report(
    GITHUB_FAKE
      ? curriculumBody.source === "local_fallback" && Boolean(curriculumBody.warning)
      : curriculumBody.source === "local",
    `GET /api/curriculum reports source "${curriculumBody.source}" with graceful fallback`
  );

  const fresh = await api("/api/curriculum?fresh=1");
  report(
    fresh.response.status === 200 &&
      /no-store/i.test(fresh.response.headers.get("cache-control") ?? ""),
    "GET /api/curriculum?fresh=1 bypasses the cache (no-store)"
  );

  const cached = await api("/api/curriculum");
  if (!GITHUB_FAKE) {
    // The short-lived cache header only applies when the GitHub path succeeds;
    // with fake credentials the route correctly falls back to no-store.
    report(
      cached.response.status === 200 &&
        /max-age/i.test(cached.response.headers.get("cache-control") ?? ""),
      "GET /api/curriculum sets a private short-lived cache otherwise"
    );
  } else {
    report(
      cached.response.status === 200 &&
        /no-store/i.test(cached.response.headers.get("cache-control") ?? ""),
      "GET /api/curriculum fallback response is never cached"
    );
  }

  /* ---------------- GET /api/progress ---------------- */
  const progress = await api("/api/progress");
  const progressBody = progress.body ?? {};
  if (!GITHUB_FAKE) {
    report(
      progress.response.status === 200 &&
        progressBody.configured === false &&
        progressBody.exists === false &&
        typeof progressBody.books === "object",
      "GET /api/progress reports unconfigured local mode"
    );
  } else {
    report(
      progress.response.status >= 400 && typeof progressBody.error === "string",
      "GET /api/progress surfaces GitHub auth failure as a JSON error (no crash)"
    );
  }

  /* ---------------- PATCH /api/progress ---------------- */
  const unauthed = await api("/api/progress", {
    method: "PATCH",
    body: JSON.stringify({
      bookId: "y1-s1-sarf-nisab",
      progress: { status: "in_progress", current_page: 5 },
    }),
  });
  report(unauthed.response.status === 401, "PATCH /api/progress requires an admin session");

  const badPayload = await api("/api/progress", {
    method: "PATCH",
    headers: { cookie: sessionCookie },
    body: JSON.stringify({
      bookId: "y1-s1-sarf-nisab",
      progress: { status: "not-a-status" },
    }),
  });
  report(
    badPayload.response.status === 400 &&
      typeof badPayload.body?.error === "string",
    "PATCH /api/progress rejects invalid status values with 400"
  );

  if (!GITHUB_FAKE) {
    const noConfig = await api("/api/progress", {
      method: "PATCH",
      headers: { cookie: sessionCookie },
      body: JSON.stringify({
        bookId: "y1-s1-sarf-nisab",
        progress: { status: "in_progress", current_page: 5 },
      }),
    });
    report(
      noConfig.response.status === 503 &&
        /GITHUB_(OWNER|REPO|TOKEN)/.test(noConfig.body?.error ?? ""),
      "PATCH /api/progress without GitHub env returns 503 naming the missing variables"
    );
  }

  /* ---------------- PATCH /api/curriculum/book ---------------- */
  const bookUnauthed = await api("/api/curriculum/book", {
    method: "PATCH",
    body: JSON.stringify({
      bookId: "y1-s1-sarf-nisab",
      resources: { arabic_matn_pdf: { available: true } },
    }),
  });
  report(bookUnauthed.response.status === 401, "PATCH /api/curriculum/book requires an admin session");

  const bookBadId = await api("/api/curriculum/book", {
    method: "PATCH",
    headers: { cookie: sessionCookie },
    body: JSON.stringify({
      bookId: "../etc/passwd",
      resources: { arabic_matn_pdf: { available: true } },
    }),
  });
  report(bookBadId.response.status === 400, "PATCH /api/curriculum/book rejects unsafe bookId values");

  const bookBadUrl = await api("/api/curriculum/book", {
    method: "PATCH",
    headers: { cookie: sessionCookie },
    body: JSON.stringify({
      bookId: "y1-s1-sarf-nisab",
      resources: {
        urdu_sharh_pdf: { external_url: "javascript:alert(1)" },
      },
    }),
  });
  report(
    bookBadUrl.response.status === 400 &&
      /external_url/.test(bookBadUrl.body?.error ?? ""),
    "PATCH /api/curriculum/book rejects non-http external URLs (XSS guard)"
  );

  const bookNoResources = await api("/api/curriculum/book", {
    method: "PATCH",
    headers: { cookie: sessionCookie },
    body: JSON.stringify({ bookId: "y1-s1-sarf-nisab" }),
  });
  report(bookNoResources.response.status === 400, "PATCH /api/curriculum/book requires a resources object");

  const bookBadLecture = await api("/api/curriculum/book", {
    method: "PATCH",
    headers: { cookie: sessionCookie },
    body: JSON.stringify({
      bookId: "y1-s1-sarf-nisab",
      resources: {
        lectures: [{ title: "Dars 1", url: "not-a-url" }],
      },
    }),
  });
  report(
    bookBadLecture.response.status === 400 &&
      /lectures\[0\]\.url/.test(bookBadLecture.body?.error ?? ""),
    "PATCH /api/curriculum/book validates lecture URLs"
  );

  if (!GITHUB_FAKE) {
    const noConfigBook = await api("/api/curriculum/book", {
      method: "PATCH",
      headers: { cookie: sessionCookie },
      body: JSON.stringify({
        bookId: "y1-s1-sarf-nisab",
        resources: {
          arabic_matn_pdf: {
            available: true,
            file_path: "books/year-1/semester-1/sarf/test.pdf",
            pages: 120,
          },
        },
      }),
    });
    report(
      noConfigBook.response.status === 503 &&
        /GITHUB_(OWNER|REPO|TOKEN)/.test(noConfigBook.body?.error ?? ""),
      "PATCH /api/curriculum/book without GitHub env returns 503 naming the missing variables"
    );
  } else {
    const authFailure = await api("/api/curriculum/book", {
      method: "PATCH",
      headers: { cookie: sessionCookie },
      body: JSON.stringify({
        bookId: "y1-s1-sarf-nisab",
        resources: {
          arabic_matn_pdf: {
            available: true,
            file_path: "books/year-1/semester-1/sarf/test.pdf",
            pages: 120,
          },
        },
      }),
    });
    report(
      authFailure.response.status >= 400 &&
        typeof authFailure.body?.error === "string" &&
        !authFailure.body.error.includes("test-token"),
      "PATCH /api/curriculum/book surfaces GitHub failure with an actionable hint (no token leak)"
    );
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error("SMOKE TEST RUNNER ERROR:", error);
  process.exit(1);
});
