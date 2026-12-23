# Three-Year Dars-e-Nizami LMS

A study platform for the three-year, six-semester, 35-book Dars-e-Nizami
curriculum (Ahl-e-Sunnat wal-Jama'at, Hanafi Fiqh / Maturidi Aqeedah), built
around paired Arabic *Matn* and Urdu *Sharh* reading, Dars lectures, and
Takrar (revision) notes.

## Stack

- Next.js 14 (App Router) · React 18 · TypeScript 5.7+ (`strict`,
  `noUncheckedIndexedAccess`)
- Tailwind CSS 3.4 · Zustand 5 · lucide-react
- Deployment target: Vercel (Node.js runtime), Cloudflare R2 for PDFs,
  GitHub as the content backend (later prompts in the series)

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

Other scripts: `npm run build` (production build), `npm run start`,
`npm run lint`, `npm run typecheck`.

## Structure (Prompt 1 stage)

```
data/dars_e_nizami_curriculum.json   canonical syllabus (35 books, 6 semesters)
types/curriculum.ts                  strict schema + derived types
lib/curriculum.ts                    load, flatten, lookup, completion statistics
app/layout.tsx                       fonts, theme bootstrap, app shell
app/globals.css                      light / sepia / dark scholarly themes
app/page.tsx                         curriculum overview dashboard
store/useUiStore.ts                  theme, sidebar, search state (Zustand)
components/layout/                   AppShell, TopBar, Sidebar, SearchModal
```

## Prompt series status

This repository is being built prompt-by-prompt against the master
specification. Completed: **Prompt 1 — scaffold, schema and design system.**
Next: Prompt 2 (Cloudflare R2 integration), Prompt 3 (GitHub-as-backend),
Prompt 4 (dashboard and library), Prompt 5 (dual PDF reader), Prompt 6
(admin book manager), Prompt 7 (deployment and QA), then the Advanced
Development series 8–18.
