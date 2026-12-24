# Prompt 6 — Implementation & Verification Report

**Scope:** Protected `/admin` portal for managing all 35 books, uploading PDFs
directly to Cloudflare R2 with progress tracking, and bulk-committing updates
to GitHub, per the original seven-part specification
(`three_year_dars_e_nizami_lms_complete_7_part_prompts.md`, Prompt 6).

**Build date:** 2026-12-23 · Continues the build from Prompts 1–5, following
the proven design of the canonical `AshfaqAIML/Darse-Nizam-e-Course`
repository (same component contracts), adapted to this build's helpers
(`flattenBooks`, `loadCurriculum`, `gold` accent token, card idiom,
`max-w-content` layout).

## What was implemented

| Requirement | Implementation |
| --- | --- |
| Admin login gate (`app/admin/login/page.tsx`, `components/admin/AdminLoginClient.tsx`) | Session probe via `GET /api/admin/login` auto-redirects signed-in admins; password form posts to the same API, sets the signed HTTP-only `dars_admin_session` cookie, and routes to the **safe** `?next=` path (leading `/` only, no `//` open-redirect); deep links (`/admin?bookId=…&asset=…`) are preserved through the round trip |
| Guarded dashboard (`app/admin/page.tsx`, `components/admin/AdminDashboardClient.tsx`) | `/admin` verifies the session client-side and redirects unauthenticated users to `/admin/login?next=…` carrying the full query string; KPI cards (Matn on R2, Sharh on R2, With Dars Lectures, Fully Complete), five filter pills (All / Missing Matn / Missing Sharh / Missing Lectures / Complete), year filter, and instant search across title, Arabic title, subject, and ID; live curriculum refresh from `/api/curriculum?fresh=1` (Local Bundle vs Live GitHub source badge) |
| Client-side PDF utilities (`lib/pdf-client.ts`) | `.pdf` extension + 250 MB cap + MIME + **`%PDF-` magic-byte** validation; exact page count via `pdfjs-dist` (document destroyed immediately after); direct-to-R2 `XMLHttpRequest` **PUT** with live percentage/MB progress, abort support, and precise 401/403/503/CORS diagnostics; auto-matching of dropped filenames against schema `file_path`s, book-ID patterns, and title-token overlap (exact / suggested / unmatched) with a copyable missing-filenames checklist |
| Edit Book drawer (`components/admin/EditBookDrawer.tsx`) | Slide-over with three `PdfDropzoneUploader` slots (Arabic Matn, Urdu Sharh, Past Papers), RTL Nastaliq `sharh_title` editor, and a full Lectures Manager (Add / Edit / Reorder / Remove, with per-lecture title/teacher/platform/total-lessons fields and blank-row cleanup); saves via `PATCH /api/curriculum/book` with commit SHA + "View Commit" link |
| Dropzone uploader (`components/admin/PdfDropzoneUploader.tsx`) | Drag-and-drop or browse; page-count inspection → presign → streamed upload with progress bar, Cancel, and R2 delete; external-URL override with pages/available metadata controls; deep-link slot highlighting via `?asset=` (gold ring) |
| Bulk Upload Checklist Mode (`components/admin/BulkUploadModal.tsx`) | Multi-file dropzone, auto-match review with per-file book/slot selectors, sequential R2 uploads with per-file progress, and a single consolidated GitHub commit via the batch `updates[]` body |
| Batch API | `PATCH /api/curriculum/book` already accepts `updates: [{ bookId, resources }, …]` in one atomic commit (built in Prompt 3; confirmed identical to the canonical contract) — no changes needed |

## Verification results (all green)

| Check | Result |
| --- | --- |
| `npm run typecheck` (`strict` + `noUncheckedIndexedAccess`) | 0 errors |
| `npm run lint` | No warnings or errors |
| `npm run build` | Production build OK — 42 pages incl. `/admin` (15.7 kB / 116 kB) and `/admin/login` (4.46 kB / 101 kB), both statically prerendered |
| Unit tests (`npm run test:prompt6`) | **15 / 15** — `formatFileSize` scales; validation accepts real `%PDF-` Files and rejects non-`.pdf` extensions, renamed non-PDFs (no magic bytes), wrong MIME, 262 MB overage (240 MB passes) and 0-byte files; expected-filename derivation; exact matches from schema `file_path`s and book-ID patterns; fuzzy suggested tier (verified that `mukhtasar-al-quduri-matn.pdf` is genuinely the exact schema filename); sharh/past-paper keyword inference; unmatched fallback; all 35 syllabus filenames map home exactly |
| Runtime smoke (`node scripts/smoke_test_prompt6.mjs`, unconfigured mode) | **22 / 22** — pages + deep links + `?next=` preservation; unauthenticated GET, wrong-password 401, correct-password 200 + `dars_admin_session` cookie; presign 401 without cookie, 503 with auth when R2 unconfigured (error names the variables); batch PATCH 503 without GitHub config (no partial writes); logout clears the cookie; `/`, `/study`, worker regressions |
| Runtime smoke, Prompt 2 regression (fake R2 fixture env) | **19 / 19** — presigned PUT payload, traversal/foreign-key rejections, all green with `testaccount123` / `dars-e-nizami-books` / `books.example.test` |
| Other regressions (production build) | Prompt 3 smoke **15/15** · Prompt 4 smoke **20/20** · Prompt 5 smoke **32/32** · unit suites **33/33 + 15/15 + 13/15 + 15/15** |
| Hydrated-DOM browser check (`bash scripts/browser_check_prompt6.sh`) | **22 / 22** — unauthenticated `/admin` → login redirect; wrong password alert; correct sign-in → dashboard; 4 KPI cards reporting 0/35 (2 books with lectures); 5 filter pills; search + year filter; 35 table rows; Missing Lectures pill → 33 rows; instant search "quduri" → 1 row; **deep link `?bookId&asset=matn` auto-opens the drawer** with 3 dropzones, schema filenames, Save & Commit, sharh_title editor, Lectures Manager (1 fixture); bulk modal with the 70-filename missing reference (35 matn + 35 sharh) and multi-file input; Sign Out → login gate |

### Notes

- **Dev-vs-SSG shell:** in `next dev`, `/admin` SSR-streams the "Verifying
  administrator session…" state; the production SSG page ships the
  `AdminSkeleton` fallback and hydrates into the same session check. The smoke
  test accepts both shells (assertion documented in the script).
- **Stateless logout:** the session token is a stateless HMAC value, so an old
  cookie remains verifiable until its own expiry; logout clears the cookie
  from the browser (asserted via the `Set-Cookie` response header).
- **Environment-dependent smoke tests:** Prompt 2's presign tests expect fake
  R2 fixture env vars (`testaccount123` / `dars-e-nizami-books` /
  `books.example.test`); Prompt 6's presign check expects the unconfigured
  default. Each is run against a server instance with the matching
  environment.
- **Live preview:** a `next dev` server on port 3000 serves the running app
  with hot reload throughout (preview panel), so every implementation step was
  visible live.

## Next

Prompt 7 — production deployment hardening (Vercel Node.js runtime exports,
`/api/health` probe, strict security headers, zero-rebuild-loop progress
commits).
