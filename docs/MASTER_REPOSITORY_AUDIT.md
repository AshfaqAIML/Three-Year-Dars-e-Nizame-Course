# Master Repository Audit — Dars-e-Nizami LMS

> **Architecture review & development blueprint.** Originally authored as the
> Prompt 8 deliverable (commit `bffa4c9`); that commit was lost in a sandbox
> rollback and this document is the reconstructed, updated register — now
> audited against the **Prompt 9 state** (public website + three-zone IA).
> Date: 2026-12-25.

---

## 1. Verified architecture (as built)

| Layer | Implementation | Verified by |
| --- | --- | --- |
| Framework | Next.js 14 App Router, strict TypeScript, Tailwind design tokens, three reading themes | build + tsc strict |
| Data | `data/dars_e_nizami_curriculum.json` (bundled SSG source of truth) + GitHub CMS (`main` branch) as live override + `study-data` branch for progress | unit suites p3, live API differential |
| Storage | Cloudflare R2 via presigned PUT (keys `books/<id>/matn.pdf`, `sharh.pdf`, `past_papers/…`), direct public GET URLs | E2E live test (Prompt 2) |
| Auth | Single administrator, `ADMIN_PASSWORD` env, HMAC-signed `dars_admin_session` HTTP-only cookie (24 h) | unit suite p2, browser check p6 |
| Progress | localStorage-first (`dars-study-progress-v1`), admin-only sync to `study-data`, server returns redacted notes to anonymous readers (TD-02 fixed) | unit suite p9 + live differential |
| Deployment | Vercel, **GitHub-connected** — pushing `main` auto-deploys; production live on Prompt 10 (`d6af5eb`, published 2026-12-25) | vercel.json, live sweep |

### 1.1 Route & API inventory (post Prompt 9)

| Route | Zone | Notes |
| --- | --- | --- |
| `/` | Public | editorial homepage (Urdu-first hero, programme, methodology, featured books, library intro, workspace preview, FAQ teaser) |
| `/about`, `/programmes`, `/curriculum`, `/methodology`, `/library`, `/contact`, `/faq`, `/privacy`, `/terms` | Public | all SSG from the curriculum JSON |
| `/dashboard` | Workspace | former `/` LMS dashboard; `/?year=N&semester=N` deep links 308-redirect with query preserved (middleware) |
| `/study/[bookId]` | Workspace | SSG for all 35 books — unchanged URLs |
| `/admin`, `/admin/login` | Admin | client-gated page; server-gated mutations |
| `GET /api/curriculum`, `GET /api/progress`, `GET /api/health` | Public reads | Takrar notes redacted unless admin session (TD-02) |
| `POST /api/admin/login`, `POST /api/admin/logout` | Auth | public POST, same-origin |
| `PATCH /api/curriculum/book`, `PATCH /api/progress`, `POST /api/storage/presign`, `DELETE /api/storage/delete` | Mutations | admin + same-origin (there is no `GET /api/curriculum/book` — PATCH only) |

### 1.2 Behavioural model (confirmed live)

- **Model A** (chosen): one administrator is the learner; anonymous visitors
  study locally with their own browser state, server sync only when the admin
  session is present.
- **Model B**: R2 URLs are immutable and bound to the book id — replacing a
  PDF invalidates nothing else; availability is derived from
  `available` + a resolvable URL, never from hope.
- The library renders **honest availability**: with no PDFs uploaded, every
  resource slot shows unavailable and the UI says why.

## 2. Technical-debt register

| ID | Item | Status |
| --- | --- | --- |
| TD-02 | Public progress reads exposed Takrar notes | **Fixed in Prompt 9** — `redactProgressNotes` / `redactCurriculumNotes`, admin-gated full variant, live differential test |
| TD-03 | No rate limiting on `/api/admin/login` | Open — schedule with Prompt 18 security hardening |
| TD-05 | Admin page content is client-gated only; mutations are server-gated | Open — schedule with Prompt 18 |
| TD-14 | GitHub token scopes — fine-grained PAT grants repo content write; acceptable for CMS but worth review before publicising | Open — review at Prompt 18 |
| — | `next dev` processes from earlier sessions may linger on port 3000; kill before production verification | Operational note (observed 2026-12-24) |

## 3. Architecture decision records (condensed)

- **ADR-006**: no `git push` to origin without the owner's explicit
  instruction; local commits per prompt, production publishes on request.
  (Rationale: the owner reviews each deploy; the remote is the public face.)
- Route restructure (Prompt 9) keeps every pre-existing URL working: only
  the dashboard moved, behind a permanent parameter-preserving redirect.
- The GitHub CMS remains the curriculum source of truth for Prompt 10's
  schema work — no concrete reason to change it (audited: single-file JSON,
  short-edge-cache reads, admin commit path all sound).

## 4. Prompt 10+ build order (from the series plan)

1. **Prompt 10** — versioned hierarchy schema (Programme → Year → Semester →
   Subject → Book → Chapter → Lesson) with migration and validation, **no
   invented chapters/subject sequences**, all existing identifiers preserved.
2. **Prompt 11** — scholarly content management studio on top of that schema.
3. Later: assessments, spaced revision, PWA, analytics, security hardening.
