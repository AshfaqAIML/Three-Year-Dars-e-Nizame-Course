# Prompt 4 — Implementation & Verification Report

**Scope:** Main curriculum dashboard (`/`) and Scholarly Library & Backup Center
(`/library`), per the original seven-part specification
(`three_year_dars_e_nizami_lms_complete_7_part_prompts.md`, Prompt 4).

**Build date:** 2026-12-23 · Continues the fresh build from Prompts 1–3. The
implementation follows the proven design of the canonical
`AshfaqAIML/Darse-Nizam-e-Course` repository (same component contracts and data
flow), adapted to this build's helpers (`flattenBooks`, `loadCurriculum`,
`year_stage`, `gold` accent token, card idiom instead of `surface-card`).

## What was implemented

| Requirement | Implementation |
| --- | --- |
| `KpiOverviewStrip.tsx` | Four live cards: 3-year weighted completion (with active/revision/queued breakdown), Active Study Queue (last-studied book, page position, Resume/Start Reading CTA), PDF Library Readiness (Matn/Sharh progress bars, lectures count), Fann vs. Maqsad study ratio (per-year switch chips) |
| `DashboardClient.tsx` | Interactive explorer: segmented Year tabs (All / 1 / 2 / 3 with stage hints, URL-synced via `?year=`), instant search (English, Arabic script, author, focus, subject), semester/subject/status/availability filter selects, mobile filter drawer, results summary + clear-filters, empty state with reset, books grouped by semester with completed counts |
| Live syllabus + progress | Client hydrates from the SSR snapshot, then refreshes `GET /api/curriculum` (accepts GitHub source when configured, silently keeps the local snapshot otherwise); all stats flow through `computeCurriculumSummary(curriculum, progressByBook)` so KPIs reflect `useStudyStore` (localStorage/GitHub-synced) overrides |
| `BookCard.tsx` | English title, RTL Arabic title (`.font-arabic`), Urdu *Sharh* line (`.font-urdu`), order badge, subject badge, Dars stage, role label, author, focus, status `<select>` wired to `updateBookProgress` (with completed→100 / not-started→0 logic), page/percent readout, progress bar, Matn/Sharh/Dars-lecture resource badges deep-linking to `/study/[bookId]?pane=…`, "Find Free PDF" fallback (verified library links from `recommended_sources`) and "Upload in Admin" (`/admin?bookId=…`) when a PDF is missing |
| `app/page.tsx` | Server component loading the bundled syllabus into `DashboardClient` behind `<Suspense>` (skeleton fallback — the `useSearchParams()` CSR bailout keeps prerendering safe) |
| `app/library/page.tsx` | Server-rendered: `sources_directory` grid with per-source usage counts and safe http(s) links only, 3-Year Fann vs. Maqsad progression cards, the 15–18 hr/week six-day + Day 7 *Takrar* schedule guide (Block 1 / Block 2 / tip per day), plus the backup export card |
| `BackupExportCard.tsx` | One-click exports: raw syllabus JSON (fresh `?fresh=1` fetch, falls back to bundled), full backup (syllabus merged with local progress via the client-safe `mergeProgressIntoCurriculum`), `progress.json` only (schema envelope), and clipboard copy — with tracked/notes counters and status messages |
| Shared helpers | `lib/utils.ts` (`cn`, `clampPercentage`, `formatOrderBadge`), `lib/sources.ts` (`isSafeHttpUrl`, `getUrlHostname`, `resolveBookSources`, `WEEKLY_STUDY_SCHEDULE`), `lib/github-merge-client.ts` (client-safe merge), `computeCurriculumSummary` + `CurriculumSummary`/`YearSummaryItem` types in `lib/curriculum.ts` / `types/curriculum.ts` |

Sidebar `/library` and `/admin` quick links from Prompt 1 now resolve to real
routes (`/admin` itself arrives with Prompt 6, matching the spec's sequencing).

## Verification results (all green)

| Check | Result |
| --- | --- |
| `npm run typecheck` (`strict` + `noUncheckedIndexedAccess`) | 0 errors |
| `npm run lint` | No warnings or errors |
| `npm run build` | Production build OK — `/` dynamic (Suspense CSR bailout), `/library` static prerender (4.38 kB), all 8 API routes intact |
| Unit tests (`npm run test:prompt4`) | **15 / 15** — see breakdown below |
| Runtime smoke (`node scripts/smoke_test_prompt4.mjs`) | **20 / 20** |
| Hydrated-DOM browser check (`bash scripts/browser_check_prompt4.sh`) | **10 / 10** (agent-browser / headless Chromium) |
| Regressions | Prompt 2 unit 25/25 · Prompt 3 unit 33/33 still green |

### Unit test coverage (15 checks)

- **`lib/utils.ts` (3):** `cn` truthy-joins, `clampPercentage` boundaries
  (NaN/negative/overflow/rounding), `formatOrderBadge` zero-padding.
- **`computeCurriculumSummary` (4):** shape (3 years · 6 semesters · 13+13+9
  books · per-year study ratios summing to 100), defaults match bundled
  progress, live overrides apply **immutably** (input JSON unchanged, weighted
  progress rises), year stats carry fann/maqsad ratios for the KPI strip.
- **`lib/sources.ts` (6):** safe-URL guard rejects `javascript:` schemes,
  hostname stripping, source resolution by name/id, unsafe filtering, fallback
  behaviour, real syllabus `recommended_sources` resolve to real verified
  libraries, WEEKLY_STUDY_SCHEDULE is the 6 + 1 Takrar cadence.
- **`lib/github-merge-client.ts` (2):** empty map returns the same reference;
  single-book override merged immutably.

### Runtime & browser coverage

- **Smoke (20):** dashboard SSR shell + skeleton + 35-book serialized payload;
  `?year=` dynamic route; `/library` fully asserted (heading, all 4 source
  libraries + links, fann/maqsad strip, Day 7 Takrar schedule with 7× Block 1/2,
  all 4 backup actions, back-link, metadata title template); Prompt 3 API
  regression.
- **Browser (10):** four KPI cards, four year tabs, **35 status selectors**,
  176 `/study/` links, 37 `/admin` affordances, search input, 39 progress bars,
  filter selects, dashboard and library `<h1>` texts after real hydration.

## Notes & decisions

- **Client-rendered dashboard:** `DashboardClient` calls `useSearchParams()`,
  so Next.js serves the Suspense skeleton at SSR and renders the explorer after
  hydration (identical to the canonical build). Curl-level tests therefore
  assert the shell + payload, and the hydrated UI is verified with the
  headless-browser script (committed as `scripts/browser_check_prompt4.sh`).
- **Stats naming:** kept this build's `CompletionStats` field names
  (`completed`, `matnReady`, `weightedProgressPct`…) and added
  `computeCurriculumSummary` rather than renaming Prompt 1 helpers, so existing
  AppShell/Sidebar consumers stay untouched.
- **Backup fidelity:** the full-backup export merges the *live* curriculum
  (`?fresh=1`, so admin edits on `main` are included) with the store's local
  progress — the exact file shape `data/progress.json` uses on `study-data`.

## Next

Prompt 5 — side-by-side dual PDF reader (`/study/[bookId]`, *Matn* + *Sharh*
split panes with byte-range streaming) and lecture studio.
