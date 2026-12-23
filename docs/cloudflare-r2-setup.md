# Cloudflare R2 Setup & Streaming Guide (Vercel + Next.js)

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
   *(For quick initial testing without a custom domain, enable the temporary `r2.dev` **Public Development URL** instead.)*

---

## 3. Configure the R2 Bucket CORS Policy (Copy-Paste JSON)

Open **R2 Bucket → Settings → CORS Policy → Edit CORS Policy**, replace the two placeholder origins with your live Vercel URL and custom domain, and save:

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
