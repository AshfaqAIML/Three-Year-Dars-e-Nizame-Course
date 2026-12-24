# Prompt 3 — Implementation & Verification Report

**Scope:** GitHub-as-Backend engine (curriculum CMS & progress sync), per the
original seven-part specification (`three_year_dars_e_nizami_lms_complete_7_part_prompts.md`,
Prompt 3).

**Build date:** 2026-12-23 · Continues the fresh build from Prompts 1–2. The
implementation is aligned with the proven design of the canonical
`AshfaqAIML/Darse-Nizam-e-Course` repository (same Contents-API contracts, same
SHA-conflict strategy, same progress file format) so the two codebases stay
compatible, with small adaptations to this build's helpers
(`loadCurriculum()` instead of `getCurriculumData()`, design tokens, no `cn()`).

## What was implemented

| Requirement | Implementation |
| --- | --- |
| UTF-8-safe Base64 (`TextEncoder`/`TextDecoder`, never `btoa(text)`) | `lib/github.ts` — `encodeUtf8ToBase64` (chunked for large payloads) + `decodeBase64ToUtf8` (whitespace-sanitizing) |
| `getFileFromGitHub` / `putFileToGitHub` with SHA-based optimistic concurrency | `getRepoJsonFile` / `getRepoJsonFileOrNull` / `updateRepoJsonFile` — PUT carries the blob SHA; `409` (or first-write `422`) triggers exactly one re-fetch → `mergeOnConflict(latest)` → retry with the fresh SHA |
| Automatic branch creation for `GITHUB_DATA_BRANCH` | `ensureBranchExists` — creates `refs/heads/<dataBranch>` from `main` HEAD on first write; concurrent creation (`422`) is tolerated; wired into `updateRepoJsonFile`'s 404 branch-missing path |
| `GET /api/curriculum` — live syllabus from GitHub, clean local fallback | Reads `data/dars_e_nizami_curriculum.json` from `main` (60 s edge cache, `?fresh=1` bypass) + merges progress from `data/progress.json`; unconfigured → `source: "local"`, GitHub unreachable → `source: "local_fallback"` + warning (both HTTP 200) |
| `PATCH /api/curriculum/book` (admin) — updates `resources`, `sharh_title`, `lectures`; commits to `main` | `app/api/curriculum/book/route.ts` — strict per-field validation (URL protocol guard against `javascript:` XSS, traversal-safe file paths, lecture normalization); immutable tree patch; actionable error hints for 401/403/404; single-book and batch (`updates[]`, consumed by Prompt 6's bulk mode) in one consolidated commit |
| `GET` / `PATCH /api/progress` — read & merge `data/progress.json` on `study-data` (PATCH admin-protected) | `app/api/progress/route.ts` — flat or nested payload shapes, batch up to 50 books, per-field clamps; conflict-safe re-apply via `mergeOnConflict`; returns updated progress map + commit SHA |
| `store/useStudyStore.ts` — instant localStorage persistence, 1.5 s debounced `PATCH /api/progress`, conflict-safe `last_studied_at` merging | Zustand store with pending-queue bookkeeping, online/offline/visibility listeners, `keepalive` flush on tab hide, 401 → Local Only + sign-in hint, 503 → "not configured", in-flight re-edit preservation |
| `components/ui/SyncStatusBadge.tsx` in the TopBar | Live badge with the four spec states — **Synced · Saving… · Local Only · Sync Error** (`aria-live`, tooltip with last-synced time or error), auto-hydrating via `autoInit` on the TopBar instance |
| Docs & configuration | `docs/github-backend-setup.md` (PAT scoping, branch contract, rate limits, verification curl), `.env.example` GitHub section enabled, `package.json` `test:prompt3` scripts |

All routes export `runtime = "nodejs"` + `dynamic = "force-dynamic"` with
`Cache-Control: no-store` (except the intentional short-lived private cache on
`GET /api/curriculum`). Zero `any` types; `noUncheckedIndexedAccess` honored.

## Verification results (all green)

| Check | Result |
| --- | --- |
| `npm run typecheck` (`strict` + `noUncheckedIndexedAccess`) | 0 errors |
| `npm run lint` | No warnings or errors |
| `npm run build` | Production build OK — `/`, `/api/curriculum`, `/api/curriculum/book`, `/api/progress` + the five Prompt 1–2 routes all registered |
| Unit tests (`npm run test:prompt3`) | **33 / 33** — see breakdown below |
| Runtime smoke, server without GitHub env | **15 / 15** (`scripts/smoke_test_prompt3.mjs`) |
| Runtime smoke, server with invalid GitHub credentials | **14 / 14** (graceful degradation, no crash, no token leak) |
| **Real-repo engine verification** | PASSED — see below |

### Unit test coverage (33 checks)

- **Base64 engine (5):** ASCII/Arabic/Nastaliq round-trips, 42 kB chunked
  multi-byte payload, whitespace-sanitized decode.
- **Configuration (5):** env parsing, defaults (`branch=main`,
  `dataBranch→branch`), missing-variable listing, invalid owner / `..` branch
  rejection, `isGitHubConfigured` toggle.
- **Progress normalization & merge (4):** envelope format, legacy flat format,
  garbage degradation, immutable curriculum merge (original tree untouched).
- **REST engine with stubbed GitHub API (9):** contents GET (base64 JSON with
  Arabic), 404 → `GitHubApiError`, `OrNull` semantics, PUT body contract
  (branch/sha/message/UTF-8 content), **409 → mergeOnConflict → retry with
  fresh SHA**, **branch auto-creation from `main` HEAD**, concurrent-creation
  422 tolerance, no-op when branch exists, 403 propagation.
- **Client sync store (10):** initial state, hydrate from localStorage,
  zero-latency optimistic update, **debounced 1.5 s PATCH → Saved transition**,
  401 → Local Only, 503 → not configured, offline queueing, **reconnect flush**,
  `getBookProgress` fallback chain, the four spec status labels.

### Real-repository verification

Run against `AshfaqAIML/Three-Year-Dars-e-Nizame-Course` with a real scoped PAT
(`scripts/real_repo_check_prompt3.mjs`, temporary data branch, cleaned up after):

1. `GET /api/curriculum` → `source: "github"`, `branch: "main"`, all **35
   books** decoded from the live repository contents (base64 → UTF-8 → JSON).
2. `PATCH /api/progress` → HTTP 200, `saved: true`, **branch
   `smoke-p3-real-test` auto-created from `main` HEAD**, real commit
   `47613860bf44fd3eee16b8a7dbcc98962ca4413d` writing `data/progress.json`.
3. `GET /api/progress` → the written entry returned intact
   (`current_page: 7`, notes preserved).
4. Cleanup: temporary branch deleted via the API (HTTP 204); repository left
   with `main` only — `study-data` remains untouched for real usage.

## Notes & decisions

- **Batch `updates[]` support included now:** the spec introduces batch commits
  in Prompt 6 ("extend PATCH /api/curriculum/book to accept `updates[]`"). The
  proven validator already supports both single and batch shapes; shipping it
  now keeps the route contract stable and lets Prompt 6's bulk uploader call it
  unchanged.
- **`GITHUB_DATA_BRANCH` defaults to `GITHUB_BRANCH`** when unset (matching the
  canonical behaviour); production should set `study-data` explicitly, as
  documented in `.env.example` and `docs/github-backend-setup.md`.
- **Error responses never leak internals:** GitHub messages are trimmed to 240
  chars, tokens are never echoed, and 401/403/404 responses carry actionable
  hints (expired PAT / missing Contents permission / wrong repo+branch).
- **Curriculum cache discipline:** normal reads use
  `private, max-age=30, stale-while-revalidate=60`; every fallback path is
  `no-store`. Verified by the smoke tests' header assertions.

## Next

Prompt 4 — main curriculum dashboard, explorer & `/library` (KPI overview strip,
interactive year/semester filtering, book cards with resource badges, backup
export center).
