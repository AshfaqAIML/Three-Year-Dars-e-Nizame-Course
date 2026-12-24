# Prompt 1 — Implementation & Verification Report

**Scope:** Project scaffold, strict schema types, and scholarly design system,
per the original seven-part specification (`three_year_dars_e_nizami_lms_complete_7_part_prompts.md`, Prompt 1).

**Build date:** 2026-12-23 · **Fresh build** (explicit user instruction: "start from prompt 1"),
reusing the canonical curriculum data verbatim from `AshfaqAIML/Darse-Nizam-e-Course@main`
(`data/dars_e_nizami_curriculum.json`, commit `f4e0cc0`). No books, titles, or
references were fabricated.

## What was implemented

| Requirement | Implementation |
| --- | --- |
| Next.js 14 + React 18 + TS 5.7+ + Tailwind 3.4 + Zustand + lucide-react | `package.json` (Prompt 1 scope only — `pdfjs-dist`, AWS SDK arrive with Prompts 5 / 2) |
| `reactStrictMode`, `images.unoptimized`, webpack `canvas` alias | `next.config.mjs` |
| `strict: true`, `noUncheckedIndexedAccess: true` | `tsconfig.json` |
| Strict schema matching the curriculum JSON | `types/curriculum.ts` (raw snake_case data types + camelCase derived types) |
| Load, flatten, lookup, weighted stats (semester / year / overall) | `lib/curriculum.ts` + `validateCurriculum()` structural validation |
| Fonts: Plus Jakarta Sans (UI), Amiri (Arabic), Noto Nastaliq Urdu (Urdu) | `app/layout.tsx` via `next/font/google` CSS variables |
| `data-theme="light" \| "sepia" \| "dark"` on `<html>` | `app/globals.css` tokens + pre-hydration bootstrap script (no theme flash) |
| `.font-arabic` / `.font-urdu` utilities, RTL, Nastaliq-safe line-height | `app/globals.css` (line-height 1.9 / 2.35, `unicode-bidi: isolate`) |
| UI state | `store/useUiStore.ts` (theme, sidebar drawer, search modal) |
| App shell | `components/layout/AppShell.tsx` |
| TopBar: theme switcher, live overall progress, search trigger | `components/layout/TopBar.tsx` |
| Sidebar: year/semester nav + Dashboard / Library / Admin links | `components/layout/Sidebar.tsx` (`useSearchParams` wrapped in `<Suspense>`) |
| SearchModal: Ctrl+K / Cmd+K instant search | `components/layout/SearchModal.tsx` (English title, Arabic title, subject, author; arrow-key + Enter navigation; match highlighting) |
| Home route | `app/page.tsx` — server-rendered curriculum overview (hero, KPIs, year/semester filter via `?year=&semester=`, 35 book cards) |

## Verification (all checks actually run)

| Check | Result |
| --- | --- |
| `tsc --noEmit` (strict + noUncheckedIndexedAccess) | ✅ pass, 0 errors |
| `next lint` (eslint-config-next) | ✅ no warnings or errors |
| `next build` (production) | ✅ compiled; routes: `/` (dynamic, searchParams-driven), `/_not-found` (static); first-load JS 96.1 kB |
| Logic tests (`scripts/test_lib_curriculum.cjs` in the build sandbox) | ✅ 14/14 — validation, flatten order, lookup, semester filter, weighted stats math (injected progress), clamping, year/semester nesting, `resolvePdfUrl` precedence, search index, nav tree |
| Requirements coverage audit | ✅ 72/72 requirements satisfied |
| Browser smoke test (production `next start`) | ✅ HTTP 200; 35 book anchors; body bg `#FAF8F3`; Amiri applied with `dir=rtl`; Nastaliq line-height ≈ 2.35; theme switch to sepia → `#F3EAD8` + persisted to `localStorage("dars-theme")`; Ctrl+K opens modal with focused input; "nahw" → 4 results; Arabic query "صرف" → correct book; Enter → `/?year=1&semester=1#book-y1-s1-sarf-nisab`; 375 px viewport — no horizontal overflow, drawer opens with 6 semester links + 3 quick links |

## Recorded discrepancies (spec wording vs. canonical data/implementation)

The Advanced Development series (Prompt 8) explicitly asks to resolve these; they
are recorded here because Prompt 1 touches them directly:

1. **Resource slot names.** The original prompt says `resources.matn_pdf` / `sharh_pdf`;
   the canonical JSON (and this implementation) uses `arabic_matn_pdf` / `urdu_sharh_pdf`.
   The actual names are kept — the schema must match the real data.
2. **`total_pages`.** The original prompt lists `progress.total_pages`; the canonical
   JSON has no such field — it stores `percent_complete` per book and `pages` per PDF
   asset (filled at upload time in Prompt 6). Weighted statistics therefore use the
   mean of effective per-book percent (a completed book counts as 100).
3. **Status enum.** The data defines four states (`not_started`, `in_progress`,
   `revision`, `completed`), not three.
4. **Hierarchy shape.** The original prompt implies flat `years` / `semesters` /
   `books` arrays; the canonical JSON nests `years[].semesters[].books[]`.
   `lib/curriculum.ts` flattens on load.
5. **Theme persistence key** stays `dars-theme` (same key as the existing deployed
   build), so a returning learner's saved theme carries over.

## Known gaps (deliberate — later prompts)

- `/library` and `/admin` sidebar links currently 404 — those routes arrive with
  Prompts 4 and 6.
- Book cards are inert (no deep links) — the interactive `BookCard` and
  `/study/[bookId]` reader are Prompts 4 and 5.
- All 35 books are `not_started` with no PDFs/lectures uploaded — resource
  management is Prompts 2 and 6; the curriculum JSON is the seed state.
- Search matches raw substrings (no diacritic normalization) — Unicode-aware
  normalization is scheduled for the Advanced series (Prompt 16).
