/**
 * Standalone logic tests for lib/auth.ts + lib/r2.ts (Prompt 2).
 *
 * Compiles the two server libraries to CommonJS under /tmp/p2test and runs
 * assertions against them — no Next.js runtime needed.
 *
 * Usage: node scripts/test_prompt2_auth_r2.cjs   (from the project root)
 */
const { execSync } = require("node:child_process");
const assert = require("node:assert/strict");
const path = require("node:path");

const OUT_DIR = path.join(__dirname, "..", ".test-build");
const PROJECT_ROOT = path.join(__dirname, "..");

execSync(
  `npx tsc lib/auth.ts lib/r2.ts --outDir .test-build --module commonjs ` +
    `--target es2022 --lib es2022,dom --moduleResolution node --esModuleInterop ` +
    `--skipLibCheck --strict`,
  { stdio: "inherit", cwd: PROJECT_ROOT }
);

// Server-side test configuration (fake, non-secret values).
process.env.ADMIN_PASSWORD = "test-admin-password-2026";
process.env.SESSION_SECRET =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
process.env.R2_ACCOUNT_ID = "testaccount123";
process.env.R2_ACCESS_KEY_ID = "AKIATESTKEY00000000";
process.env.R2_SECRET_ACCESS_KEY = "test-secret-access-key-value-000000000000";
process.env.R2_BUCKET_NAME = "dars-e-nizami-books";
process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://books.example.test/";
process.env.R2_MAX_UPLOAD_MB = "250";

const auth = require(path.join(OUT_DIR, "auth.js"));
const r2 = require(path.join(OUT_DIR, "r2.js"));

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok   ${name}`);
}

async function checkAsync(name, fn) {
  await fn();
  passed += 1;
  console.log(`ok   ${name}`);
}

function flipLastBase64UrlChar(input) {
  const last = input.slice(-1);
  return input.slice(0, -1) + (last === "A" ? "B" : "A");
}

async function main() {
  /* ---------------- lib/auth.ts ---------------- */

  await checkAsync("createSessionToken / verifySessionToken roundtrip", async () => {
    const { token, payload } = await auth.createSessionToken();
    const verified = await auth.verifySessionToken(token);
    assert.ok(verified, "expected a verified session");
    assert.equal(verified.role, "admin");
    assert.equal(verified.exp, payload.exp);
    assert.equal(verified.iat, payload.iat);
    assert.equal(verified.nonce, payload.nonce);
    assert.match(verified.nonce, /^[0-9a-f]{32}$/);
    assert.ok(verified.exp > verified.iat);
  });

  await checkAsync("tampered signature is rejected", async () => {
    const { token } = await auth.createSessionToken();
    const [payloadPart, signaturePart] = token.split(".");
    const tampered = `${payloadPart}.${flipLastBase64UrlChar(signaturePart)}`;
    assert.equal(await auth.verifySessionToken(tampered), null);
  });

  await checkAsync("tampered payload is rejected", async () => {
    const { token } = await auth.createSessionToken();
    const [payloadPart, signaturePart] = token.split(".");
    const tampered = `${flipLastBase64UrlChar(payloadPart)}.${signaturePart}`;
    assert.equal(await auth.verifySessionToken(tampered), null);
  });

  await checkAsync("expired session token is rejected", async () => {
    const { token } = await auth.createSessionToken(-60);
    assert.equal(await auth.verifySessionToken(token), null);
  });

  await checkAsync("malformed tokens are rejected", async () => {
    assert.equal(await auth.verifySessionToken("garbage"), null);
    assert.equal(await auth.verifySessionToken("a.b.c"), null);
    assert.equal(await auth.verifySessionToken(null), null);
    assert.equal(await auth.verifySessionToken(""), null);
  });

  await checkAsync("verifyAdminPassword accepts only the exact password", async () => {
    assert.equal(await auth.verifyAdminPassword("test-admin-password-2026"), true);
    assert.equal(await auth.verifyAdminPassword("wrong-password"), false);
    assert.equal(await auth.verifyAdminPassword(""), false);
  });

  await checkAsync("missing auth env throws AuthConfigError", async () => {
    const original = process.env.ADMIN_PASSWORD;
    delete process.env.ADMIN_PASSWORD;
    try {
      await assert.rejects(
        () => auth.verifyAdminPassword("anything"),
        (error) => {
          assert.ok(error instanceof auth.AuthConfigError);
          assert.match(error.message, /ADMIN_PASSWORD/);
          return true;
        }
      );
    } finally {
      process.env.ADMIN_PASSWORD = original;
    }
  });

  await checkAsync("short SESSION_SECRET throws AuthConfigError", async () => {
    const original = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = "too-short";
    try {
      await assert.rejects(
        () => auth.createSessionToken(),
        (error) => {
          assert.ok(error instanceof auth.AuthConfigError);
          assert.match(error.message, /SESSION_SECRET/);
          return true;
        }
      );
    } finally {
      process.env.SESSION_SECRET = original;
    }
  });

  await checkAsync("session cookie extraction handles multiple cookies", async () => {
    const { token } = await auth.createSessionToken();
    const request = new Request("http://localhost:3000/api/admin/login", {
      headers: { cookie: `theme=sepia; dars_admin_session=${token}; other=1` },
    });
    assert.equal(auth.getSessionCookieFromRequest(request), token);
    assert.equal(
      auth.getSessionCookieFromRequest(new Request("http://localhost:3000/")),
      null
    );
  });

  await checkAsync("requireAdminSession accepts a valid same-origin session", async () => {
    const { token } = await auth.createSessionToken();
    const request = new Request("http://localhost:3000/api/storage/presign", {
      headers: { cookie: `dars_admin_session=${token}` },
    });
    const result = await auth.requireAdminSession(request);
    assert.equal(result.ok, true);
    assert.equal(result.ok === true ? result.session.role : null, "admin");
  });

  await checkAsync("requireAdminSession rejects cross-origin requests with 403", async () => {
    const { token } = await auth.createSessionToken();
    const request = new Request("http://localhost:3000/api/storage/presign", {
      headers: { origin: "https://evil.example", cookie: `dars_admin_session=${token}` },
    });
    const result = await auth.requireAdminSession(request);
    assert.equal(result.ok, false);
    if (result.ok === false) {
      assert.equal(result.response.status, 403);
      const body = await result.response.json();
      assert.match(body.error, /Cross-origin/);
    }
  });

  await checkAsync("requireAdminSession rejects tampered cookies with 401", async () => {
    const { token } = await auth.createSessionToken();
    const [payloadPart, signaturePart] = token.split(".");
    const tampered = `${payloadPart}.${flipLastBase64UrlChar(signaturePart)}`;
    const request = new Request("http://localhost:3000/api/storage/presign", {
      headers: { cookie: `dars_admin_session=${tampered}` },
    });
    const result = await auth.requireAdminSession(request);
    assert.equal(result.ok, false);
    if (result.ok === false) {
      assert.equal(result.response.status, 401);
    }
  });

  /* ---------------- lib/r2.ts ---------------- */

  check("getR2Config reads and trims the server configuration", () => {
    const config = r2.getR2Config();
    assert.equal(config.accountId, "testaccount123");
    assert.equal(config.bucketName, "dars-e-nizami-books");
    assert.equal(config.publicBaseUrl, "https://books.example.test");
  });

  check("getR2Config throws R2ConfigError listing missing variables", () => {
    const original = process.env.R2_ACCOUNT_ID;
    delete process.env.R2_ACCOUNT_ID;
    try {
      assert.throws(
        () => r2.getR2Config(),
        (error) => {
          assert.ok(error instanceof r2.R2ConfigError);
          assert.match(error.message, /R2_ACCOUNT_ID/);
          return true;
        }
      );
    } finally {
      process.env.R2_ACCOUNT_ID = original;
    }
  });

  check("getR2Config rejects malformed account ids", () => {
    const original = process.env.R2_ACCOUNT_ID;
    process.env.R2_ACCOUNT_ID = "bad account!";
    try {
      assert.throws(
        () => r2.getR2Config(),
        (error) => error instanceof r2.R2ConfigError
      );
    } finally {
      process.env.R2_ACCOUNT_ID = original;
    }
  });

  check("getR2MaxUploadBytes honours R2_MAX_UPLOAD_MB with safe clamping", () => {
    const original = process.env.R2_MAX_UPLOAD_MB;
    try {
      assert.equal(r2.getR2MaxUploadBytes(), 250 * 1024 * 1024);
      process.env.R2_MAX_UPLOAD_MB = "100";
      assert.equal(r2.getR2MaxUploadBytes(), 100 * 1024 * 1024);
      process.env.R2_MAX_UPLOAD_MB = "not-a-number";
      assert.equal(r2.getR2MaxUploadBytes(), 250 * 1024 * 1024);
      delete process.env.R2_MAX_UPLOAD_MB;
      assert.equal(r2.getR2MaxUploadBytes(), 250 * 1024 * 1024);
      process.env.R2_MAX_UPLOAD_MB = "999999";
      assert.equal(r2.getR2MaxUploadBytes(), 5000 * 1024 * 1024);
    } finally {
      process.env.R2_MAX_UPLOAD_MB = original;
    }
  });

  check("sanitizePathSegment produces safe kebab-case segments", () => {
    assert.equal(r2.sanitizePathSegment("Ilm us-Sarf!", "general"), "ilm-us-sarf");
    assert.equal(r2.sanitizePathSegment("النحو", "fallback"), "fallback");
    assert.equal(r2.sanitizePathSegment("---", "fallback"), "fallback");
    assert.equal(r2.sanitizePathSegment("Fiqh", "general"), "fiqh");
  });

  check("buildPdfObjectKey is deterministic and spec-shaped", () => {
    const params = {
      year: 1,
      semester: 1,
      subjectSlug: "sarf",
      fileName: "Nisab as-Sarf.pdf",
      bookId: "y1-s1-sarf-nisab",
      assetType: "matn",
    };
    const key = r2.buildPdfObjectKey(params);
    assert.equal(key, "books/year-1/semester-1/sarf/nisab-as-sarf.pdf");
    assert.equal(r2.buildPdfObjectKey(params), key);
  });

  check("buildPdfObjectKey strips directory traversal from filenames", () => {
    const key = r2.buildPdfObjectKey({
      year: 2,
      semester: 3,
      subjectSlug: "fiqh",
      fileName: "../../../etc/passwd.pdf",
      bookId: "y2-s3-fiqh-quduri",
      assetType: "sharh",
    });
    assert.ok(!key.includes(".."), key);
    assert.ok(key.endsWith("/passwd.pdf"), key);
  });

  check("buildPdfObjectKey falls back to bookId+asset for Arabic filenames", () => {
    const key = r2.buildPdfObjectKey({
      year: 2,
      semester: 3,
      subjectSlug: "fiqh",
      fileName: "مختصر القدوري.pdf",
      bookId: "y2-s3-fiqh-quduri",
      assetType: "sharh",
    });
    assert.equal(key, "books/year-2/semester-3/fiqh/y2-s3-fiqh-quduri-sharh.pdf");
  });

  check("isValidR2ObjectKey enforces the strict syllabus prefix", () => {
    assert.equal(r2.isValidR2ObjectKey("books/year-1/semester-1/sarf/nisab-as-sarf.pdf"), true);
    assert.equal(r2.isValidR2ObjectKey("books/../year-1/semester-1/sarf/a.pdf"), false);
    assert.equal(r2.isValidR2ObjectKey("books//year-1/semester-1/sarf/a.pdf"), false);
    assert.equal(r2.isValidR2ObjectKey("books\\year-1\\semester-1\\sarf\\a.pdf"), false);
    assert.equal(r2.isValidR2ObjectKey("other/year-1/semester-1/sarf/a.pdf"), false);
    assert.equal(r2.isValidR2ObjectKey("books/year-1/semester-1/Sarf/a.pdf"), false);
    assert.equal(r2.isValidR2ObjectKey(""), false);
  });

  check("buildPublicR2Url joins and encodes safely", () => {
    assert.equal(
      r2.buildPublicR2Url("books/year-1/semester-1/sarf/nisab-as-sarf.pdf"),
      "https://books.example.test/books/year-1/semester-1/sarf/nisab-as-sarf.pdf"
    );
    assert.equal(
      r2.buildPublicR2Url("books/year-1/semester-1/sarf/my book.pdf"),
      "https://books.example.test/books/year-1/semester-1/sarf/my%20book.pdf"
    );
  });

  check("extractObjectKeyFromPublicUrl validates origin and key shape", () => {
    assert.equal(
      r2.extractObjectKeyFromPublicUrl(
        "https://books.example.test/books/year-1/semester-1/sarf/nisab-as-sarf.pdf"
      ),
      "books/year-1/semester-1/sarf/nisab-as-sarf.pdf"
    );
    assert.equal(
      r2.extractObjectKeyFromPublicUrl(
        "https://evil.example/books/year-1/semester-1/sarf/nisab-as-sarf.pdf"
      ),
      null
    );
    assert.equal(
      r2.extractObjectKeyFromPublicUrl(
        "https://books.example.test/books/../etc/passwd.pdf"
      ),
      null
    );
    assert.equal(
      r2.extractObjectKeyFromPublicUrl("https://books.example.test/other/file.pdf"),
      null
    );
  });

  await checkAsync("createPresignedUploadUrl produces a signed R2 PUT URL offline", async () => {
    const objectKey = "books/year-1/semester-1/sarf/nisab-as-sarf.pdf";
    const uploadUrl = await r2.createPresignedUploadUrl({
      objectKey,
      config: r2.getR2Config(),
    });

    const parsed = new URL(uploadUrl);
    assert.equal(parsed.host, "testaccount123.r2.cloudflarestorage.com");
    assert.ok(
      parsed.pathname.startsWith("/dars-e-nizami-books/books/"),
      parsed.pathname
    );
    assert.ok(parsed.searchParams.get("X-Amz-Signature"));
    assert.equal(parsed.searchParams.get("X-Amz-Expires"), "600");
    assert.equal(parsed.searchParams.get("X-Amz-Algorithm"), "AWS4-HMAC-SHA256");
  });

  await checkAsync("deleteR2Object refuses invalid keys without any network call", async () => {
    await assert.rejects(
      () => r2.deleteR2Object("books/../etc/passwd.pdf"),
      /Refused to delete/
    );
  });

  console.log(`\n${passed} / ${passed} checks passed (lib/auth.ts + lib/r2.ts)`);
}

main().catch((error) => {
  console.error("FAILED:", error);
  process.exit(1);
});
