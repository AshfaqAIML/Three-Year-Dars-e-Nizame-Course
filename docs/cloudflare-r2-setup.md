# Cloudflare R2 Setup & Streaming Guide (Vercel + Next.js)

> **✅ CONFIGURED & VERIFIED IN PRODUCTION — 2026-12-24.** Bucket
> `dars-e-nizami-books`, public access enabled via the bucket's r2.dev URL
> (`NEXT_PUBLIC_R2_PUBLIC_URL=https://pub-986a4efaa5c74ba1848313258c662ec1.r2.dev`),
> and the scoped access key pair set on Vercel Production. A live end-to-end
> check (`scripts/e2e_r2_live_test.mjs`, 11/11) confirmed the complete loop:
> presigned `PUT` of a real PDF from the browser flow → the public r2.dev URL
> serving the exact bytes with `application/pdf` → admin delete → `404`.
> The steps below remain the reference for recreating or re-scoping the
> setup (e.g. moving from the r2.dev URL to a custom domain).

This guide configures **Cloudflare R2** for zero-egress storage of heavy Dars-e-Nizami PDFs (classical Arabic *Matn*, multi-volume Urdu *Shuruhat*, and past papers) while hosting the Next.js application on **Vercel**:

- **Direct browser `PUT` uploads** via 10-minute presigned URLs (bypasses Vercel's 4.5 MB serverless request body limit so PDFs up to 250 MB upload directly to R2).
- **HTTP byte-range streaming** so `pdfjs-dist` loads large books page-by-page without downloading the entire file upfront.

---

## 1. Create the R2 Bucket

1. Open the **Cloudflare Dashboard** → **R2 Object Storage**.
2. Click **Create bucket**.
3. Name it `dars-e-nizami-books` (matching `R2_BUCKET_NAME`).
4. Leave location on **Automatic** (or choose the region closest to you).

---

## 2. Attach a Custom Domain (Recommended)

1. Inside the bucket, open **Settings** → **Public access** → **Custom Domains**.
2. Click **Connect Domain** and bind a subdomain such as `books.yourdomain.com`.
3. Once status is **Active**, set `NEXT_PUBLIC_R2_PUBLIC_URL=https://books.yourdomain.com` in `.env.local` and Vercel Environment Variables.
   *(Current production state: the temporary r2.dev **Public Development URL**
   `https://pub-986a4efaa5c74ba1848313258c662ec1.r2.dev` is active and
   verified. Switching to a custom domain later only requires updating the
   `NEXT_PUBLIC_R2_PUBLIC_URL` variable in Vercel and redeploying, plus the
   cache rule in §5 if you want edge caching.)*

---

## 3. Configure the R2 Bucket CORS Policy (Copy-Paste JSON)

Open **R2 Bucket → Settings → CORS Policy → Edit CORS Policy**, replace the two placeholder origins with your live Vercel URL and custom domain, and save:

> **Note on `*.vercel.app`:** Cloudflare R2 CORS does **not** support partial
> wildcards like `https://*.vercel.app` — only the exact origins you list (or
> the blanket `"*"`). Add your **production** URL
> (`https://<project>.vercel.app`) and any custom domain explicitly. If you
> need *every* preview deployment URL to upload during testing, temporarily
> set `"AllowedOrigins": ["*"]`, then tighten it back before going live
> (a blanket `*` also allows third-party pages to `PUT` against your
> presigned URLs, which is safe only because each URL is a short-lived,
> single-object grant — but exact origins are still the correct production
> posture).

```json
[
  {
    "AllowedOrigins": [
      "https://your-production-domain.com",
      "https://your-project.vercel.app",
      "http://localhost:3000"
    ],
    "AllowedMethods": [
      "GET",
      "HEAD",
      "PUT"
    ],
    "AllowedHeaders": [
      "Content-Type",
      "Range",
      "If-None-Match",
      "If-Modified-Since"
    ],
    "ExposeHeaders": [
      "Accept-Ranges",
      "Content-Range",
      "Content-Length",
      "ETag",
      "Content-Type"
    ],
    "MaxAgeSeconds": 3600
  }
]
```

### Why each field is required
- **`PUT`**: Permits direct browser uploads from `/admin` using presigned URLs issued by `POST /api/storage/presign`.
- **`GET` & `HEAD`**: Required by PDF.js to inspect total file length and fetch individual page chunks.
- **`AllowedHeaders` (`Content-Type`, `Range`, `If-None-Match`, `If-Modified-Since`)**: Required for `Content-Type: application/pdf` on `PUT` and HTTP byte-range `GET` requests.
- **`ExposeHeaders` (`Accept-Ranges`, `Content-Range`, `Content-Length`, `ETag`)**: Without exposing these headers in CORS, browsers hide them from JavaScript and PDF.js falls back to downloading the full PDF instead of streaming page-by-page.

---

## 4. Create a Scoped R2 API Token

1. Go to **R2 Object Storage** → **Manage R2 API Tokens** → **Create API token**.
2. Permissions: **Object Read & Write**.
3. Apply strictly to **Specify bucket(s) only** → `dars-e-nizami-books`.
4. Copy into `.env.local` and **Vercel → Settings → Environment Variables**:
   - `R2_ACCOUNT_ID`
   - `R2_ACCESS_KEY_ID`
   - `R2_SECRET_ACCESS_KEY`
   - `R2_BUCKET_NAME=dars-e-nizami-books`
   - `NEXT_PUBLIC_R2_PUBLIC_URL=https://books.yourdomain.com`

Never expose `R2_ACCESS_KEY_ID` or `R2_SECRET_ACCESS_KEY` with a `NEXT_PUBLIC_` prefix.

---

## 5. Recommended Cloudflare Cache Rule (Custom Domain)

Under your Cloudflare zone for `books.yourdomain.com`, add a **Cache Rule**:
- **Match**: Hostname equals `books.yourdomain.com` and URI Path starts with `/books/`
- **Cache eligibility**: Eligible for cache
- **Edge TTL**: `1 day` (or `7 days` once books are finalized)
- **Browser TTL**: `4 hours`

If you replace a PDF at the same object key, purge that single URL under **Caching → Configuration → Purge by URL**.

---

## 6. Quick Byte-Range & CORS Verification (`curl`)

```bash
# Verify 206 Partial Content byte-range streaming
curl -sS -D - -o /dev/null \
  -H "Range: bytes=0-1023" \
  "https://books.yourdomain.com/books/year-2/semester-3/fiqh/mukhtasar-al-quduri-matn.pdf"

# Verify CORS preflight exposes Range headers for your Vercel origin
curl -sS -D - -o /dev/null -X OPTIONS \
  -H "Origin: https://your-project.vercel.app" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: Range" \
  "https://books.yourdomain.com/books/year-2/semester-3/fiqh/mukhtasar-al-quduri-matn.pdf"
```

---

## 7. Local Setup (from a fresh clone)

```bash
git clone https://github.com/AshfaqAIML/Three-Year-Dars-e-Nizame-Course.git
cd Three-Year-Dars-e-Nizame-Course
npm install
cp .env.example .env.local     # then fill in real values (see below)
npm run dev                   # http://localhost:3000
```

`.env.local` needs at minimum `ADMIN_PASSWORD` and `SESSION_SECRET` (generate a
64-character hex string). Everything else — GitHub sync, R2 uploads —
degrades gracefully to local mode when its variables are missing: the
curriculum falls back to the bundled `data/dars_e_nizami_curriculum.json`,
progress sync runs in local-only mode, and `/admin` presign calls return a
descriptive 503. Add variables incrementally as you configure each service.

---

## 8. GitHub Fine-Grained PAT Scoping (GitHub-as-Backend)

Full walkthrough in [`github-backend-setup.md`](github-backend-setup.md) — the
scoping rules that matter for production:

1. **GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token.**
2. **Repository access → Only select repositories** → `AshfaqAIML/Three-Year-Dars-e-Nizame-Course` (never "All repositories").
3. **Permissions → Repository permissions → Contents: Read and write.** That is the *only* permission needed — no Actions, no Admin, no Metadata beyond the automatic read.
4. Paste the token into `GITHUB_TOKEN` (locally in `.env.local`, in production under Vercel Environment Variables).

The token powers two write paths: admin **curriculum commits** to `GITHUB_BRANCH` (`main`) and frequent **progress saves** to the dedicated `GITHUB_DATA_BRANCH` (`study-data`) — the branch that `vercel.json` deliberately excludes from deployments (see §9).

---

## 9. Vercel Import Steps (Zero-Rebuild-Loop)

1. Push the repository to GitHub (all prompts through 7).
2. **Vercel → Add New → Project → Import** the GitHub repository
   `AshfaqAIML/Three-Year-Dars-e-Nizame-Course`. The bundled `vercel.json`
   (`{"git": {"deploymentEnabled": {"study-data": false}}}`) is picked up
   automatically.
3. **Environment Variables** — add every variable from
   [`.env.example`](../.env.example) (Production at minimum; repeat for
   Preview if you want admin tools on previews):
   `ADMIN_PASSWORD`, `SESSION_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`,
   `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `NEXT_PUBLIC_R2_PUBLIC_URL`,
   `R2_MAX_UPLOAD_MB`, `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BRANCH`,
   `GITHUB_DATA_BRANCH`, `GITHUB_TOKEN`.
4. Click **Deploy**. First build runs `npm run build` and prerenders all 42
   routes.
5. **Why `study-data` deployments are disabled:** every page turn saves
   `data/progress.json` to the `study-data` branch. Without
   `deploymentEnabled: false`, each save would trigger a fresh Vercel build
   (burning build minutes in a read-study-restore loop). With it, commits land
   silently and the site never rebuilds for progress saves; only `main`
   deployments rebuild the app.
6. All API routes export `runtime = "nodejs"` + `dynamic = "force-dynamic"`,
   so `@aws-sdk/client-s3` bundles into the Node serverless functions without
   Edge polyfill issues.

---

## 10. End-to-End Production QA Checklist

Run through this after the first production deploy (each item maps to an
automated check in `scripts/smoke_test_prompt7.mjs` where noted):

| # | Check | Expected |
| --- | --- | --- |
| 1 | `GET https://<project>.vercel.app/api/health` | `{"status":"ok","runtime":"nodejs","timestamp":…}` (200, no auth needed) |
| 2 | Same request **after** signing in at `/admin/login` | Response additionally shows `auth: true`, `github: true`, `r2: true`, `dataBranch: "study-data"` |
| 3 | Security headers on `/` (curl -I) | `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Strict-Transport-Security` |
| 4 | CSP origin coverage | Includes `NEXT_PUBLIC_R2_PUBLIC_URL`, `https://*.r2.cloudflarestorage.com`, `https://*.r2.dev`, `fonts.googleapis.com` / `fonts.gstatic.com`, `https://www.youtube-nocookie.com`, and `worker-src 'self'` for `/pdf.worker.min.mjs` |
| 5 | Static caching | `/_next/static/*` → `Cache-Control: public, max-age=31536000, immutable`; `/pdf.worker.min.mjs` → `max-age=86400` |
| 6 | `/` dashboard | 8 KPI tiles, year/semester cards, 35-book explorer, dark mode toggle |
| 7 | `/study/<book>` with a book that has `external_url` PDFs | Dual reader streams from R2 (byte-range), Nastaliq Arabic + Urdu panes render |
| 8 | Lectures tab | youtube-nocookie iframes embed and play |
| 9 | `/library` | Sources directory, weekly Takrar schedule, backup export downloads |
| 10 | `/admin` sign-in | Wrong password → 401 alert; correct password → dashboard KPIs + filter pills + 35-book table |
| 11 | `/admin` upload flow | PDF validates (.pdf/250 MB/%PDF-), page count detected, R2 PUT progress bar completes, Save & Commit writes to GitHub with SHA confirmation |
| 12 | Progress sync | Read some pages → `study-data` branch receives `data/progress.json` commit; **no Vercel deployment starts** for that commit |
| 13 | Sign out | Admin session cookie cleared; `/admin` redirects to `/admin/login` |
