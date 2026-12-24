# Prompt 7 — Implementation & Verification Report

**Scope:** Production-deployment hardening (Vercel + R2 + GitHub), security
headers, zero-rebuild-loop progress commits, and the health probe, per the
original seven-part specification
(`three_year_dars_e_nizami_lms_complete_7_part_prompts.md`, Prompt 7).

**Build date:** 2026-12-24 · Continues the build from Prompts 1–6. Note: the
canonical reference repository ends at Prompt 6, so Prompt 7 was implemented
directly from the specification text.

> **Recovery note:** the sandbox recycled between prompts and restored a
> stale Prompt-1 snapshot of the workspace (local git history and the
> Prompt 2–6 working tree were lost). The project was restored from
> `dars-e-nizami-lms-prompt6.zip` — the archive built after the fully verified
> Prompt 6 — then `npm ci` and a fresh git commit (`2a51df8`) re-established
   the baseline (typecheck + 22/22 prompt-6 smoke re-verified post-restore)
> before Prompt 7 work began.

## What was implemented

| Requirement | Implementation |
| --- | --- |
| Vercel Node.js serverless runtime | All 8 API routes (incl. the new health route) export `export const runtime = "nodejs"` and `export const dynamic = "force-dynamic"` — verified by a static test that walks `app/api/**/route.ts`. `@aws-sdk/client-s3` therefore bundles into Node functions without Edge polyfill issues |
| Health probe (`app/api/health/route.ts`) | Public: `{ status: "ok", runtime: "nodejs", timestamp }` with `Cache-Control: no-store`. With a valid admin session cookie the payload is extended with `auth: true`, `github` (`isGitHubConfigured()`), `r2` (non-throwing `getR2Config()` probe), and `dataBranch` (`GITHUB_DATA_BRANCH`, default `study-data`) |
| Security headers & CSP (`next.config.mjs`) | Dynamic `Content-Security-Policy` incorporating `NEXT_PUBLIC_R2_PUBLIC_URL` (build-time env, verified by test), `https://*.r2.cloudflarestorage.com` (browser-direct presigned PUTs), `https://*.r2.dev`, Google Fonts (`fonts.googleapis.com` + `fonts.gstatic.com`), `youtube-nocookie.com` lecture embeds, and `worker-src 'self' blob:` for the same-origin `/pdf.worker.min.mjs`; plus `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera/microphone/geolocation/payment/usb/interest-cohort all denied), HSTS (`max-age=63072000; includeSubDomains; preload`), `poweredByHeader: false`, `frame-ancestors 'none'`, `object-src 'none'`, and `upgrade-insecure-requests` in production (dev adds `'unsafe-eval'` for react-refresh) |
| Static asset caching | `/_next/static/*` → `public, max-age=31536000, immutable`; `/pdf.worker.min.mjs` → `public, max-age=86400` (fixed filename, so day-long cache balances CDN offload with worker updates on deploy) |
| Zero-rebuild-loop (`vercel.json`) | `{"framework": "nextjs", "git": {"deploymentEnabled": {"study-data": false}}}` — frequent `data/progress.json` commits to the `study-data` branch never trigger Vercel builds; only `main` deployments rebuild |
| `.env.example` | Already complete from earlier prompts — all 13 required variables (`ADMIN_PASSWORD`, `SESSION_SECRET`, `R2_ACCOUNT_ID/ACCESS_KEY_ID/SECRET_ACCESS_KEY/BUCKET_NAME`, `NEXT_PUBLIC_R2_PUBLIC_URL`, `R2_MAX_UPLOAD_MB`, `GITHUB_OWNER/REPO/BRANCH/DATA_BRANCH`, `GITHUB_TOKEN`), verified by test |
| QA documentation | `docs/cloudflare-r2-setup.md` extended with §7 local setup, §8 Fine-Grained PAT scoping, §9 Vercel import steps (incl. the R2-CORS `*.vercel.app` wildcard limitation and the zero-rebuild-loop rationale), §10 a 13-item end-to-end production QA checklist mapped to the automated checks |

## Verification results (all green)

| Check | Result |
| --- | --- |
| `npm run typecheck` | 0 errors |
| `npm run lint` | No warnings or errors |
| `npm run build` | Production build OK — 42 static pages incl. the new `/api/health` function |
| Unit tests (`npm run test:prompt7`) | **9 / 9** — runtime/dynamic exports on all 8 routes (health included); `vercel.json` schema + `study-data` deployment disabled; `.env.example` lists all 13 variables; `next.config.mjs` **loaded and executed** (not grepped): `poweredByHeader: false`, the full header suite, CSP origin coverage, dynamic `NEXT_PUBLIC_R2_PUBLIC_URL` pickup, and both cache rules |
| Runtime smoke (`node scripts/smoke_test_prompt7.mjs`, production build) | **47 / 47** — public health shape + hidden booleans + no-store; admin-gated `auth/github/r2/dataBranch`; six strict headers verified on `/`, `/library`, `/study/…`, `/admin`; CSP admits every required origin; worker + immutable static caching; API regressions |
| Browser regressions under the strict production CSP | Prompt 5 **13/13** (pdf.js reader, YouTube embeds, notes persistence) · Prompt 6 **22/22** (full admin login → dashboard → drawer → bulk modal → sign-out flow) — proving the CSP does not break pdf.js workers, R2 flows, or youtube-nocookie iframes |
| Other regressions (production build) | Prompt 6 smoke **22/22** · Prompt 5 smoke **32/32** · Prompt 4 smoke **20/20** · Prompt 3 smoke **15/15** |
| Live preview | `next dev` on port 3000 — hot-reload preview serving all 42 routes, verified `ready` |

## Known limits

- **Push still blocked:** the GitHub PAT was lost to the earlier sandbox
  recycle. The restored tree + Prompt 7 are committed locally
  (`2a51df8` → prompt-7 commit) with the remote configured; a fresh PAT (or
  pushing yourself with `git push -u origin main --force`, since the restored
  history has one consolidated commit) is needed to publish.
- R2 CORS `AllowedOrigins` cannot use partial wildcards like
  `https://*.vercel.app`; the deployment guide documents listing the exact
  production/preview origins instead.

## Project status

All seven prompts of the specification are implemented and verified: the
complete Three-Year Dars-e-Nizami LMS — 35-book curriculum explorer, dual
Matn/Sharh PDF reader with Takrar notes and YouTube Dars studio, GitHub-backed
progress sync, admin R2 uploader, and a production-hardened, security-header
Vercel deployment posture.
