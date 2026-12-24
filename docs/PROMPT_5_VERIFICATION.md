# Prompt 5 — Implementation & Verification Report

**Scope:** Side-by-side dual PDF reader (`/study/[bookId]`) with byte-range PDF
streaming, YouTube *Dars* player, and RTL/LTR *Takrar* notes, per the original
seven-part specification (`three_year_dars_e_nizami_lms_complete_7_part_prompts.md`,
Prompt 5).

**Build date:** 2026-12-23 · Continues the build from Prompts 1–4, following the
proven design of the canonical `AshfaqAIML/Darse-Nizam-e-Course` repository
(same component contracts and streaming flags), adapted to this build's helpers
(`flattenBooks`, `loadCurriculum`, `year_stage` flattened field, `gold` accent
token, card idiom, `max-w-content` dashboard vs. `max-w-[1600px]` reader).

> **Session note:** the sandbox was recycled mid-project; the workspace was
> restored by re-cloning the public GitHub repository (all Prompt 1–4 commits
> intact, HEAD `9066e83`) and reinstalling dependencies. The GitHub PAT used
> for earlier pushes was scrubbed from the uploaded documents by secret
> scanning and is no longer valid, so this commit is prepared locally and
> needs a fresh PAT (or a manual push) to reach `origin/main`.

## What was implemented

| Requirement | Implementation |
| --- | --- |
| PDF.js worker setup | `pdfjs-dist@4.10.38` (satisfies spec `^4.8.69`) + `scripts/copy-pdf-worker.mjs` wired as `prebuild`; worker served same-origin from `public/pdf.worker.min.mjs` (1.38 MB, verified 200 + `application/javascript`) |
| Range-streaming pane (`components/reader/PdfPane.tsx`) | `getDocument({ url, rangeChunkSize: 262144, disableAutoFetch: true, disableStream: false, disableRange: false, isEvalSupported: false, cMapPacked: true })`; lazy `import("pdfjs-dist")` so pdf.js is a separate client chunk |
| Pane controls | Prev/Next + direct page jump (form submit + blur), Fit Width + zoom in/out (0.5–3.0, 0.2 steps, live %-label), 90° rotation, Fullscreen API toggle with `fullscreenchange` tracking, per-pane Normal / Sepia / Night filters (`sepia-[0.38]`, `invert-[0.92] hue-rotate-180`), open-in-new-tab |
| 8 GB / mobile memory discipline | In-flight `RenderTask.cancel()`, `page.cleanup()` after every draw, debounced `ResizeObserver` (180 ms, ≥4 px threshold), DPR capped at 2×, canvas area capped at 4,000,000 px with a derived scale clamp, canvas zeroed and documents destroyed on unmount |
| Graceful fallbacks | Missing-PDF card: "Upload PDF to R2 (Admin)" deep link `/admin?bookId=…&asset=matn|sharh` + up to four verified library chips; stream-error card with Retry (`reloadNonce`), direct link, and R2 CORS guidance (`GET`/`HEAD`, `Accept-Ranges`, `Content-Range`) |
| Split-pane studio (`app/study/[bookId]/page.tsx`, `components/reader/StudyStudioClient.tsx`) | `generateStaticParams()` prerenders all 35 book routes; `generateMetadata` per book ("— Study Reader" title template); RTL-natural desktop layout — Arabic *Matn* on the RIGHT, Urdu *Sharh* on the LEFT under `dir="ltr"` drag coordinates; keyboard- (Arrow ±5%, double-click reset) and pointer-draggable separator clamped 25%–75% with ARIA `role="separator"`; collapses to a Matn/Sharh tab switcher below `lg`; Sharh-Only / Split / Matn-Only layout modes |
| Progress wiring | *Matn* page restored from `useStudyStore` (and refreshed once post-hydration to avoid feedback loops); *Sharh* page persisted to `localStorage` (`dars-sharh-page-<bookId>`); every *Matn* page turn updates `current_page`, `percent_complete`, `status` (auto `not_started → in_progress`) and `last_studied_at`, flowing into the 1.5 s-debounced GitHub sync from Prompt 3; live syllabus refresh from `GET /api/curriculum` picks up newly uploaded R2 PDFs |
| Drawer (`components/reader/DarsNotesDrawer.tsx`) | Side or Bottom dock, three tabs — **Lectures** (strict `youtube-nocookie.com/embed` iframes via `lib/youtube.ts`, playlist selector, completed-lessons counter with ± controls and progress bar), **Takrar Notes** (Markdown editor: LTR/RTL toggle, script selector English / Arabic Amiri / Urdu Nastaliq, quick-insert chips `تركيب` / `مسئلہ` / `Key Takeaway`, XSS-safe Write/Preview via pure React elements — no `innerHTML` — and 500 ms debounced auto-save into `useStudyStore`), **Book Info** (full metadata grid, direct Matn/Sharh/past-papers links, recommended libraries, admin shortcut) |
| `lib/youtube.ts` | Strict parser: allowed-host allowlist (youtube.com / m. / music. / youtu.be / youtube-nocookie.com), 11-char video-ID and playlist-ID validation, watch / playlist / shorts / live / embed / videoseries forms, `t=`/`start=` timestamps including `1h2m30s`, hardened embed params (`rel=0`, `modestbranding=1`); anything else returns `null` so iframes never load untrusted origins |

## Verification results (all green)

| Check | Result |
| --- | --- |
| `npm run typecheck` (`strict` + `noUncheckedIndexedAccess`) | 0 errors |
| `npm run lint` | No warnings or errors |
| `npm run build` | Production build OK — 40 pages incl. all 35 `/study/[bookId]` static routes (15.1 kB / 115 kB first load); pdf.js in a separate lazy chunk |
| Unit tests (`npm run test:prompt5`) | **13 / 13** — YouTube parser: all URL forms, timestamps, playlist handling, host/ID rejections, strict nocookie embed output, syllabus lecture fixtures safe |
| Runtime smoke (`node scripts/smoke_test_prompt5.mjs`) | **32 / 32** — 4 sample books + first/last book render (skeleton + full payload + metadata), 404 for unknown IDs, all `?pane=`/`?tab=` variants, lecture fixture in payload, worker served (200, JS, full 1.37 MB), page client chunk contains the worker wiring, API + dashboard regressions |
| Hydrated-DOM browser check (`bash scripts/browser_check_prompt5.sh`) | **13 / 13** — h1 book title, both missing-PDF fallbacks, admin deep links, library chips, 3 layout modes, status select, notes textarea + script controls + Auto-saved settle, lecture tab fixture, book-info admin shortcut, next-book link, notes persist across reload |
| Regressions | Prompt 2 unit 25/25 · Prompt 3 unit 33/33 · Prompt 4 unit 15/15 · Prompt 4 smoke 20/20 |

### Extra: real PDF streaming end-to-end (temporary local fixture)

Because the canonical syllabus ships with no uploaded PDFs, the full pdf.js
pipeline was additionally exercised with a generated 3-page local fixture
(`/test-pdf/sample-matn.pdf`, 2.8 KB) temporarily wired to book
`y1-s1-sarf-nisab`'s Matn (then reverted; `git status` clean on the data):

- same-origin pdf.js worker + canvas rendered page 1 (real box coordinates);
- page navigation 1 → 2 → 3 with live `/ 3` indicator and disabled Prev on page 1;
- after reload the Matn pane **restored to page 3** from `useStudyStore`
  (localStorage → hydrate → `initialPage`), proving the page-turn → store →
  restore loop;
- Takrar notes written pre-reload were still present after reload;
- layout switching (Matn Only) hid the Sharh pane as designed.

Reproduce manually: generate any small PDF into `public/`, set one book's
`arabic_matn_pdf.external_url` to that path (`available: true`, `pages` set),
rebuild, and open `/study/<bookId>`.

## Notes & decisions

- **Static prerender + client studio:** the studio client reads `?pane=` / `?tab=`
  via `useSearchParams()`, so the server ships the Suspense skeleton + full RSC
  payload and the reader renders after hydration (same pattern as the Prompt 4
  dashboard, matching the canonical build). curl-level tests assert the shell
  and payload; the hydrated UI is covered by the committed headless-browser
  script.
- **`next start` snapshots `public/`:** the worker/PDF assets are copied before
  the server boots (the `prebuild` script handles this automatically).
- **Drawer tabs vs. spec:** the spec's "Side or Bottom dock with 3 tabs" is
  implemented exactly (Lectures / Takrar Notes / Book Info & Past Papers).

## Next

Prompt 6 — admin book manager & direct Cloudflare R2 uploader (`/admin` portal,
PDF dropzones with progress, bulk commit mode).
