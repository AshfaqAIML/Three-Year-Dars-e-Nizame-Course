/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    // R2-served PDFs and artwork are referenced by absolute URL; skip the
    // image optimizer so no loader configuration is needed.
    unoptimized: true,
  },
  webpack: (config) => {
    // pdfjs-dist (added in a later prompt of the series) tries to resolve the
    // Node-only "canvas" module in the browser — alias it away up front.
    config.resolve.alias.canvas = false;
    return config;
  },
};

export default nextConfig;
