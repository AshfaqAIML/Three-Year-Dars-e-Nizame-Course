# Production Go-Live Runbook — Updating the Live Vercel Deployment

> **✅ DEPLOYED — 2026-12-24.** The complete Prompt 1–7 build is now **live** at
> https://three-year-dars-e-nizame-course.vercel.app/ — deployed directly via
> the Vercel CLI with the production environment variables set first. Live QA
> against the production URL: smoke suites **47/47 (p7) + 15/15 (p3) + 20/20
> (p4) + 22/22 (p6)** and browser admin flow **22/22** all green;
> `/api/health` reports `auth: true, github: false, r2: false, dataBranch:
> "study-data"`. Still remaining for full functionality: `R2_ACCOUNT_ID` +
> `NEXT_PUBLIC_R2_PUBLIC_URL` (PDF uploads/streaming) and the optional
> `GITHUB_TOKEN` PAT (cross-device progress sync). **Caution:** GitHub `main`
> still holds the Prompt 1–4 snapshot — push the publish bundle (Path A below)
> before any further git activity, or the next git-triggered build would
> redeploy the old code over this deployment.

**Live URL:** https://three-year-dars-e-nizame-course.vercel.app/
**State (before the 2026-12-24 deploy):** the site was running **Prompts 1–4 only** (dashboard, explorer,
`/library`, curriculum/progress APIs). Prompts 5–7 — the `/study` PDF reader,
Dars lecture studio, `/admin` book manager & R2 uploader, and the security
hardening — are **not deployed yet**. This guide puts the complete, verified
Prompt 1–7 build live in a few minutes.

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
| `ADMIN_PASSWORD` | ✅ set on Vercel (2026-12-24) |
| `SESSION_SECRET` | ✅ set on Vercel (2026-12-24) |
| `R2_ACCOUNT_ID` | **Missing** — Cloudflare dashboard → R2 → the account ID on the right sidebar |
| `R2_ACCESS_KEY_ID` | ✅ set on Vercel (2026-12-24) |
| `R2_SECRET_ACCESS_KEY` | ✅ set on Vercel (2026-12-24) |
| `R2_BUCKET_NAME` | ✅ set to `dars-e-nizami-books` (adjust if your bucket is named differently) |
| `NEXT_PUBLIC_R2_PUBLIC_URL` | Your R2 public domain (or temporary `https://pub-….r2.dev` URL) — **build-time inlined, must exist before the deploy that needs it** |
| `R2_MAX_UPLOAD_MB` | optional, defaults to `250` |
| `GITHUB_OWNER` | `AshfaqAIML` |
| `GITHUB_REPO` | `Three-Year-Dars-e-Nizame-Course` |
| `GITHUB_BRANCH` | `main` |
| `GITHUB_DATA_BRANCH` | `study-data` |
| `GITHUB_TOKEN` | **Missing** — a Fine-Grained PAT, *Contents: Read and write*, scoped to only this repo (see §8 of the R2 guide). Enables curriculum commits + cross-device progress sync |

> The two "missing" items are the reason the live site currently runs in
> degraded mode. Until they are set, the app still works fully in
> local-only mode (progress stored in the browser) and `/admin` presign
> returns a descriptive 503 — by design, nothing crashes.

Note: `NEXT_PUBLIC_*` variables are inlined at **build time**, so set env
vars *before* triggering the deployment below. (The 2026-12-24 deploy was
performed with the variables above already in place; adding `R2_ACCOUNT_ID`
or `NEXT_PUBLIC_R2_PUBLIC_URL` later requires a redeploy — Vercel →
Deployments → ⋯ → Redeploy, or `vercel redeploy` — for them to take effect.)

## Step 2 — Deploy the full build

### Path A (recommended): publish to GitHub — Vercel auto-deploys

The easiest route is the **publish bundle** (`dars-e-nizami-lms-publish.zip`),
which contains the complete project **including its git history and the
configured remote**:

```bash
unzip dars-e-nizami-lms-publish.zip
cd dars-e-nizami-lms
npm install                # optional, only if you want to run it locally
git push -u origin main --force   # your GitHub login applies here
```

The `--force` is needed once because the sandbox restore consolidated the
commit history into a single verified snapshot (`2a51df8` → prompt-7 commit
`002888e`); it replaces the old Prompt-1–4 history. Vercel detects the push,
builds (`next build`, 42 routes), and promotes it to production automatically
— and thanks to the bundled `vercel.json`, later `study-data` progress commits
will **not** trigger rebuilds.

If you prefer an existing local clone instead of the bundle: replace its
contents with the zip's files, commit, and push normally.

### Path B: deploy directly with the Vercel CLI (no GitHub involved)

```bash
cd dars-e-nizami-lms
npx vercel login            # or: create a token at vercel.com → Settings → Tokens
npx vercel link             # choose the three-year-dars-e-nizame-course project
npx vercel deploy --prod
```

> The `vcp_…` token shared earlier was **rejected by the Vercel API**
> (`403 invalidToken` on every endpoint), so it could not be used to deploy or
> to set environment variables programmatically. Create a fresh token at
> **Vercel → Settings → Tokens** (Full Account scope) if you want to use
> `--token=<TOKEN>` in CI style, or paste it to the assistant to have the
> deployment done for you.

**Important for Path B:** the GitHub repo's `main` still holds Prompt-1–4
code, and any future push to `main` would redeploy the old snapshot over the
CLI deployment. Update `main` as in Path A before pushing anything else.

## Step 3 — Post-deploy QA

1. `GET https://three-year-dars-e-nizame-course.vercel.app/api/health` →
   `{"status":"ok","runtime":"nodejs","timestamp":"…"}`.
2. After signing in at `/admin/login`, the same endpoint additionally reports
   `auth: true`, `github: true` (once the PAT is set), `r2: true` (once the R2
   set is complete), `dataBranch: "study-data"`.
3. `curl -sI https://…/` shows `Content-Security-Policy`, `X-Frame-Options:
   DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`,
   `Permissions-Policy`, `Strict-Transport-Security`.
4. Walk the 13-item checklist in §10 of
   [cloudflare-r2-setup.md](cloudflare-r2-setup.md).
5. The automated suites can run against the live site from any checkout:
   ```bash
   BASE_URL=https://three-year-dars-e-nizame-course.vercel.app \
     ADMIN_PASSWORD="<your admin password>" \
     node scripts/smoke_test_prompt7.mjs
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
