/**
 * Live end-to-end verification of the production Cloudflare R2 pipeline:
 *   1. admin login (rotated ADMIN_PASSWORD)
 *   2. admin-gated /api/health configuration booleans (auth / r2 / github)
 *   3. POST /api/storage/presign  -> presigned PUT URL + public CDN URL
 *   4. PUT a real minimal PDF to R2 via the presigned URL
 *   5. GET the public r2.dev URL  -> 200 + correct bytes
 *   6. POST /api/storage/delete   -> object removed, public URL 404
 *
 * Usage: node scripts/e2e_r2_live_test.mjs [baseUrl]
 * Reads the admin password from /home/z/my-project/.admin_pw (fallback: ADMIN_PASSWORD env).
 */
import { readFileSync } from "node:fs";

const BASE = (process.argv[2] ?? "https://three-year-dars-e-nizame-course.vercel.app").replace(/\/+$/, "");
const ADMIN_PASSWORD =
  process.env.ADMIN_PASSWORD ?? readFileSync("/home/z/my-project/.admin_pw", "utf8").trim();

let passed = 0;
let failed = 0;
function report(ok, name, detail = "") {
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name}${detail ? ` — ${detail}` : ""}`); }
}

/** Minimal one-page PDF with a correct xref table. */
function makePdf() {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Resources << >> /Contents 4 0 R >>",
    "<< /Length 59 >>\nstream\nBT /F1 12 Tf 20 60 Td (Dars-e-Nizami LMS R2 E2E test) Tj ET\nendstream",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

async function main() {
  console.log(`Live R2 E2E against ${BASE}\n`);

  /* 1. Admin login */
  const login = await fetch(`${BASE}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  report(login.status === 200, "admin login with rotated password (200)");
  const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];

  /* 2. Admin-gated health booleans */
  const health = await fetch(`${BASE}/api/health`, {
    headers: { Cookie: cookie },
    cache: "no-store",
  });
  const healthJson = await health.json();
  console.log("   admin health payload:", JSON.stringify(healthJson));
  report(healthJson.auth === true, "health.auth === true");
  if ("r2" in healthJson) report(healthJson.r2 === true, "health.r2 === true (all 5 R2 vars set)");
  if ("github" in healthJson) report(healthJson.github === true, "health.github === true (GITHUB_* vars set)");

  /* 3. Presign */
  const pdf = makePdf();
  const presign = await fetch(`${BASE}/api/storage/presign`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      bookId: "y1-s1-sarf-nisab",
      year: 1,
      semester: 1,
      subjectSlug: "sarf",
      assetType: "matn",
      fileName: "e2e-r2-test.pdf",
      contentType: "application/pdf",
      fileSize: pdf.length,
    }),
  });
  const presignJson = await presign.json();
  report(presign.status === 200, "POST /api/storage/presign returns 200", JSON.stringify(presignJson).slice(0, 200));
  console.log("   objectKey:", presignJson.objectKey);
  console.log("   publicUrl:", presignJson.publicUrl);

  /* 4. Upload the PDF to R2 via the presigned PUT URL */
  const put = await fetch(presignJson.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "application/pdf" },
    body: pdf,
  });
  report(put.status === 200, `presigned PUT to R2 succeeded (${put.status})`);

  /* 5. Fetch the public r2.dev URL */
  const pub = await fetch(presignJson.publicUrl, { cache: "no-store" });
  const pubBytes = Buffer.from(await pub.arrayBuffer());
  report(pub.status === 200, `public R2 URL returns 200 (${pub.status})`);
  report(pubBytes.equals(pdf), "public R2 bytes match the uploaded PDF");
  report((pub.headers.get("content-type") ?? "").includes("pdf"), "public R2 content-type is application/pdf");

  /* 6. Delete via API (DELETE method) and confirm removal */
  const del = await fetch(`${BASE}/api/storage/delete`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ objectKey: presignJson.objectKey, publicUrl: presignJson.publicUrl }),
  });
  report(del.status === 200, `DELETE /api/storage/delete returns 200 (${del.status})`);

  const afterDel = await fetch(presignJson.publicUrl, { cache: "no-store" });
  report(afterDel.status === 404, `public R2 URL is 404 after delete (${afterDel.status})`);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => { console.error("E2E crashed:", err); process.exit(1); });
