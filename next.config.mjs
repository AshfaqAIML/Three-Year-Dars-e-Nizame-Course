/**
 * Three-Year Dars-e-Nizami LMS — Next.js configuration.
 *
 * Security posture (Prompt 7): a dynamic Content-Security-Policy that admits
 * only the origins the app actually needs (R2 PDF delivery + browser-direct
 * R2 uploads, Google Fonts, youtube-nocookie lecture embeds, and the
 * same-origin pdf.js worker), plus the strict-header suite (X-Frame-Options,
 * nosniff, Referrer-Policy, Permissions-Policy, HSTS) and long-lived caching
 * for static assets.
 */

const isDev = process.env.NODE_ENV === "development";

/** Normalises any env-provided origin to a CSP token ("https://host"). */
function cspOrigin(raw) {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) return `https://${trimmed}`;
  return trimmed;
}

// NEXT_PUBLIC_R2_PUBLIC_URL is inlined at build time on Vercel, so the CSP
// automatically admits whichever custom domain (or r2.dev URL) serves PDFs.
const r2PublicOrigin = cspOrigin(process.env.NEXT_PUBLIC_R2_PUBLIC_URL);
const r2CspOrigins = [
  r2PublicOrigin,
  "https://*.r2.cloudflarestorage.com", // browser-direct presigned PUT uploads
  "https://*.r2.dev", // Cloudflare's temporary public bucket domain
]
  .filter(Boolean)
  .join(" ");

const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js boots through inline scripts; development adds react-refresh eval.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  `img-src 'self' data: blob: ${r2CspOrigins} https://*.ytimg.com`,
  // pdf.js range-requests PDF bytes from R2 and uses blob: URLs internally.
  `connect-src 'self' blob: ${r2CspOrigins}`,
  // Same-origin pdf.worker.min.mjs (pdf.js may also spin up blob: workers).
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  // Lecture embeds are strictly youtube-nocookie iframes.
  "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
]
  .filter(Boolean)
  .join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // R2-served PDFs and artwork are referenced by absolute URL; skip the
    // image optimizer so no loader configuration is needed.
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
      {
        // Hashed build output — safe to cache immutably for a year.
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        // The pdf.js worker ships with a fixed filename: cache for a day so
        // deploys still pick up worker updates reasonably fast.
        source: "/pdf.worker.min.mjs",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400" },
        ],
      },
    ];
  },
  webpack: (config) => {
    // pdfjs-dist tries to resolve the Node-only "canvas" module in the
    // browser — alias it away.
    config.resolve.alias.canvas = false;
    return config;
  },
};

export default nextConfig;
