# Production Go-Live Runbook — Updating the Live Vercel Deployment

> **✅ FULLY LIVE & CONFIGURED — 2026-12-24.** The complete Prompt 1–7 build is
> running at https://three-year-dars-e-nizame-course.vercel.app/ with **all 12
> environment variables set** on Vercel Production (admin/session secrets, the
> full Cloudflare R2 set including `R2_ACCOUNT_ID` +
> `NEXT_PUBLIC_R2_PUBLIC_URL=https://pub-986a4efaa5c74ba1848313258c662ec1.r2.dev`,
> and the five `GITHUB_*` variables powering the backend engine). `/api/health`
> after sign-in now reports `auth: true, github: true, r2: true, dataBranch:
> "study-data"`. Verified against production the same day:
>
> - **R2 end-to-end (11/11)** — admin login → presign → browser-style `PUT` of
>   a real PDF → public `r2.dev` URL serves the exact bytes (`200`,
>   `application/pdf`) → admin delete → public URL `404`. Script:
>   `scripts/e2e_r2_live_test.mjs`.
> - **GitHub backend live** — a progress write created the `study-data` branch
>   (commits `7338e70b`, `3d9b4018`) and the public `GET /api/progress` reads
>   the state back from GitHub; the test entry was reset to clean state.
> - **Prompt 7 smoke suite 47/47** against production (run with
>   `EXPECT_GITHUB=1 EXPECT_R2=1` for the configured environment).
>
> This document is now the historical runbook plus the reference for future
> re-deploys.

**Live URL:** https://three-year-dars-e-nizame-course.vercel.app/
**Background:** the first 2026-12-24 Vercel deploy had shipped only a partial
configuration (no `R2_ACCOUNT_ID`, `NEXT_PUBLIC_R2_PUBLIC_URL` or `GITHUB_*`
variables), leaving PDF uploads and cross-device progress in degraded mode by
design. The remaining credentials were supplied and the configuration completed
the same day — followed by a production redeploy and the live verifications
listed above.

## Why the gap exists

The assistant's sandbox lost its GitHub PAT after Prompt 4 (it was scrubbed by
secret scanning), so only Prompts 1–4 ever reached GitHub. Vercel imported the
repository and deployed exactly that snapshot. Evidence from the live site
right now:

| Probe | Result | Meaning |
| --- | --- | --- |
| `GET /` , `/library`, `/api/curriculum` | 200 | Prompts 1–4 deployed |
| `GET /api/health` | 404 HTML | Prompt 7 health probe missing |
| `GET /study/y1-s1-sarf-nisab`, `/admin`, `/admin/login` | 404 | Prompt 5–6 routes missing |
| Response headers | only platform HSTS | Prompt 7 security headers missing |
| Header badge | "Local Only" | no `GITHUB_TOKEN` configured on Vercel |

The complete, fully verified Prompt 1–7 code (typecheck, lint, 42-page build,
all unit/smoke/browser suites green — see
[`PROMPT_7_VERIFICATION.md`](PROMPT_7_VERIFICATION.md)) is in the
`dars-e-nizami-lms` project directory and in the zips next to this project.

---

## Step 1 — Set Environment Variables on Vercel (BEFORE deploying)

Vercel → your project → **Settings → Environment Variables**. Add each value
for **Production** (and Preview if you want admin tools on previews):

| Variable | Status / what to enter |
| --- | --- |
| `ADMIN_PASSWORD` | ✅ set on Vercel (rotated 2026-12-24 to a fresh random value) |
| `SESSION_SECRET` | ✅ set on Vercel (rotated 2026-12-24 to a fresh 64-hex value) |
| `R2_ACCOUNT_ID` | ✅ set on Vercel (2026-12-24, from the Cloudflare dashboard) |
| `R2_ACCESS_KEY_ID` | ✅ set on Vercel (2026-12-24) |
| `R2_SECRET_ACCESS_KEY` | ✅ set on Vercel (2026-12-24) |
| `R2_BUCKET_NAME` | ✅ set to `dars-e-nizami-books` |
| `NEXT_PUBLIC_R2_PUBLIC_URL` | ✅ set to `https://pub-986a4efaa5c74ba1848313258c662ec1.r2.dev` (the bucket's r2.dev public URL; swap for a custom domain later if desired — then redeploy, since it is build-time inlined) |
| `R2_MAX_UPLOAD_MB` | optional, defaults to `250` (unset — default in effect) |
| `GITHUB_OWNER` | ✅ set to `AshfaqAIML` |
| `GITHUB_REPO` | ✅ set to `Three-Year-Dars-e-Nizame-Course` |
| `GITHUB_BRANCH` | ✅ set to `main` |
| `GITHUB_DATA_BRANCH` | ✅ set to `study-data` (auto-created on first progress save — verified live 2026-12-24) |
| `GITHUB_TOKEN` | ✅ set on Vercel (2026-12-24) — Fine-Grained PAT, *Contents: Read and write*, scoped to only this repo (see §8 of the R2 guide). Powers curriculum commits + cross-device progress sync |

> All 12 variables above are set as of 2026-12-24. When any of them are
> absent, the app degrades gracefully instead of crashing: progress stays in
> the browser (local-only mode), the curriculum falls back to the bundled
> `data/dars_e_nizami_curriculum.json`, and `/admin` presign calls return a
> descriptive 503.

Note: `NEXT_PUBLIC_*` variables are inlined at **build time**, so set env
vars *before* triggering the deployment below. (The 2026-12-24 deploy was
performed with the variables above already in place; adding `R2_ACCOUNT_ID`
or `NEXT_PUBLIC_R2_PUBLIC_URL` later requires a redeploy — Vercel →
Deployments → ⋯ → Redeploy, or `vercel redeploy` — for them to take effect.)

## Step 2 — Deploy the full build

> **Executed 2026-12-24 (both paths).** The production deployment was pushed
> with the Vercel CLI (Path B) using a fresh `--token`, first with the
> partial env set and then again after all 12 variables were configured
> (deployment `30rqj5xqh`). Afterwards the complete source was published to
> GitHub `main` — the local Prompt-5–7 history was joined onto the existing
> Prompt-1–4 history with a non-destructive merge, so `main` and the live
> deployment now contain the identical, fully verified build. From here on,
> any normal `git push` (Path A) auto-deploys through Vercel.

### Path A (going forward): publish to GitHub — Vercel auto-deploys

```bash
git push origin main        # Vercel builds and promotes to production
```

Vercel detects the push, builds (`next build`, 42 routes), and promotes it to
production automatically — and thanks to the bundled `vercel.json`, later
`study-data` progress commits will **not** trigger rebuilds. The publish
bundle (`dars-e-nizami-lms-publish.zip`) next to this project contains the
complete repository (including history and the configured remote) if you ever
need to restore a local clone:

```bash
unzip dars-e-nizami-lms-publish.zip
cd dars-e-nizami-lms
npm install
git push -u origin main
```

### Path B: deploy directly with the Vercel CLI

```bash
cd dars-e-nizami-lms
npx vercel login            # or: create a token at vercel.com → Settings → Tokens
npx vercel link             # choose the three-year-dars-e-nizame-course project
npx vercel deploy --prod --token=<TOKEN>
```

## Step 3 — Post-deploy QA

1. `GET https://three-year-dars-e-nizame-course.vercel.app/api/health` →
   `{"status":"ok","runtime":"nodejs","timestamp":"…"}`.
2. After signing in at `/admin/login`, the same endpoint additionally reports
   `auth: true`, `github: true`, `r2: true`, `dataBranch: "study-data"` —
   all verified live 2026-12-24.
3. `curl -sI https://…/` shows `Content-Security-Policy`, `X-Frame-Options:
   DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`,
   `Permissions-Policy`, `Strict-Transport-Security`.
4. Walk the 13-item checklist in §10 of
   [cloudflare-r2-setup.md](cloudflare-r2-setup.md).
5. The automated suites can run against the live site from any checkout:
   ```bash
   BASE_URL=https://three-year-dars-e-nizame-course.vercel.app \
     ADMIN_PASSWORD="<your admin password>" \
     EXPECT_GITHUB=1 EXPECT_R2=1 \
     node scripts/smoke_test_prompt7.mjs        # 47/47
   node scripts/e2e_r2_live_test.mjs           # full R2 upload→stream→delete loop
   ```
   (Prompt 5 reader checks additionally need real PDFs in R2.)

## Credential hygiene

- `.env.local` is git-ignored — never commit it, and never paste its values
  into chat or docs.
- The R2 **Access Key ID** alone cannot sign requests (its Secret Access Key
  is required), but if you believe the pair leaked anywhere, regenerate the
  token in Cloudflare — it's one click.
- Prefer regenerating any token that was pasted into a chat or shared
  document.
