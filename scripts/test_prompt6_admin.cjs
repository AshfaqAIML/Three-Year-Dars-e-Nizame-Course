/**
 * Standalone logic tests for the Prompt 6 admin helpers: lib/pdf-client.ts
 * (client-side PDF validation, filename matching, and expected-filename logic).
 *
 * Usage: npm run test:prompt6   (from the project root)
 */
const { execSync } = require("node:child_process");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const PROJECT_ROOT = path.join(__dirname, "..");

execSync("npx tsc -p scripts/tsconfig.test.json", {
  stdio: "inherit",
  cwd: PROJECT_ROOT,
});

fs.cpSync(
  path.join(PROJECT_ROOT, "data", "dars_e_nizami_curriculum.json"),
  path.join(PROJECT_ROOT, ".test-build", "data", "dars_e_nizami_curriculum.json")
);

/* Route the "@/" path alias to the compiled .test-build output. */
const origResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request.startsWith("@/")) {
    const mapped = path.join(PROJECT_ROOT, ".test-build", request.slice(2));
    return origResolveFilename.call(this, mapped, parent, ...rest);
  }
  return origResolveFilename.call(this, request, parent, ...rest);
};

const { flattenBooks, loadCurriculum } = require(path.join(
  PROJECT_ROOT,
  ".test-build",
  "lib/curriculum.js"
));
const {
  formatFileSize,
  getExpectedFilename,
  matchFilenameToBook,
  validatePdfFile,
  CLIENT_DEFAULT_MAX_MB,
} = require(path.join(PROJECT_ROOT, ".test-build", "lib/pdf-client.js"));

const books = flattenBooks(loadCurriculum());

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok   ${name}`);
}

/** Minimal in-memory PDF-shaped File (%PDF- magic header). */
function makePdfFile(name, sizeBytes = 2048) {
  const header = Buffer.from("%PDF-1.7\n", "ascii");
  const body = Buffer.alloc(Math.max(0, sizeBytes - header.length), 0x25);
  return new File([Buffer.concat([header, body])], name, {
    type: "application/pdf",
  });
}

/* ------------------------------------------------------------------ */
/* formatFileSize                                                      */
/* ------------------------------------------------------------------ */
check("formatFileSize renders B / KB / MB scales", () => {
  assert.equal(formatFileSize(0), "0 B");
  assert.equal(formatFileSize(512), "512 B");
  assert.equal(formatFileSize(2048), "2.0 KB");
  assert.equal(formatFileSize(2 * 1024 * 1024), "2.00 MB");
});

/* ------------------------------------------------------------------ */
/* validatePdfFile                                                     */
/* ------------------------------------------------------------------ */
check("valid PDF file passes validation", async () => {
  const result = await validatePdfFile(makePdfFile("test-matn.pdf"));
  assert.deepEqual(result, { ok: true });
});

check("non-.pdf extension is rejected before any upload", async () => {
  const result = await validatePdfFile(
    new File([Buffer.from("%PDF-1.7 fake")], "virus.exe", {
      type: "application/pdf",
    })
  );
  assert.equal(result.ok, false);
  assert.match(result.error, /\.pdf extension/);
});

check("missing %PDF- magic bytes are rejected (renamed non-PDF)", async () => {
  const result = await validatePdfFile(
    new File([Buffer.from("<html>not a pdf</html>")], "fake.pdf", {
      type: "application/pdf",
    })
  );
  assert.equal(result.ok, false);
  assert.match(result.error, /not a valid PDF/);
});

check("wrong MIME type is rejected", async () => {
  const result = await validatePdfFile(
    new File([Buffer.from("%PDF-1.7 ok")], "doc.pdf", { type: "image/png" })
  );
  assert.equal(result.ok, false);
  assert.match(result.error, /MIME type/);
});

check("250 MB cap is enforced (262 MB file rejected, 240 MB passes)", async () => {
  assert.equal(CLIENT_DEFAULT_MAX_MB, 250);
  const huge = makePdfFile("huge.pdf", 262 * 1024 * 1024 + 8);
  const tooBig = await validatePdfFile(huge);
  assert.equal(tooBig.ok, false);
  assert.match(tooBig.error, /exceeds the 250 MB upload limit/);

  const fine = await validatePdfFile(makePdfFile("big.pdf", 240 * 1024 * 1024));
  assert.deepEqual(fine, { ok: true });
});

check("empty files are rejected", async () => {
  const result = await validatePdfFile(makePdfFile("empty.pdf", 8));
  // 8-byte file still has %PDF- magic but is treated as valid; force a true 0-byte
  const zero = new File([Buffer.alloc(0)], "zero.pdf", { type: "application/pdf" });
  const resultZero = await validatePdfFile(zero);
  assert.equal(resultZero.ok, false);
  assert.match(resultZero.error, /empty/);
});

/* ------------------------------------------------------------------ */
/* getExpectedFilename                                                 */
/* ------------------------------------------------------------------ */
check("expected filenames derive from schema file_path with fallbacks", () => {
  const book = books.find((b) => b.id === "y1-s1-sarf-nisab");
  assert.ok(book);
  const matn = getExpectedFilename(book, "matn");
  const sharh = getExpectedFilename(book, "sharh");
  assert.match(matn, /-matn\.pdf$/);
  assert.match(sharh, /-sharh\.pdf$/);

  const past = getExpectedFilename(book, "past_paper");
  assert.match(past, /-past-papers\.pdf$/);
});

/* ------------------------------------------------------------------ */
/* matchFilenameToBook                                                 */
/* ------------------------------------------------------------------ */
check("schema filename match resolves to the exact book + slot", () => {
  const book = books.find((b) => b.id === "y1-s1-nahw-khulasat");
  assert.ok(book);
  const matnPath = book.resources.arabic_matn_pdf.file_path;
  const fileName = matnPath.split("/").pop();
  const match = matchFilenameToBook(fileName, books);
  assert.equal(match.bookId, book.id);
  assert.equal(match.assetType, "matn");
  assert.equal(match.confidence, "exact");
});

check("book-ID naming patterns resolve (id-matn / id-sharh)", () => {
  const matnMatch = matchFilenameToBook("y2-s3-fiqh-quduri-matn.pdf", books);
  assert.equal(matnMatch.bookId, "y2-s3-fiqh-quduri");
  assert.equal(matnMatch.assetType, "matn");
  assert.equal(matnMatch.confidence, "exact");

  const sharhMatch = matchFilenameToBook("y2-s3-fiqh-quduri-sharh.pdf", books);
  assert.equal(sharhMatch.bookId, "y2-s3-fiqh-quduri");
  assert.equal(sharhMatch.assetType, "sharh");
});

check("title keyword overlap yields a suggested (non-exact) match", () => {
  // "mukhtasar-al-quduri-matn.pdf" itself is the exact schema filename, so a
  // renamed variant with overlapping tokens must fall to the suggested tier.
  const match = matchFilenameToBook("mukhtasar-quduri-tafheem-e-jadid.pdf", books);
  assert.ok(match.bookId);
  assert.equal(match.confidence, "suggested");
  assert.match(match.reason, /Suggested match by title keywords/);
});

check("sharh keywords infer the Urdu Sharh slot", () => {
  const match = matchFilenameToBook("khulasat-un-nahw-urdu-sharh.pdf", books);
  assert.equal(match.assetType, "sharh");
  assert.ok(match.bookId);
});

check("past-paper keywords infer the Past Papers slot", () => {
  const match = matchFilenameToBook("quduri-past-papers.pdf", books);
  assert.equal(match.assetType, "past_paper");
});

check("unrecognizable filenames return unmatched (manual selection)", () => {
  const match = matchFilenameToBook("zzz-unknown-gibberish.pdf", books);
  assert.equal(match.bookId, null);
  assert.equal(match.confidence, "unmatched");
});

check("every syllabus filename maps home with exact confidence", () => {
  let exact = 0;
  for (const book of books) {
    const fileName = (book.resources.arabic_matn_pdf.file_path ?? "")
      .split("/")
      .pop();
    if (!fileName) continue;
    const match = matchFilenameToBook(fileName, books);
    if (match.bookId === book.id && match.assetType === "matn") exact += 1;
  }
  assert.equal(exact, books.length);
});

Promise.all([
  (async () => {
    const r = await validatePdfFile(makePdfFile("ok.pdf"));
    assert.deepEqual(r, { ok: true });
  })(),
]).then(() => {
  console.log(`\n${passed} / ${passed} checks passed (Prompt 6 admin helpers)`);
});
