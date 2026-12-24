# Three-Year Dars-e-Nizami LMS

**A scholarly Learning Management System for the complete three-year, six-semester, 35-book Dars-e-Nizami curriculum — built around paired Arabic *Matn* and Urdu *Sharh* study, Dars lecture tracking, and Takrar (revision) workflow.**

| | |
| --- | --- |
| **Tradition** | Ahl-e-Sunnat wal-Jama'at (Hanafi Fiqh · Maturidi Aqeedah) |
| **Programme** | 3-Year Intensive Dars-e-Nizami — Darja Ula through condensed Dawrah-e-Hadith |
| **Scale** | 3 years · 6 semesters · 35 books · ~16 recommended study hours/week |
| **Stack** | Next.js 14 (App Router) · React 18 · TypeScript 5.7 (strict) · Tailwind CSS 3.4 · Zustand 5 |
| **Storage** | Cloudflare R2 (PDFs, zero-egress) · GitHub REST API (curriculum CMS + progress sync) |
| **Deployment target** | Vercel (Node.js serverless runtime) |

---

## Table of contents

1. [About the project](#about-the-project)
2. [The curriculum at a glance](#the-curriculum-at-a-glance)
3. [System architecture](#system-architecture)
4. [GitHub-as-Backend design](#github-as-backend-design)
5. [Tech stack](#tech-stack)
6. [Repository layout](#repository-layout)
7. [Getting started](#getting-started)
8. [Environment variables](#environment-variables)
9. [API reference](#api-reference)
10. [Admin authentication model](#admin-authentication-model)
11. [Design system](#design-system)
12. [Testing & verification](#testing--verification)
13. [Deployment](#deployment)
14. [Build roadmap](#build-roadmap)
15. [Documentation index](#documentation-index)
16. [Data provenance](#data-provenance)

---

## About the project

Studying the classical Dars-e-Nizami syllabus digitally is hard: the *matn* (root text) is a classical Arabic PDF, its *sharh* (commentary) is a multi-volume Urdu PDF, Dars lectures live on YouTube, and the student's own page position, lesson count and Takrar notes live — usually — nowhere at all. This LMS brings all four together around one workflow:

- **Side-by-side dual reading** — the Arabic *Matn* and Urdu *Sharh* of every book open in a split studio with independent page memory, so a student resumes exactly where they stopped.
- **Real progress tracking** — per-book status (`not_started → in_progress → revision → completed`), page position, percent complete, completed lesson count and notes, persisted locally for zero latency and synced to a dedicated Git branch for durability.
- **One source of truth for the syllabus** — the 35-book curriculum lives in a versioned JSON file in this repository, editable through an admin portal that commits changes back via the GitHub API, with the same audit trail, history and rollback as code.
- **Zero-cost, zero-database operation** — Cloudflare R2's zero-egress storage hosts the (very large) PDFs and streams them page-by-page; GitHub itself is the database. There is no server to run beyond Vercel's free-tier serverless functions.

The project is being built **prompt by prompt** against a seven-part master specification, and every prompt is verified (typecheck, lint, production build, unit + runtime tests) before being committed. See [Build roadmap](#build-roadmap).

## The curriculum at a glance

| Year | Focus | Traditional stage | Books |
| --- | --- | --- | --- |
| **1** | Linguistic foundation, basic Fiqh & Sunni Aqeedah — Arabic grammar (*Nahw*), morphology (*Sarf*), rhetoric, Fiqh primer, Aqeedah | Darja Ula & Thaniya (Thanawiyyah Aammah) | 13 |
| **2** | Classical Arabic texts, Hanafi jurisprudence & principles — advanced Nahw/Sarf, Usul al-Fiqh, Mantiq, Fiqh | Darja Thalitha, Rabi'a & Khamisa | 13 |
| **3** | Advanced Tafsir, Hadith mastery, high Fiqh & Kalam — condensed Dawrah-e-Hadith | Sadisa, Mawquf Alayh | 9 |

Curriculum reference boards: Al-Jamiatul Ashrafia (Mubarakpur) · Manzar-e-Islam (Bareilly) · Tanzeem-ul-Madaris Ahl-e-Sunnat · Kanz-ul-Madaris (Dawat-e-Islami).

Every book entry in `data/dars_e_nizami_curriculum.json` carries English + Arabic titles, author, subject, role (`core_matn` / `sharh_companion` / `tafsir_reference`), focus description, recommended sources, resource slots (Matn PDF · Sharh PDF · past papers · Dars lecture playlists) and a progress record. No book, title or reference in this repository is fabricated — the syllabus is carried over verbatim from the canonical dataset (see [Data provenance](#data-provenance)).

## System architecture

```
                          ┌────────────────────────────────────────────┐
                          │                 Browser                    │
                          │  Next.js 14 App Router UI (React 18)       │
                          │  ┌──────────────┐  ┌─────────────────────┐ │
                          │  │ Curriculum   │  │ useStudyStore       │ │
                          │  │ dashboard /  │  │ (Zustand):          │ │
                          │  │ library /    │  │ localStorage-first, │ │
                          │  │ study studio │  │ 1.5 s debounced sync│ │
                          │  └──────┬───────┘  └──────────┬──────────┘ │
                          └─────────┼─────────────────────┼────────────┘
                                    │ JSON (same-origin)  │ PATCH /api/progress
                                    ▼                     ▼
                          ┌─────────────────────────────────────────────┐
                          │      Vercel Node.js serverless routes       │
                          │  /api/curriculum   /api/curriculum/book     │
                          │  /api/progress     /api/admin/login|logout  │
                          │  /api/storage/presign | /api/storage/delete │
                          │  HMAC-SHA256 signed admin session cookies   │
                          └───────┬─────────────────────┬───────────────┘
                                  │ REST (Contents API) │ S3 SDK + presigner
                                  ▼                     ▼
                    ┌──────────────────────┐  ┌──────────────────────────┐
                    │  GitHub repository    │  │  Cloudflare R2 bucket     │
                    │  main: curriculum.json│  │  books/year-N/semester-N/ │
                    │  study-data:          │  │  {subject}/{file}.pdf     │
                    │    data/progress.json │  │  presigned PUT (10 min),  │
                    │  = audited database   │  │  byte-range GET streaming │
                    └──────────────────────┘  └──────────────────────────┘
```

Three deliberate architectural decisions:

1. **No database.** Curriculum metadata and study progress are JSON files in Git. Every change is a commit — reviewable, revertable, and free.
2. **Branch-decoupled writes.** Progress commits go to a dedicated `study-data` branch so frequent page-turn syncs never touch `main` and never trigger production rebuilds.
3. **Direct browser → R2 uploads.** Presigned `PUT` URLs let a 250 MB Urdu Sharh upload straight from the admin's browser to Cloudflare, bypassing the Vercel request-body limit entirely; the resulting public URL is then committed to the curriculum JSON.

## GitHub-as-Backend design

| Concern | Mechanism |
| --- | --- |
| Curriculum CMS | `GET /api/curriculum` reads `data/dars_e_nizami_curriculum.json` from `main` (short edge cache, `?fresh=1` bypass) with a graceful fallback to the bundled local copy |
| Book edits | `PATCH /api/curriculum/book` (admin) merges resource changes — Matn/Sharh PDF slots, lecture playlists, past papers, *Sharh* titles — and commits to `main` via the Contents API |
| Progress persistence | `GET` / `PATCH /api/progress` read and merge `data/progress.json` on `study-data`; the branch is auto-created from `main` HEAD on first write |
| Concurrency | SHA-based optimistic locking: a `409` (or first-write `422`) triggers exactly one re-fetch → merge → retry, so two simultaneous writers never silently lose data |
| Unicode safety | UTF-8 ↔ Base64 via `TextEncoder`/`TextDecoder` (never `btoa(text)`), so Arabic *mutūn* and Nastaliq Urdu titles never corrupt |
| Token scoping | One fine-grained PAT, **Contents: Read and write**, scoped to this repository only |

## Tech stack

| Layer | Choice | Notes |
| --- | --- | --- |
| Framework | Next.js 14.2 (App Router) | All API routes on `runtime = "nodejs"`, `dynamic = "force-dynamic"` |
| Language | TypeScript 5.7 | `strict: true`, `noUncheckedIndexedAccess: true`, zero `any` |
| UI | React 18 · Tailwind CSS 3.4 · lucide-react | Scholarly parchment design system, three reading themes |
| State | Zustand 5 | `useUiStore` (theme/sidebar/search) · `useStudyStore` (progress + sync) |
| PDF | `pdfjs-dist` 4.x (Prompt 5) | Byte-range streaming, worker served same-origin from `/public` |
| Object storage | `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` | S3-compatible R2 endpoint, `region: "auto"`, path-style |
| Crypto | Web Crypto (`crypto.subtle`) | HMAC-SHA256 session tokens; `new Uint8Array(...)` for TS 5.7 `BufferSource` |

## Repository layout

```
├── app/
│   ├── layout.tsx                  # fonts, theme bootstrap, app shell
│   ├── globals.css                 # scholarly design tokens (light/sepia/dark)
│   ├── page.tsx                    # curriculum dashboard (/) — interactive explorer
│   ├── library/page.tsx            # sources, study schedule & backup exports (/library)
│   ├── study/[bookId]/page.tsx     # dual PDF reader studio — 35 statically prerendered routes
│   ├── admin/page.tsx              # guarded admin book manager & R2 uploader (/admin)
│   ├── admin/login/page.tsx         # admin password sign-in with ?next= deep links
│   └── api/
│       ├── admin/login/route.ts    # GET session status · POST password login
│       ├── admin/logout/route.ts   # POST session clear
│       ├── health/route.ts       # GET public health probe + admin-gated config flags
│       ├── curriculum/route.ts     # GET live syllabus from GitHub + progress
│       ├── curriculum/book/route.ts    # PATCH book resource edits → commit to main
│       ├── progress/route.ts       # GET / PATCH study progress on study-data
│       ├── storage/presign/route.ts    # POST presigned R2 upload URL (admin)
│       └── storage/delete/route.ts     # DELETE R2 object (admin)
├── components/
│   ├── dashboard/                  # KpiOverviewStrip, DashboardClient, BookCard
│   ├── layout/                     # AppShell, TopBar, Sidebar, Ctrl+K SearchModal
│   ├── library/BackupExportCard.tsx   # one-click JSON backup exports
│   ├── reader/                     # StudyStudioClient, PdfPane, DarsNotesDrawer
│   ├── admin/                      # AdminLoginClient, AdminDashboardClient, EditBookDrawer,
│   │                               # PdfDropzoneUploader, BulkUploadModal
│   └── ui/SyncStatusBadge.tsx      # live sync indicator (Synced/Saving…/Local Only/Sync Error)
├── data/dars_e_nizami_curriculum.json   # canonical 35-book syllabus (the "database")
├── vercel.json                     # study-data branch never triggers Vercel rebuilds
├── docs/                           # setup guides + per-prompt verification reports
├── lib/
│   ├── curriculum.ts               # load, flatten, lookup, weighted completion stats
│   ├── auth.ts                     # HMAC-SHA256 admin sessions (server-only)
│   ├── r2.ts                       # R2 client, deterministic keys, presigned PUT (server-only)
│   ├── github.ts                   # GitHub REST engine: UTF-8 base64, SHA conflicts (server-only)
│   ├── sources.ts                  # verified PDF libraries + weekly Takrar schedule
│   ├── utils.ts                    # cn, clampPercentage, formatOrderBadge
│   ├── youtube.ts                  # strict youtube-nocookie.com embed parser
│   └── pdf-client.ts               # client PDF validation, R2 direct upload, filename matching
├── public/pdf.worker.min.mjs       # same-origin pdf.js worker (copied at prebuild)
├── scripts/                        # unit + runtime + browser test runners
├── store/
│   ├── useUiStore.ts               # theme, sidebar, search state (client)
│   └── useStudyStore.ts            # progress + debounced GitHub sync (client)
├── types/curriculum.ts             # strict schema + derived projections
└── tailwind.config.ts              # design tokens wired to CSS variables
```

## Getting started

**Prerequisites:** Node.js ≥ 18.17. A Cloudflare account is needed only for the PDF storage features; a GitHub token only for content sync.

```bash
# 1. Install dependencies
npm install

# 2. Configure environment (optional — the app runs without any variables)
cp .env.example .env.local        # then fill in the values you have

# 3. Run the dev server
npm run dev                       # → http://localhost:3000
```

The app degrades gracefully: with no environment variables, the dashboard serves the bundled curriculum JSON, study progress is kept in `localStorage`, and the admin/storage APIs return clear `503 Not configured` responses. Add variables incrementally — admin login, R2 uploads and GitHub sync each light up independently.

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm run start` | Production build / serve |
| `npm run lint` / `npm run typecheck` | ESLint · strict `tsc --noEmit` |
| `npm run test:prompt2` | Unit tests for `lib/auth.ts` + `lib/r2.ts` (25 checks) |
| `npm run test:prompt3` | Unit tests for `lib/github.ts` + `useStudyStore` (33 checks) |
| `npm run test:prompt4` | Unit tests for the dashboard & library helpers (15 checks) |
| `npm run test:prompt5` | Unit tests for the YouTube embed parser (13 checks) |
| `npm run test:prompt6` | Unit tests for the admin PDF helpers (15 checks) |
| `npm run test:prompt7` | Config hardening tests — runtime exports, vercel.json, CSP suite (9 checks) |
| `node scripts/smoke_test_prompt2.mjs` | Runtime smoke tests for the Prompt 2 APIs (19 checks) |
| `node scripts/smoke_test_prompt3.mjs` | Runtime smoke tests for the Prompt 3 APIs (15 + 14 checks) |
| `node scripts/smoke_test_prompt4.mjs` | Runtime smoke tests for the `/` + `/library` pages (20 checks) |
| `node scripts/smoke_test_prompt5.mjs` | Runtime smoke tests for the `/study/[bookId]` reader (32 checks) |
| `node scripts/smoke_test_prompt6.mjs` | Runtime smoke tests for the `/admin` portal (22 checks) |
| `node scripts/smoke_test_prompt7.mjs` | Runtime smoke tests for the health probe + security headers (47 checks) |
| `bash scripts/browser_check_prompt4.sh` | Hydrated-DOM dashboard check via headless Chromium (10 checks) |
| `bash scripts/browser_check_prompt5.sh` | Hydrated-DOM study studio check via headless Chromium (13 checks) |
| `bash scripts/browser_check_prompt6.sh` | Hydrated-DOM admin portal check via headless Chromium (22 checks) |

## Environment variables

| Variable | Required for | Description |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Admin login | Shared password for the admin gate |
| `SESSION_SECRET` | Admin login | ≥ 16 chars; HMAC key for signed session cookies |
| `R2_ACCOUNT_ID` | PDF storage | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | PDF storage | R2 access key pair (S3-compatible) |
| `R2_BUCKET_NAME` | PDF storage | Bucket name, e.g. `dars-e-nizami-books` |
| `NEXT_PUBLIC_R2_PUBLIC_URL` | PDF storage | Public base URL of the bucket (custom domain or `r2.dev`) |
| `R2_MAX_UPLOAD_MB` | PDF storage | Optional per-file cap, default 250 MB |
| `GITHUB_OWNER` / `GITHUB_REPO` | Content sync | Repository that stores the curriculum + progress |
| `GITHUB_BRANCH` | Content sync | Syllabus branch, default `main` |
| `GITHUB_DATA_BRANCH` | Content sync | Progress branch, recommended `study-data` |
| `GITHUB_TOKEN` | Content sync | Fine-grained PAT, **Contents: Read and write**, this repo only |

Full annotated reference: [`.env.example`](.env.example). R2 setup walkthrough: [`docs/cloudflare-r2-setup.md`](docs/cloudflare-r2-setup.md).

## API reference

| Endpoint | Method | Auth | Purpose |
| --- | --- | --- | --- |
| `/api/admin/login` | GET | — | Session status check |
| `/api/admin/login` | POST | password | Verify `ADMIN_PASSWORD`, set signed cookie |
| `/api/admin/logout` | POST | session | Clear session cookie |
| `/api/storage/presign` | POST | admin | 10-minute presigned R2 `PUT` URL + deterministic object key |
| `/api/storage/delete` | DELETE | admin | Remove a replaced PDF from R2 (path-validated) |
| `/api/curriculum` | GET | — | Live curriculum from GitHub + merged progress, local fallback |
| `/api/curriculum/book` | PATCH | admin | Commit book resource edits to `main` (single or batch) |
| `/api/progress` | GET / PATCH | PATCH: admin | Read / merge-sync `data/progress.json` on `study-data` |
| `/api/health` | GET | — (extended: admin) | Probe with configuration booleans *(Prompt 7)* |

All routes are `runtime = "nodejs"`, `dynamic = "force-dynamic"`, `Cache-Control: no-store`, and reject cross-origin mutations.

## Admin authentication model

Stateless and cookie-based — no session table, no server memory:

1. `POST /api/admin/login` validates the password (constant-time compare) and mints a payload `{ role, iat, exp, nonce }` signed with HMAC-SHA256 (`SESSION_SECRET`, Web Crypto).
2. The token is set as an `HttpOnly`, `SameSite=Lax`, `Secure`-in-production cookie (24 h TTL). The raw secret never leaves the server.
3. Every mutating route calls `requireAdminSession(request)`, which re-verifies signature, expiry, role and same-origin, returning a ready-made `401`/`403` response on failure.
4. Tampered cookies are rejected (signature check); cross-site requests are rejected before the password is even read.

## Design system

A scholarly, low-glare reading aesthetic built on CSS custom properties that switch with `data-theme` on `<html>`:

| Token | Light (parchment) | Sepia (manuscript) | Dark (low-glare) |
| --- | --- | --- | --- |
| Background | `#FAF8F3` | `#F3EAD8` | `#111715` |
| Primary (emerald) | `#143B2E` | deeper emerald | soft sage `#D7E8DD`-family |
| Accent (muted gold) | `#B68D40` | `#9C7530` | `#C9A85C` |

Typography: **Plus Jakarta Sans** for UI (Latin), **Amiri** for Arabic *mutūn* (RTL, line-height 1.9), and **Noto Nastaliq Urdu** for Urdu *Shuruhat* (RTL, line-height 2.35 so ascenders/descenders of Nastaliq never clip). `.font-arabic` / `.font-urdu` utilities set `unicode-bidi: isolate` for safe inline mixing. The theme is applied by a pre-hydration bootstrap script, so there is no flash of the wrong theme.

## Testing & verification

Every prompt ships with runnable verification, and the per-prompt reports are committed alongside the code:

- **`npm run typecheck`** — strict `tsc --noEmit` (0 errors required).
- **`npm run lint`** — ESLint with `next/core-web-vitals`.
- **`npm run build`** — production build; the route table must register all API routes as dynamic Node.js routes.
- **Unit tests** — server libraries compiled standalone and asserted (session sign/verify round-trips, tamper rejection, R2 key determinism, path-traversal rejection, presign URL shape, config error paths).
- **Runtime smoke tests** — a real `next start` server exercised end-to-end: login → signed cookie → guarded routes → validation failures → graceful `503`/`5xx` JSON paths with no internal leakage.

Current status: 25 + 33 + 15 + 13 + 15 + 9 unit checks, 19 + 15 + 14 + 20 + 32 + 22 + 47 runtime checks and 10 + 13 + 22 hydrated-DOM browser checks green, plus a real-repository engine verification (live syllabus read, branch auto-creation, progress commit and read-back) and an end-to-end pdf.js streaming check with a local PDF fixture. Reports: [`docs/PROMPT_1_VERIFICATION.md`](docs/PROMPT_1_VERIFICATION.md) · [`docs/PROMPT_2_VERIFICATION.md`](docs/PROMPT_2_VERIFICATION.md) · [`docs/PROMPT_3_VERIFICATION.md`](docs/PROMPT_3_VERIFICATION.md) · [`docs/PROMPT_4_VERIFICATION.md`](docs/PROMPT_4_VERIFICATION.md) · [`docs/PROMPT_5_VERIFICATION.md`](docs/PROMPT_5_VERIFICATION.md) · [`docs/PROMPT_6_VERIFICATION.md`](docs/PROMPT_6_VERIFICATION.md).

## Deployment

> **🟢 LIVE & FULLY CONFIGURED — https://three-year-dars-e-nizame-course.vercel.app/**
> Deployed 2026-12-24 (Vercel CLI, production). All 12 environment variables
> are set on Vercel Production; `/api/health` (signed in) reports
> `auth: true, github: true, r2: true, dataBranch: "study-data"`. Verified
> live the same day: admin login/session, R2 presign → browser `PUT` →
> public `r2.dev` streaming → delete (end-to-end, 11/11), GitHub progress
> read/write against the `study-data` branch, security headers/CSP and the
> 47-check Prompt 7 production smoke suite — all green.

Target platform is **Vercel** (import the GitHub repository; every push to `main` deploys). The pieces that need external setup:

1. **Cloudflare R2** — create the bucket, attach a public custom domain, paste the CORS policy JSON from [`docs/cloudflare-r2-setup.md`](docs/cloudflare-r2-setup.md), mint a scoped access key.
2. **GitHub PAT** — fine-grained token with *Contents: Read and write* on this repository, powering the curriculum CMS and progress sync.
3. **Vercel environment variables** — everything from the table above.

Prompt 7 of the series completes the deployment story: dynamic Content-Security-Policy, HSTS and other security headers, `vercel.json` (disabling rebuilds for `study-data` pushes), a health probe, and an end-to-end production QA checklist.

## Build roadmap

This repository is being built prompt-by-prompt against a seven-part master specification (followed by an advanced development series):

| # | Prompt | Scope | Status |
| --- | --- | --- | --- |
| 1 | Scaffold, schema & design system | Next.js 14 scaffold, strict curriculum schema, scholarly RTL-ready design system, app shell | ✅ Complete |
| 2 | Cloudflare R2 & presigned uploads | HMAC-SHA256 admin auth, R2 client, presigned PUT/DELETE APIs, R2 setup guide | ✅ Complete |
| 3 | GitHub-as-Backend engine | Curriculum CMS + progress sync over the GitHub REST API, branch auto-creation, conflict-safe merges | ✅ Complete |
| 4 | Dashboard, explorer & library | KPI strip, year/semester filters, book cards, `/library` sources + backup export | ✅ Complete |
| 5 | Dual PDF reader & lecture studio | `/study/[bookId]` split-pane reader (byte-range streaming), Dars player, Takrar notes | ✅ Complete |
| 6 | Admin book manager & uploader | `/admin` portal, direct-to-R2 dropzones with progress, bulk commit mode | ✅ Complete |
| 7 | Production deployment & QA | Security headers, health probe, `vercel.json`, end-to-end QA checklist | ✅ Complete |

## Documentation index

| Document | Contents |
| --- | --- |
| [`docs/PROMPT_1_VERIFICATION.md`](docs/PROMPT_1_VERIFICATION.md) | Prompt 1 implementation map + verification results |
| [`docs/PROMPT_2_VERIFICATION.md`](docs/PROMPT_2_VERIFICATION.md) | Prompt 2 implementation map + verification results |
| [`docs/PROMPT_3_VERIFICATION.md`](docs/PROMPT_3_VERIFICATION.md) | Prompt 3 implementation map + verification results |
| [`docs/PROMPT_4_VERIFICATION.md`](docs/PROMPT_4_VERIFICATION.md) | Prompt 4 implementation map + verification results |
| [`docs/PROMPT_5_VERIFICATION.md`](docs/PROMPT_5_VERIFICATION.md) | Prompt 5 implementation map + verification results |
| [`docs/PROMPT_6_VERIFICATION.md`](docs/PROMPT_6_VERIFICATION.md) | Prompt 6 implementation map + verification results |
| [`docs/PROMPT_7_VERIFICATION.md`](docs/PROMPT_7_VERIFICATION.md) | Prompt 7 implementation map + verification results |
| [`docs/PRODUCTION_GO_LIVE.md`](docs/PRODUCTION_GO_LIVE.md) | Runbook for updating the live Vercel deployment (env vars, publish, QA) |
| [`docs/cloudflare-r2-setup.md`](docs/cloudflare-r2-setup.md) | R2 bucket, custom domain, CORS JSON, scoped keys, streaming checks |
| [`docs/github-backend-setup.md`](docs/github-backend-setup.md) | Fine-grained PAT scoping, `study-data` branch contract, sync verification |
| [`.env.example`](.env.example) | Annotated environment variable reference |

## Data provenance

The curriculum dataset — all 35 books, semesters, authors, subject classifications, reference boards and recommended source libraries (Dawat-e-Islami Online Books Library, Kanz-ul-Madaris Board Library, Tanzeem-ul-Madaris Library, Dars-e-Nizami PDF Archive) — is carried over verbatim from the canonical Dars-e-Nizami syllabus data of the `AshfaqAIML/Darse-Nizam-e-Course` project (commit `f4e0cc0`). It is used here unmodified as the single source of truth; nothing was added or invented. Books without a resolvable PDF today carry `available: false` and will surface an "upload to R2" affordance in the admin UI rather than a placeholder link.
