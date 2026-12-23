/**
 * Runtime smoke tests for the Prompt 2 API routes, run against a production
 * `next start` server.
 *
 * Usage (server must already be running with the same ADMIN_PASSWORD):
 *   ADMIN_PASSWORD=test-admin-password-2026 \
 *   BASE_URL=http://localhost:3111 \
 *   node scripts/smoke_test_prompt2.mjs
 */
const BASE = (process.env.BASE_URL ?? "http://localhost:3111").replace(/\/+$/, "");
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

async function api(pathname, options = {}) {
  const response = await fetch(`${BASE}${pathname}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...(options.headers ?? {}),
    },
    redirect: "manual",
  });
  let body = null;
  const text = await response.text();
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { response, body };
}

async function main() {
  /* --- regression: the Prompt 1 dashboard still serves --- */
  {
    const { response, body } = await api("/");
    const html = typeof body === "string" ? body : "";
    report(
      response.status === 200 && html.includes("Dars-e-Nizami"),
      "GET / still serves the curriculum dashboard",
      `status ${response.status}`
    );
  }

  /* --- session status --- */
  {
    const { response, body } = await api("/api/admin/login");
    report(
      response.status === 200 &&
        body &&
        body.authenticated === false &&
        body.expiresAt === null,
      "GET /api/admin/login without cookie reports unauthenticated",
      `status ${response.status}`
    );
  }

  /* --- login validation --- */
  {
    const { response, body } = await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({}),
    });
    report(
      response.status === 400 && body && body.error.includes("Password"),
      "POST /api/admin/login with empty body returns 400",
      `status ${response.status}`
    );
  }

  {
    const { response } = await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ password: "totally-wrong" }),
    });
    report(
      response.status === 401,
      "POST /api/admin/login with wrong password returns 401",
      `status ${response.status}`
    );
  }

  {
    const { response } = await api("/api/admin/login", {
      method: "POST",
      headers: { origin: "https://evil.example" },
      body: JSON.stringify({ password: ADMIN_PASSWORD }),
    });
    report(
      response.status === 403,
      "POST /api/admin/login with foreign Origin header returns 403",
      `status ${response.status}`
    );
  }

  /* --- successful login --- */
  let sessionCookie = "";
  {
    const { response, body } = await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ password: ADMIN_PASSWORD }),
    });
    const setCookie = response.headers.get("set-cookie") ?? "";
    sessionCookie = setCookie.split(";")[0] ?? "";
    report(
      response.status === 200 &&
        body &&
        body.authenticated === true &&
        typeof body.expiresAt === "string" &&
        sessionCookie.startsWith("dars_admin_session=") &&
        /HttpOnly/i.test(setCookie) &&
        /SameSite=Lax/i.test(setCookie),
      "POST /api/admin/login sets a signed HttpOnly SameSite=Lax cookie",
      `status ${response.status}`
    );
  }

  /* --- authenticated status probe --- */
  {
    const { response, body } = await api("/api/admin/login", {
      headers: { cookie: sessionCookie },
    });
    report(
      response.status === 200 &&
        body &&
        body.authenticated === true &&
        !Number.isNaN(Date.parse(body.expiresAt ?? "")),
      "GET /api/admin/login with session cookie reports authenticated + expiry",
      `status ${response.status}`
    );
  }

  {
    const tampered = `${sessionCookie.slice(0, -2)}AA`.replace(/AA$/, sessionCookie.endsWith("A") ? "B" : "A");
    const { response, body } = await api("/api/admin/login", {
      headers: { cookie: tampered },
    });
    report(
      response.status === 200 && body && body.authenticated === false,
      "GET /api/admin/login with tampered cookie is rejected",
      `status ${response.status}`
    );
  }

  /* --- presign is admin-gated --- */
  {
    const { response } = await api("/api/storage/presign", {
      method: "POST",
      body: JSON.stringify({
        bookId: "y1-s1-sarf-nisab",
        year: 1,
        semester: 1,
        subjectSlug: "sarf",
        assetType: "matn",
        fileName: "Nisab as-Sarf.pdf",
        contentType: "application/pdf",
        fileSize: 1024,
      }),
    });
    report(
      response.status === 401,
      "POST /api/storage/presign without session returns 401",
      `status ${response.status}`
    );
  }

  {
    const { response } = await api("/api/storage/presign", {
      method: "POST",
      headers: { cookie: "dars_admin_session=fake.token" },
      body: JSON.stringify({
        bookId: "y1-s1-sarf-nisab",
        year: 1,
        semester: 1,
        subjectSlug: "sarf",
        assetType: "matn",
        fileName: "Nisab as-Sarf.pdf",
        contentType: "application/pdf",
        fileSize: 1024,
      }),
    });
    report(
      response.status === 401,
      "POST /api/storage/presign with forged cookie returns 401",
      `status ${response.status}`
    );
  }

  /* --- presign success + response shape --- */
  {
    const { response, body } = await api("/api/storage/presign", {
      method: "POST",
      headers: { cookie: sessionCookie },
      body: JSON.stringify({
        bookId: "y1-s1-sarf-nisab",
        year: 1,
        semester: 1,
        subjectSlug: "sarf",
        assetType: "matn",
        fileName: "Nisab as-Sarf.pdf",
        contentType: "application/pdf",
        fileSize: 1024,
      }),
    });
    const uploadUrl = body && typeof body === "object" ? body.uploadUrl : "";
    const ok =
      response.status === 200 &&
      body &&
      body.objectKey === "books/year-1/semester-1/sarf/nisab-as-sarf.pdf" &&
      body.publicUrl ===
        "https://books.example.test/books/year-1/semester-1/sarf/nisab-as-sarf.pdf" &&
      body.expiresIn === 600 &&
      body.maxUploadBytes === 250 * 1024 * 1024 &&
      uploadUrl.startsWith(
        "https://testaccount123.r2.cloudflarestorage.com/dars-e-nizami-books/books/"
      ) &&
      uploadUrl.includes("X-Amz-Signature=");
    report(ok, "POST /api/storage/presign returns a valid presigned R2 PUT payload", `status ${response.status}`);
  }

  /* --- presign payload validation --- */
  {
    const { response, body } = await api("/api/storage/presign", {
      method: "POST",
      headers: { cookie: sessionCookie },
      body: JSON.stringify({
        bookId: "y1-s1-sarf-nisab",
        year: 1,
        semester: 1,
        subjectSlug: "sarf",
        assetType: "matn",
        fileName: "notes.txt",
        contentType: "application/pdf",
        fileSize: 1024,
      }),
    });
    report(
      response.status === 400 && body && body.error.includes(".pdf"),
      "presign rejects non-PDF filenames with 400",
      `status ${response.status}`
    );
  }

  {
    const { response, body } = await api("/api/storage/presign", {
      method: "POST",
      headers: { cookie: sessionCookie },
      body: JSON.stringify({
        bookId: "y1-s1-sarf-nisab",
        year: 1,
        semester: 1,
        subjectSlug: "sarf",
        assetType: "matn",
        fileName: "book.pdf",
        contentType: "text/plain",
        fileSize: 1024,
      }),
    });
    report(
      response.status === 400 && body && body.error.includes("application/pdf"),
      "presign rejects non-PDF content types with 400",
      `status ${response.status}`
    );
  }

  {
    const { response, body } = await api("/api/storage/presign", {
      method: "POST",
      headers: { cookie: sessionCookie },
      body: JSON.stringify({
        bookId: "y1-s1-sarf-nisab",
        year: 1,
        semester: 1,
        subjectSlug: "sarf",
        assetType: "matn",
        fileName: "book.pdf",
        contentType: "application/pdf",
        fileSize: 300 * 1024 * 1024,
      }),
    });
    report(
      response.status === 413 && body && body.error.includes("250 MB"),
      "presign rejects files above the 250 MB cap with 413",
      `status ${response.status}`
    );
  }

  {
    const { response } = await api("/api/storage/presign", {
      method: "POST",
      headers: { cookie: sessionCookie },
      body: JSON.stringify({
        bookId: "y1-s1-sarf-nisab",
        year: 1,
        semester: 1,
        subjectSlug: "sarf",
        assetType: "video",
        fileName: "book.pdf",
        contentType: "application/pdf",
        fileSize: 1024,
      }),
    });
    report(
      response.status === 400,
      "presign rejects unknown assetType with 400",
      `status ${response.status}`
    );
  }

  /* --- delete is admin-gated and validates keys --- */
  {
    const { response } = await api("/api/storage/delete", {
      method: "DELETE",
      body: JSON.stringify({ objectKey: "books/year-1/semester-1/sarf/a.pdf" }),
    });
    report(
      response.status === 401,
      "DELETE /api/storage/delete without session returns 401",
      `status ${response.status}`
    );
  }

  {
    const { response, body } = await api("/api/storage/delete", {
      method: "DELETE",
      headers: { cookie: sessionCookie },
      body: JSON.stringify({ objectKey: "books/../etc/passwd.pdf" }),
    });
    report(
      response.status === 400 && !("deleted" in (body ?? {})),
      "DELETE /api/storage/delete rejects traversal keys with 400",
      `status ${response.status}`
    );
  }

  {
    const { response } = await api("/api/storage/delete", {
      method: "DELETE",
      headers: { cookie: sessionCookie },
      body: JSON.stringify({
        publicUrl: "https://foreign.example/books/year-1/semester-1/sarf/a.pdf",
      }),
    });
    report(
      response.status === 400,
      "DELETE /api/storage/delete rejects foreign public URLs with 400",
      `status ${response.status}`
    );
  }

  /* --- logout clears the cookie --- */
  {
    const { response, body } = await api("/api/admin/logout", {
      method: "POST",
      headers: { cookie: sessionCookie },
    });
    const setCookie = response.headers.get("set-cookie") ?? "";
    report(
      response.status === 200 &&
        body &&
        body.authenticated === false &&
        /dars_admin_session=;.*Max-Age=0/i.test(setCookie),
      "POST /api/admin/logout clears the session cookie (Max-Age=0)",
      `status ${response.status}`
    );
  }

  console.log(
    `\n${passed} passed, ${failed} failed` +
      (failed === 0 ? " — all runtime smoke tests green" : "")
  );
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("SMOKE TEST RUNNER ERROR:", error);
  process.exit(1);
});
