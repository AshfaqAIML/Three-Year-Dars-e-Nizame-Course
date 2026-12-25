# Prompt 9 Verification — Complete Public Website, IA & Premium UX

> **Advanced Development Series — Prompt 9 implementation & verification.**
> Date: 2026-12-25. This run **restores and re-verifies the Prompt 9 work**
> after a sandbox rollback destroyed the original local commits (the
> original `bffa4c9`/`c9d8312` chain); the implementation was rebuilt from
> the session record and re-verified from scratch. Published to GitHub and
> production (with Prompt 10) on 2026-12-25 — see the live sweep in
> PROMPT_10_VERIFICATION.md.

---

## 1. What was built

### 1.1 Route restructure — three zones, zero broken URLs

| Zone | Routes | Chrome |
| --- | --- | --- |
| **Public website** | `/`, `/about`, `/programmes`, `/curriculum`, `/methodology`, `/library`, `/contact`, `/faq`, `/privacy`, `/terms` | new `SiteHeader` + `SiteFooter` (`components/site/`) |
| **Student workspace** | `/dashboard` (moved from `/`), `/study/[bookId]` (all 35 books) | existing `AppShell` (top bar, curriculum sidebar, search modal) |
| **Administration** | `/admin`, `/admin/login` | existing admin portal within the workspace shell |

- Route groups `app/(site)/` and `app/(workspace)/` own their chrome via
  group layouts; the root layout carries only fonts, theme bootstrap and
  the document shell.
- **Safe migration:** `middleware.ts` permanently redirects legacy dashboard
  deep links (`/?year=N&semester=N` → `/dashboard?year=N&semester=N`,
  HTTP 308, query preserved — the query-preservation bug was caught and fixed
  by the browser check in both runs).
- Every internal link retargeted: `TopBar` logo, `Sidebar` dashboard item +
  semester tree, `DashboardClient` year tabs, `StudyStudioClient` back link,
  admin login back link; `browser_check_prompt4.sh` retargeted to
  `/dashboard` and the new library headline.

### 1.2 The ten public pages

All static (SSG), rendered from the canonical curriculum JSON at build time:

- **Homepage** — Qur'anic calligraphy (20:114), Urdu-first hero
  (تین سالہ درسِ نظامی), programme statistics (3 years · 6 semesters · 35
  books · 16 h/week), Urdu introduction with translation, staggered
  curriculum-overview cards, the four-stage methodology, six featured
  classical books linking into the reader, library introduction with honest
  availability, a CSS-drawn dual-pane workspace mock, and an FAQ teaser.
- **About** (mission, philosophy, approach, verified board alignments with a
  non-affiliation note), **Programmes** (stages, subjects, objectives,
  honest entry requirements), **Curriculum** (all 35 books, year anchors),
  **Library** (public redesign: catalogue with per-book resource badges,
  verified sources, study balance, weekly schedule, backups),
  **Methodology** (Matn/Sharh/Dars/Takrar + weekly cycle), **Contact** (the
  public repository as the verifiable channel — no fabricated email),
  **FAQ** (ten grounded answers), **Privacy** (written against actual
  behaviour), **Terms** (study aid, not scholarly authority).

Editorial design throughout: asymmetric sections, staggered cards,
typography as identity, zero stock imagery or decorative pattern fill.

### 1.3 TD-02 closed — Takrar notes are private

`redactProgressNotes` / `redactCurriculumNotes` (`lib/curriculum.ts`) empty
every book's `notes` field. `GET /api/curriculum` and `GET /api/progress`
return the redacted variant **unless** the request carries a valid
administrator session; responses remain `Cache-Control: private`.

---

## 2. Verification results (executed 2026-12-25, local production build)

| Check | Result |
| --- | --- |
| `tsc --noEmit` (strict) | ✅ clean |
| `next lint` | ✅ no warnings or errors |
| Unit suites p2–p7 + p9 | ✅ 25+33+15+13+15+9+12 = **122/122** |
| Production build | ✅ 51 pages; 10 public pages + `/dashboard` static; 35 study pages SSG; middleware 26.5 kB |
| **Browser check p9** | ✅ **30/30** — every public page, curriculum & library linking all 35 books, workspace intact, 308 redirect with query preserved, both anonymous API reads note-free, security headers |
| Browser check p4 (regression) | ✅ 10/10 |
| Browser check p5 (regression) | ✅ 13/13 — reader, tabs, notes autosave, lecture tab unchanged |
| Browser check p6 (regression, authenticated) | ✅ 22/22 — login, drawer, dropzones, bulk modal, sign-out |
| **Live TD-02 differential** (real GitHub backend) | ✅ admin seeded an Urdu note (commit `63f517be`) → anonymous `/api/progress` **and** `/api/curriculum` returned `notes: ""` → admin session read the note in full → cleanup commit `ea1640b5` |

The local server ran with a git-ignored `.env.local` mirroring the
production backend (deleted after verification; regeneration steps are in
this document's run notes).

### Acceptance criteria

- **A first-time visitor understands the site and reaches the curriculum
  without logging in** ✅ — homepage explains and links; all ten pages and
  every book's study page open anonymously.
- **All existing LMS functions keep working** ✅ — 122 unit checks, 45
  regression browser checks and the live API differential all pass; only
  the dashboard's URL changed, behind a parameter-preserving permanent
  redirect.

## 3. Recovery note (this run)

The sandbox rolled back to a pre-Prompt-2 snapshot between sessions. The
project was restored from `dars-e-nizami-lms-publish.zip` (full git history
through Prompt 7, commit `4560a14`), Prompt 9 was rebuilt and re-verified
end-to-end, and the Prompt 8 audit register was reconstructed compactly in
`docs/MASTER_REPOSITORY_AUDIT.md`. To protect against future rollbacks,
each prompt now also produces a zip snapshot under `download/`.
