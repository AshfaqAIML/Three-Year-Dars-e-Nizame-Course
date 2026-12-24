import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(currentDir, "..");

const sourceWorker = resolve(
  projectRoot,
  "node_modules",
  "pdfjs-dist",
  "build",
  "pdf.worker.min.mjs"
);
const targetWorker = resolve(projectRoot, "public", "pdf.worker.min.mjs");

if (!existsSync(sourceWorker)) {
  console.error(
    "[copy-pdf-worker] Could not find node_modules/pdfjs-dist/build/pdf.worker.min.mjs. Run `npm install pdfjs-dist` first."
  );
  process.exit(1);
}

mkdirSync(dirname(targetWorker), { recursive: true });
copyFileSync(sourceWorker, targetWorker);
console.log("[copy-pdf-worker] Copied pdf.worker.min.mjs -> public/pdf.worker.min.mjs");
