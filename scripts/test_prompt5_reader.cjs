/**
 * Standalone logic tests for the Prompt 5 reader helpers: lib/youtube.ts
 * (the strict youtube-nocookie.com embed parser).
 *
 * Usage: npm run test:prompt5   (from the project root)
 */
const { execSync } = require("node:child_process");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const PROJECT_ROOT = path.join(__dirname, "..");

execSync("npx tsc -p scripts/tsconfig.test.json", {
  stdio: "inherit",
  cwd: PROJECT_ROOT,
});

fs.cpSync(
  path.join(PROJECT_ROOT, "data", "dars_e_nizami_curriculum.json"),
  path.join(PROJECT_ROOT, ".test-build", "data", "dars_e_nizami_curriculum.json")
);

/* Route the "@/" path alias to the compiled .test-build output. */
const origResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request.startsWith("@/")) {
    const mapped = path.join(PROJECT_ROOT, ".test-build", request.slice(2));
    return origResolveFilename.call(this, mapped, parent, ...rest);
  }
  return origResolveFilename.call(this, request, parent, ...rest);
};

const { parseYouTubeEmbedUrl } = require(path.join(
  PROJECT_ROOT,
  ".test-build",
  "lib/youtube.js"
));

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok   ${name}`);
}

/* ------------------------------------------------------------------ */
/* Valid video URL forms                                               */
/* ------------------------------------------------------------------ */
check("watch URL parses to a nocookie embed with hardened params", () => {
  const parsed = parseYouTubeEmbedUrl(
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
  );
  assert.equal(parsed.kind, "video");
  assert.equal(parsed.videoId, "dQw4w9WgXcQ");
  assert.equal(
    parsed.embedUrl,
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1"
  );
  assert.equal(parsed.playlistId, null);
});

check("youtu.be short links parse", () => {
  const parsed = parseYouTubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ");
  assert.equal(parsed.kind, "video");
  assert.equal(parsed.videoId, "dQw4w9WgXcQ");
  assert.match(parsed.embedUrl, /^https:\/\/www\.youtube-nocookie\.com\/embed\//);
});

check("shorts and live URLs parse to embeds", () => {
  const shorts = parseYouTubeEmbedUrl(
    "https://www.youtube.com/shorts/dQw4w9WgXcQ"
  );
  assert.equal(shorts?.videoId, "dQw4w9WgXcQ");

  const live = parseYouTubeEmbedUrl("https://www.youtube.com/live/dQw4w9WgXcQ");
  assert.equal(live?.videoId, "dQw4w9WgXcQ");
});

check("existing embed URLs are accepted and re-hardened", () => {
  const parsed = parseYouTubeEmbedUrl(
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=42"
  );
  assert.equal(parsed?.videoId, "dQw4w9WgXcQ");
  assert.match(parsed.embedUrl, /start=42/);
  assert.match(parsed.embedUrl, /rel=0&modestbranding=1/);
});

check("watch URL with list= attaches the playlist to the embed", () => {
  const parsed = parseYouTubeEmbedUrl(
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1234567890abcDEF"
  );
  assert.equal(parsed?.videoId, "dQw4w9WgXcQ");
  assert.equal(parsed?.playlistId, "PL1234567890abcDEF");
  assert.match(parsed.embedUrl, /list=PL1234567890abcDEF/);
});

check("playlist-only URL parses to the videoseries embed", () => {
  const parsed = parseYouTubeEmbedUrl(
    "https://www.youtube.com/playlist?list=PL1234567890abcDEF"
  );
  assert.equal(parsed?.kind, "playlist");
  assert.equal(parsed?.videoId, null);
  assert.equal(
    parsed?.embedUrl,
    "https://www.youtube-nocookie.com/embed/videoseries?list=PL1234567890abcDEF&rel=0&modestbranding=1"
  );
});

/* ------------------------------------------------------------------ */
/* Timestamps                                                          */
/* ------------------------------------------------------------------ */
check("t= plain seconds and start= are honoured", () => {
  const t = parseYouTubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ?t=90");
  assert.equal(t?.startSeconds, 90);
  assert.match(t.embedUrl, /start=90/);

  const start = parseYouTubeEmbedUrl(
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&start=125"
  );
  assert.equal(start?.startSeconds, 125);
});

check("h/m/s composite timestamps parse to total seconds", () => {
  const one = parseYouTubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ?t=1h2m30s");
  assert.equal(one?.startSeconds, 3750);

  const two = parseYouTubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ?t=12m10s");
  assert.equal(two?.startSeconds, 730);
});

/* ------------------------------------------------------------------ */
/* Rejections                                                          */
/* ------------------------------------------------------------------ */
check("non-http schemes and junk return null", () => {
  assert.equal(parseYouTubeEmbedUrl("javascript:alert(1)"), null);
  assert.equal(parseYouTubeEmbedUrl("not a url"), null);
  assert.equal(parseYouTubeEmbedUrl(""), null);
  assert.equal(parseYouTubeEmbedUrl(null), null);
  assert.equal(parseYouTubeEmbedUrl(undefined), null);
});

check("untrusted hosts are rejected", () => {
  assert.equal(parseYouTubeEmbedUrl("https://evil.example.com/watch?v=abc"), null);
  assert.equal(
    parseYouTubeEmbedUrl("https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ"),
    null
  );
});

check("malformed video IDs fall back or return null", () => {
  // watch with an invalid v param but no list -> null
  assert.equal(
    parseYouTubeEmbedUrl("https://www.youtube.com/watch?v=short"),
    null
  );
  // youtu.be with a too-long path ID -> null
  assert.equal(
    parseYouTubeEmbedUrl("https://youtu.be/dQw4w9WgXcQextra"),
    null
  );
});

check("videoId is embedded strictly (no path traversal into the embed URL)", () => {
  const parsed = parseYouTubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ");
  assert.match(parsed.embedUrl, /embed\/dQw4w9WgXcQ\?/);
  assert.ok(!parsed.embedUrl.includes("//dQw4w9WgXcQ"));
});

/* ------------------------------------------------------------------ */
/* Curricular data sanity                                              */
/* ------------------------------------------------------------------ */
check("syllabus lecture URLs (when set) always resolve to safe embeds or null", () => {
  const data = JSON.parse(
    fs.readFileSync(
      path.join(PROJECT_ROOT, "data", "dars_e_nizami_curriculum.json"),
      "utf8"
    )
  );
  let checked = 0;
  for (const year of data.years) {
    for (const semester of year.semesters) {
      for (const book of semester.books) {
        for (const lecture of book.resources.lectures ?? []) {
          const parsed = parseYouTubeEmbedUrl(lecture.url || null);
          // Either rejected outright or a strict youtube-nocookie embed
          assert.ok(
            parsed === null ||
              parsed.embedUrl.startsWith(
                "https://www.youtube-nocookie.com/embed/"
              ),
            `${book.id} lecture must be nocookie-safe`
          );
          checked += 1;
        }
      }
    }
  }
  assert.ok(checked >= 2, `expected the syllabus lecture fixtures, got ${checked}`);
});

console.log(`\n${passed} / ${passed} checks passed (Prompt 5 reader helpers)`);
