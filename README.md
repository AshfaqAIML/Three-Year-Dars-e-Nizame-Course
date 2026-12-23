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

## Structure (Prompts 1–2 stage)

```
data/dars_e_nizami_curriculum.json   canonical syllabus (35 books, 6 semesters)
types/curriculum.ts                  strict schema + derived types
lib/curriculum.ts                    load, flatten, lookup, completion statistics
lib/auth.ts                          HMAC-SHA256 signed admin sessions (Web Crypto)
lib/r2.ts                            Cloudflare R2 client, keys, presigned PUT, delete
app/layout.tsx                       fonts, theme bootstrap, app shell
app/globals.css                      light / sepia / dark scholarly themes
app/page.tsx                         curriculum overview dashboard
app/api/admin/login/route.ts         GET session status · POST password login
app/api/admin/logout/route.ts        POST session cookie clear
app/api/storage/presign/route.ts     POST 10-minute presigned R2 PUT URL (admin)
app/api/storage/delete/route.ts      DELETE R2 object (admin)
store/useUiStore.ts                  theme, sidebar, search state (Zustand)
components/layout/                   AppShell, TopBar, Sidebar, SearchModal
scripts/test_prompt2_auth_r2.cjs     unit tests for lib/auth.ts + lib/r2.ts
scripts/smoke_test_prompt2.mjs       runtime smoke tests for the API routes
docs/cloudflare-r2-setup.md          bucket, CORS JSON, scoped token, cache rules
docs/PROMPT_1_VERIFICATION.md        implementation & verification report (Prompt 1)
docs/PROMPT_2_VERIFICATION.md        implementation & verification report (Prompt 2)
```

## Admin authentication & PDF storage API (Prompt 2)

All mutating endpoints are protected by a stateless HMAC-SHA256 signed,
HTTP-only, SameSite=Lax session cookie (`dars_admin_session`, 24 h TTL),
signed and verified with the Web Crypto API and constant-time password
comparison. Same-origin enforcement rejects cross-origin browser requests.

- `GET /api/admin/login` — session status probe
- `POST /api/admin/login` — validates `ADMIN_PASSWORD`, sets the signed cookie
- `POST /api/admin/logout` — clears the cookie
- `POST /api/storage/presign` — admin-gated; validates PDF metadata
  (`.pdf`, `application/pdf`, configurable cap via `R2_MAX_UPLOAD_MB`,
  default 250 MB) and returns a 10-minute presigned R2 `PUT` URL plus the
  deterministic object key
  `books/year-{n}/semester-{n}/{subject}/{file}.pdf` and its public URL
- `DELETE /api/storage/delete` — admin-gated; deletes a replaced PDF from R2
  after strict key validation (no traversal, syllabus prefix only)

Large PDFs upload **directly from the browser to Cloudflare R2**, bypassing
Vercel's request body limit. Bucket setup, the exact CORS JSON policy, and
scoped API token instructions are in
[`docs/cloudflare-r2-setup.md`](docs/cloudflare-r2-setup.md); required
environment variables are listed in [`.env.example`](.env.example).

## Verification

```bash
npm run typecheck        # tsc --noEmit (strict + noUncheckedIndexedAccess)
npm run lint             # next lint
npm run build            # production build
npm run test:prompt2     # 25 unit checks for lib/auth.ts + lib/r2.ts
# runtime smoke tests (19 checks) — start the server, then:
BASE_URL=http://localhost:3000 node scripts/smoke_test_prompt2.mjs
```

## Prompt series status

This repository is being built prompt-by-prompt against the master
specification. Completed: **Prompt 1 — scaffold, schema and design system.**
**Prompt 2 — Cloudflare R2 high-storage integration and presigned upload API.**
Next: Prompt 3 (GitHub-as-backend), Prompt 4 (dashboard and library),
Prompt 5 (dual PDF reader), Prompt 6 (admin book manager), Prompt 7
(deployment and QA), then the Advanced Development series 8–18.
