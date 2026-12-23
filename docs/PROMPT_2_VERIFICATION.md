# Prompt 2 — Implementation & Verification Report

**Scope:** Cloudflare R2 high-storage integration and presigned upload API, per the
original seven-part specification (`three_year_dars_e_nizami_lms_complete_7_part_prompts.md`,
Prompt 2).

**Build date:** 2026-12-23 · Continues the fresh build started in Prompt 1. The
implementations are aligned with the proven code of the canonical
`AshfaqAIML/Darse-Nizam-e-Course` repository (same HMAC session design, same R2
key scheme, same route contracts) so the two codebases stay compatible.

## What was implemented

| Requirement | Implementation |
| --- | --- |
| Stateless HMAC-SHA256 signed HTTP-only cookies via Web Crypto (`crypto.subtle`), `new Uint8Array(...)` for TS 5.7+ BufferSource | `lib/auth.ts` — sign/verify with `AdminSessionPayload { role, iat, exp, nonce }`, 24 h TTL, base64url payload + signature, strict `role`/type checks on verify |
| Same-origin checks + `requireAdminSession(request)` on all mutating endpoints | `lib/auth.ts` — `isSameOriginRequest` (honors `x-forwarded-host`), `requireAdminSession` returning ready 403/401 responses; used by `presign` and `delete` routes |
| `GET /api/admin/login` (session status) | `app/api/admin/login/route.ts` — `{ authenticated, expiresAt }` with `Cache-Control: no-store` |
| `POST /api/admin/login` (validates `ADMIN_PASSWORD`) | same route — constant-time password comparison via SHA-256 digests, 400/401/403/503 error paths, signed cookie set |
| `POST /api/admin/logout` (clears cookie) | `app/api/admin/logout/route.ts` — `Max-Age=0` cookie clear, same-origin guard |
| R2 client (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`), `region: "auto"`, endpoint `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com` | `lib/r2.ts` — `createR2Client` with `forcePathStyle: true` and `requestChecksumCalculation: "WHEN_REQUIRED"` (browser presigned PUTs do not fail with CRC32 signature/CORS mismatches) |
| Deterministic object keys `books/year-{year}/semester-{semester}/{subject_slug}/{filename}.pdf` | `lib/r2.ts` — `buildPdfObjectKey` with `sanitizePathSegment` (NFKD → kebab-case), traversal stripping, Arabic/Urdu filename fallback to `bookId-asset` |
| 10-minute presigned `PUT` URLs, strict `application/pdf` content type, size validation (`R2_MAX_UPLOAD_MB`, default 250 MB) | `lib/r2.ts` — `PRESIGN_EXPIRES_SECONDS = 600`, `ALLOWED_PDF_CONTENT_TYPE`; `app/api/storage/presign/route.ts` — full payload validation (bookId pattern, year/semester ranges, `.pdf` extension, MIME type, positive size, 413 on cap overflow) |
| `POST /api/storage/presign` protected by `requireAdminSession`, returns `{ uploadUrl, objectKey, publicUrl, expiresIn }` | `app/api/storage/presign/route.ts` — plus `maxUploadBytes` in the response; `R2ConfigError` → 503 |
| `DELETE /api/storage/delete` protected by `requireAdminSession`, deletes `objectKey` | `app/api/storage/delete/route.ts` — accepts `objectKey` or `publicUrl`; `isValidR2ObjectKey` + `extractObjectKeyFromPublicUrl` (same-origin only, no traversal) refuse anything outside the syllabus prefix |
| `docs/cloudflare-r2-setup.md` — bucket creation, public access, scoped API token, exact CORS JSON | full guide incl. CORS `GET/HEAD/PUT` + `Content-Type`/`Range` headers, `ExposeHeaders` for byte-range streaming, cache rule, and curl verification commands |
| Node.js runtime on all API routes (Vercel requirement, formalized in Prompt 7) | every route exports `runtime = "nodejs"` + `dynamic = "force-dynamic"` |
| Environment reference | `.env.example` — `ADMIN_PASSWORD`, `SESSION_SECRET`, 5 × `R2_*`, `NEXT_PUBLIC_R2_PUBLIC_URL`, `R2_MAX_UPLOAD_MB` (GitHub-as-Backend vars documented as arriving with Prompt 3) |

## Verification (all checks actually run)

| Check | Result |
| --- | --- |
| `tsc --noEmit` (strict + noUncheckedIndexedAccess) | ✅ pass, 0 errors |
| `next lint` (eslint-config-next) | ✅ no warnings or errors |
| `next build` (production) | ✅ compiled; routes: `/` (dynamic, 96.1 kB first-load JS — unchanged from Prompt 1), `/api/admin/login`, `/api/admin/logout`, `/api/storage/presign`, `/api/storage/delete` (all dynamic, 0 B client JS) |
| Unit tests — `npm run test:prompt2` (`scripts/test_prompt2_auth_r2.cjs`) | ✅ 25/25 — token roundtrip, tampered signature/payload rejection, expiry, malformed tokens, constant-time password verify, missing-env / short-secret `AuthConfigError`, cookie extraction among multiple cookies, `requireAdminSession` 200/403/401, R2 config read/trim + error listing, malformed account id, max-upload clamping (default/override/invalid/5000 MB cap), `sanitizePathSegment` (incl. Arabic → fallback), deterministic key building, traversal stripping, Arabic filename fallback, strict key validation (traversal/`//`/`\`/wrong-prefix/uppercase), public URL join + encoding, URL→key extraction (origin + shape), offline presigned URL (host, path-style bucket prefix, `X-Amz-Signature`, `X-Amz-Expires=600`, `AWS4-HMAC-SHA256`), delete refusal for invalid keys |
| Runtime smoke tests — `scripts/smoke_test_prompt2.mjs` against production `next start` (fake non-secret R2 credentials) | ✅ 19/19 — dashboard regression (GET `/` 200); unauthenticated status probe; empty/wrong-password/cross-origin login (400/401/403); signed `HttpOnly` `SameSite=Lax` cookie on success; authenticated status with valid ISO expiry; tampered-cookie rejection; presign 401 (no session / forged cookie); presign 200 with correct `objectKey`, `publicUrl`, `expiresIn=600`, `maxUploadBytes`, path-style upload URL host, `X-Amz-Signature`; validation rejections (non-PDF name, wrong MIME, 300 MB → 413, bad assetType); delete 401, traversal key 400, foreign publicUrl 400; logout `Max-Age=0` cookie clear |
| Missing R2 configuration path (second server without R2 env) | ✅ `POST /api/storage/presign` → 503 with `"Missing Cloudflare R2 environment variable(s): R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, NEXT_PUBLIC_R2_PUBLIC_URL"` |
| R2 unreachable path (valid key, fake credentials) | ✅ `DELETE /api/storage/delete` → graceful JSON 500 `"Failed to delete PDF from Cloudflare R2."`, no stack trace leak |
| Real R2 upload/download against a live bucket | ⛔ not run — requires real Cloudflare credentials; the offline presign test proves SigV4 signing works, and the bucket/CORS/token steps are documented in `docs/cloudflare-r2-setup.md` |

## Recorded decisions & discrepancies

1. **Path-style R2 addressing.** With the current AWS SDK (v3.1196.0 satisfies
   `^3.750.0`), the S3 client defaults to virtual-hosted-style endpoints
   (`{bucket}.{account}.r2.cloudflarestorage.com`). The client sets
   `forcePathStyle: true` so presigned URLs always match Cloudflare's documented
   format (`https://{account}.r2.cloudflarestorage.com/{bucket}/{key}`) and the
   curl verification commands in `docs/cloudflare-r2-setup.md`, independent of
   SDK version drift.
2. **Checksum options.** `requestChecksumCalculation: "WHEN_REQUIRED"` /
   `responseChecksumValidation: "WHEN_REQUIRED"` prevent the SDK from adding
   flexible CRC32 checksum headers that break browser presigned PUTs against R2
   (kept from the canonical implementation).
3. **Stateless sessions cannot be revoked server-side.** Logout clears the
   cookie client-side only; a stolen-but-unexpired token stays valid until its
   24 h TTL. This matches the canonical design; rotating `SESSION_SECRET`
   invalidates all sessions immediately.
4. **`.env.example` scope.** Lists only variables the code reads today
   (auth + R2). The GitHub-as-Backend variables are pre-documented as comments
   and become active in Prompt 3; the full 12+ variable reference is finalized
   in Prompt 7.
5. **Test tooling committed to the repo.** `scripts/test_prompt2_auth_r2.cjs`
   (compiles `lib/auth.ts` + `lib/r2.ts` to a gitignored `.test-build/` and
   runs 25 checks) and `scripts/smoke_test_prompt2.mjs` (19 runtime checks)
   are committed with `npm run test:prompt2` / `npm run test:prompt2:smoke`
   so verification is reproducible.

## Known gaps (deliberate — later prompts)

- No admin login page or uploader UI yet — `/admin` arrives with Prompt 6
  (deep links `/admin?bookId=...&asset=matn|sharh` are already part of the route
  contract).
- The browser `PUT` with live progress/abort (`XMLHttpRequest`) and client-side
  page-count extraction via `pdfjs-dist` are Prompt 6 scope (`lib/pdf-client.ts`).
- No CSP / security headers yet — formalized in Prompt 7 (`next.config.mjs`,
  `vercel.json`, health probe).
- R2 presign is exercised with fake credentials; a live-bucket end-to-end test
  is deferred to production deployment QA (Prompt 7).
