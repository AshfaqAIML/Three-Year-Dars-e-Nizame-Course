/**
 * Standalone logic tests for lib/github.ts + store/useStudyStore.ts (Prompt 3).
 *
 * Compiles the server engine and the client sync store to CommonJS under
 * .test-build and asserts against them with a stubbed GitHub REST API
 * (global fetch is replaced — no network access, no real token needed).
 *
 * Usage: npm run test:prompt3   (from the project root)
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

/* Route the "@/" path alias to the compiled .test-build output. */
const origResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request.startsWith("@/")) {
    const mapped = path.join(PROJECT_ROOT, ".test-build", request.slice(2));
    return origResolveFilename.call(this, mapped, parent, ...rest);
  }
  return origResolveFilename.call(this, request, parent, ...rest);
};

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok   ${name}`);
}

async function checkAsync(name, fn) {
  await fn();
  passed += 1;
  console.log(`ok   ${name}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ */
/* Environment fixtures (fake, non-secret values)                      */
/* ------------------------------------------------------------------ */
process.env.GITHUB_OWNER = "testowner";
process.env.GITHUB_REPO = "test-repo";
process.env.GITHUB_BRANCH = "main";
process.env.GITHUB_DATA_BRANCH = "study-data";
process.env.GITHUB_TOKEN = "test-token-000000000000000000000000";

async function main() {
  const github = require(path.join(PROJECT_ROOT, ".test-build/lib/github.js"));

  /* ---------------------------------------------------------------- */
  /* Part 1 — UTF-8-safe Base64 (server engine, no window present)     */
  /* ---------------------------------------------------------------- */
  check("base64 ASCII round-trip with known vector", () => {
    assert.equal(github.encodeUtf8ToBase64("Hello"), "SGVsbG8=");
    assert.equal(github.decodeBase64ToUtf8("SGVsbG8="), "Hello");
  });

  check("base64 Arabic round-trip (no corruption)", () => {
    const arabic = "كتاب التصريف العزي للعزامي";
    assert.equal(github.decodeBase64ToUtf8(github.encodeUtf8ToBase64(arabic)), arabic);
  });

  check("base64 Nastaliq Urdu round-trip (no corruption)", () => {
    const urdu = "شرح نُورُ الانظار علیٰ نُورُ الأنوار";
    assert.equal(github.decodeBase64ToUtf8(github.encodeUtf8ToBase64(urdu)), urdu);
  });

  check("base64 chunked round-trip for large multi-byte payloads", () => {
    const large = "متون كتب 1234 ".repeat(3000); // ~42k bytes encoded, > 8192 chunk
    assert.equal(github.decodeBase64ToUtf8(github.encodeUtf8ToBase64(large)), large);
  });

  check("decode sanitizes whitespace/newlines in base64 (GitHub pretty output)", () => {
    const payload = "متن عربي";
    const wrapped = github.encodeUtf8ToBase64(payload).replace(/(.{20})/g, "$1\n");
    assert.equal(github.decodeBase64ToUtf8(wrapped), payload);
  });

  /* ---------------------------------------------------------------- */
  /* Part 2 — configuration                                            */
  /* ---------------------------------------------------------------- */
  check("getGitHubConfig reads and validates the environment", () => {
    const config = github.getGitHubConfig();
    assert.equal(config.owner, "testowner");
    assert.equal(config.repo, "test-repo");
    assert.equal(config.branch, "main");
    assert.equal(config.dataBranch, "study-data");
    assert.equal(config.token, "test-token-000000000000000000000000");
  });

  check("isGitHubConfigured toggles with the environment", () => {
    assert.equal(github.isGitHubConfigured(), true);
    const saved = { ...process.env };
    delete process.env.GITHUB_TOKEN;
    assert.equal(github.isGitHubConfigured(), false);
    Object.assign(process.env, saved);
  });

  check("missing variables are listed together in one error", () => {
    const saved = { ...process.env };
    delete process.env.GITHUB_OWNER;
    delete process.env.GITHUB_REPO;
    delete process.env.GITHUB_TOKEN;
    assert.throws(
      () => github.getGitHubConfig(),
      (error) =>
        error instanceof github.GitHubConfigError &&
        /GITHUB_OWNER, GITHUB_REPO, GITHUB_TOKEN/.test(error.message)
    );
    Object.assign(process.env, saved);
  });

  check("invalid owner/repo and '..' branches are rejected", () => {
    const saved = process.env.GITHUB_OWNER;
    process.env.GITHUB_OWNER = "bad owner!";
    assert.throws(() => github.getGitHubConfig(), github.GitHubConfigError);
    process.env.GITHUB_OWNER = saved;

    const savedBranch = process.env.GITHUB_DATA_BRANCH;
    process.env.GITHUB_DATA_BRANCH = "evil/../..";
    assert.throws(() => github.getGitHubConfig(), github.GitHubConfigError);
    process.env.GITHUB_DATA_BRANCH = savedBranch;
  });

  check("dataBranch falls back to the syllabus branch when unset", () => {
    const saved = process.env.GITHUB_DATA_BRANCH;
    delete process.env.GITHUB_DATA_BRANCH;
    assert.equal(github.getGitHubConfig().dataBranch, "main");
    process.env.GITHUB_DATA_BRANCH = saved;
  });

  /* ---------------------------------------------------------------- */
  /* Part 3 — progress file normalization & curriculum merging         */
  /* ---------------------------------------------------------------- */
  check("normalizeProgressFile accepts the envelope format", () => {
    const normalized = github.normalizeProgressFile({
      schema_version: "1.0",
      updated_at: "2026-12-23T00:00:00Z",
      books: { "book-a": { status: "completed" } },
    });
    assert.equal(normalized.schema_version, "1.0");
    assert.equal(normalized.updated_at, "2026-12-23T00:00:00Z");
    assert.deepEqual(normalized.books, { "book-a": { status: "completed" } });
  });

  check("normalizeProgressFile accepts the legacy flat format", () => {
    const normalized = github.normalizeProgressFile({
      schema_version: "ignored",
      "book-a": { status: "in_progress", current_page: 12 },
      "not-a-book": "no",
    });
    assert.deepEqual(Object.keys(normalized.books), ["book-a"]);
    assert.equal(normalized.books["book-a"].current_page, 12);
  });

  check("normalizeProgressFile degrades gracefully on garbage", () => {
    const normalized = github.normalizeProgressFile("nonsense");
    assert.deepEqual(normalized.books, {});
    assert.equal(normalized.updated_at, null);
  });

  check("mergeProgressIntoCurriculum merges progress immutably", () => {
    const curriculum = JSON.parse(
      fs.readFileSync(
        path.join(PROJECT_ROOT, "data/dars_e_nizami_curriculum.json"),
        "utf8"
      )
    );
    const before = JSON.stringify(curriculum);
    const firstBookId = curriculum.years[0].semesters[0].books[0].id;

    const emptyMerged = github.mergeProgressIntoCurriculum(curriculum, {});
    assert.equal(emptyMerged, curriculum); // same reference for empty map

    const merged = github.mergeProgressIntoCurriculum(curriculum, {
      [firstBookId]: {
        status: "in_progress",
        percent_complete: 40,
        current_page: 40,
        completed_lessons: 4,
        last_studied_at: "2026-12-23T01:02:03Z",
        notes: "",
      },
    });
    assert.equal(
      merged.years[0].semesters[0].books[0].progress.percent_complete,
      40
    );
    assert.equal(curriculum.years[0].semesters[0].books[0].progress.percent_complete, 0);
    assert.equal(JSON.stringify(curriculum), before); // original untouched
  });

  /* ---------------------------------------------------------------- */
  /* Part 4 — GitHub REST API engine with a stubbed fetch              */
  /* ---------------------------------------------------------------- */
  let fetchCalls = [];

  function stubGitHubApi(handler) {
    fetchCalls = [];
    globalThis.fetch = async (url, init = {}) => {
      const urlString = String(url);
      const call = {
        url: urlString,
        method: init.method ?? "GET",
        body: init.body ? JSON.parse(init.body) : null,
      };
      fetchCalls.push(call);
      const response = handler(call, fetchCalls.length);
      return new Response(JSON.stringify(response.body ?? {}), {
        status: response.status ?? 200,
      });
    };
  }

  function restoreFetch() {
    delete globalThis.fetch;
  }

  function jsonResponse(status, body) {
    return { status, body };
  }

  await checkAsync("getRepoJsonFile decodes base64 JSON with Arabic content", async () => {
    const payload = {
      title: "كتاب النحو",
      books: { "ك": "شرح" },
    };
    stubGitHubApi(() =>
      jsonResponse(200, {
        sha: "abc123",
        encoding: "base64",
        content: github.encodeUtf8ToBase64(JSON.stringify(payload)),
      })
    );
    const result = await github.getRepoJsonFile("data/test.json", {
      branch: "study-data",
    });
    assert.deepEqual(result.data, payload);
    assert.equal(result.sha, "abc123");
    assert.equal(result.branch, "study-data");
    assert.match(fetchCalls[0].url, /\/contents\/data\/test\.json\?ref=study-data/);
    restoreFetch();
  });

  await checkAsync("getRepoJsonFile surfaces 404 as GitHubApiError", async () => {
    stubGitHubApi(() => jsonResponse(404, { message: "Not Found" }));
    await assert.rejects(
      () => github.getRepoJsonFile("data/missing.json"),
      (error) => error instanceof github.GitHubApiError && error.status === 404
    );
    restoreFetch();
  });

  await checkAsync("getRepoJsonFileOrNull returns null on 404 only", async () => {
    stubGitHubApi(() => jsonResponse(404, { message: "Not Found" }));
    assert.equal(await github.getRepoJsonFileOrNull("data/missing.json"), null);
    restoreFetch();

    stubGitHubApi(() => jsonResponse(500, { message: "server exploded" }));
    await assert.rejects(
      () => github.getRepoJsonFileOrNull("data/broken.json"),
      (error) => error.status === 500
    );
    restoreFetch();
  });

  await checkAsync("updateRepoJsonFile commits UTF-8-safe base64 with sha+branch", async () => {
    const data = { title: "الشرح", pages: 10 };
    stubGitHubApi((call) => {
      if (call.method === "PUT") {
        return jsonResponse(200, {
          content: { sha: "newblob" },
          commit: { sha: "commitsha1", html_url: "https://github.com/c/1" },
        });
      }
      return jsonResponse(500, { message: "unexpected GET" });
    });

    const result = await github.updateRepoJsonFile(
      "data/progress.json",
      data,
      "oldsha",
      "chore(progress): sync test-book",
      { branch: "study-data" }
    );

    assert.equal(result.sha, "newblob");
    assert.equal(result.commitSha, "commitsha1");
    assert.equal(result.commitUrl, "https://github.com/c/1");
    assert.equal(result.retriedOnConflict, false);

    const put = fetchCalls[0];
    assert.equal(put.method, "PUT");
    assert.equal(put.body.branch, "study-data");
    assert.equal(put.body.sha, "oldsha");
    assert.equal(put.body.message, "chore(progress): sync test-book");
    const decoded = github.decodeBase64ToUtf8(put.body.content);
    assert.equal(decoded, `${JSON.stringify(data, null, 2)}\n`);
    assert.equal(JSON.parse(decoded).title, "الشرح"); // Arabic survives the commit encoding
    restoreFetch();
  });

  await checkAsync("updateRepoJsonFile retries once on 409 with merged data", async () => {
    let putCount = 0;
    stubGitHubApi((call) => {
      if (call.method === "PUT") {
        putCount += 1;
        if (putCount === 1) {
          return jsonResponse(409, { message: "does not match" });
        }
        return jsonResponse(200, {
          content: { sha: "merged-blob" },
          commit: { sha: "commit-merged" },
        });
      }
      // the conflict re-fetch
      return jsonResponse(200, {
        sha: "latest-sha",
        encoding: "base64",
        content: github.encodeUtf8ToBase64(
          JSON.stringify({ title: "remote", extra: true })
        ),
      });
    });

    let mergeReceived = null;
    const result = await github.updateRepoJsonFile(
      "data/progress.json",
      { title: "local" },
      "stale-sha",
      "sync",
      {
        branch: "study-data",
        mergeOnConflict: (latest) => {
          mergeReceived = latest;
          return { ...latest, merged: true };
        },
      }
    );

    assert.equal(result.retriedOnConflict, true);
    assert.equal(result.commitSha, "commit-merged");
    assert.deepEqual(mergeReceived, { title: "remote", extra: true });

    const retryPut = fetchCalls[2];
    assert.equal(retryPut.body.sha, "latest-sha"); // retried with the fresh SHA
    const decoded = github.decodeBase64ToUtf8(retryPut.body.content);
    assert.equal(JSON.parse(decoded).merged, true); // merged payload was committed
    assert.equal(putCount, 2);
    restoreFetch();
  });

  await checkAsync("updateRepoJsonFile auto-creates a missing data branch", async () => {
    let putCount = 0;
    stubGitHubApi((call) => {
      if (call.method === "PUT") {
        putCount += 1;
        if (putCount === 1) {
          return jsonResponse(404, { message: "branch not found" });
        }
        return jsonResponse(200, {
          content: { sha: "blob-2" },
          commit: { sha: "commit-2" },
        });
      }
      if (call.url.includes("/git/ref/heads/study-data")) {
        return jsonResponse(404, { message: "Not Found" });
      }
      if (call.url.includes("/git/ref/heads/main")) {
        return jsonResponse(200, { object: { sha: "main-head-sha" } });
      }
      if (call.url.endsWith("/git/refs") && call.method === "POST") {
        return jsonResponse(201, { ref: "refs/heads/study-data" });
      }
      return jsonResponse(500, { message: `unexpected ${call.url}` });
    });

    const result = await github.updateRepoJsonFile(
      "data/progress.json",
      { hello: "world" },
      null,
      "first write",
      { branch: "study-data" }
    );

    assert.equal(result.commitSha, "commit-2");
    assert.equal(result.retriedOnConflict, false);

    const refPost = fetchCalls.find(
      (call) => call.method === "POST" && call.url.endsWith("/git/refs")
    );
    assert.ok(refPost, "branch creation POST happened");
    assert.equal(refPost.body.ref, "refs/heads/study-data");
    assert.equal(refPost.body.sha, "main-head-sha"); // branched from main HEAD
    assert.equal(putCount, 2); // initial PUT failed, retried after bootstrap
    restoreFetch();
  });

  await checkAsync("ensureBranchExists tolerates concurrent creation (422)", async () => {
    stubGitHubApi((call) => {
      if (call.url.includes("/git/ref/heads/study-data")) {
        return jsonResponse(404, { message: "Not Found" });
      }
      if (call.url.includes("/git/ref/heads/main")) {
        return jsonResponse(200, { object: { sha: "main-head" } });
      }
      if (call.method === "POST") {
        return jsonResponse(422, { message: "Reference already exists" });
      }
      return jsonResponse(500, {});
    });
    await github.ensureBranchExists("study-data"); // must not throw
    restoreFetch();
  });

  await checkAsync("ensureBranchExists does nothing when the branch exists", async () => {
    stubGitHubApi((call) =>
      call.url.includes("/git/ref/heads/study-data")
        ? jsonResponse(200, { object: { sha: "exists" } })
        : jsonResponse(500, { message: "unexpected" })
    );
    await github.ensureBranchExists("study-data");
    assert.equal(fetchCalls.filter((c) => c.method === "POST").length, 0);
    restoreFetch();
  });

  await checkAsync("updateRepoJsonFile propagates auth failures as GitHubApiError", async () => {
    stubGitHubApi(() => jsonResponse(403, { message: "Resource not accessible" }));
    await assert.rejects(
      () =>
        github.updateRepoJsonFile("data/progress.json", {}, null, "m", {
          branch: "study-data",
        }),
      (error) => error instanceof github.GitHubApiError && error.status === 403
    );
    restoreFetch();
  });

  /* ---------------------------------------------------------------- */
  /* Part 5 — client sync store (stubbed window/localStorage/fetch)    */
  /* ---------------------------------------------------------------- */
  const windowListeners = {};
  const storageBacking = new Map();
  const localStorageStub = {
    getItem: (key) => (storageBacking.has(key) ? storageBacking.get(key) : null),
    setItem: (key, value) => storageBacking.set(key, String(value)),
    removeItem: (key) => storageBacking.delete(key),
  };
  globalThis.window = {
    addEventListener: (event, listener) => {
      windowListeners[event] = listener;
    },
    localStorage: localStorageStub,
  };
  globalThis.document = {
    visibilityState: "visible",
    addEventListener: () => {},
  };
  Object.defineProperty(globalThis, "navigator", {
    value: { onLine: true },
    configurable: true,
  });

  const storeModule = require(path.join(PROJECT_ROOT, ".test-build/store/useStudyStore.js"));
  const useStudyStore = storeModule.useStudyStore;

  check("store initial state is empty and unhydrated", () => {
    const state = useStudyStore.getState();
    assert.equal(state.hasHydrated, false);
    assert.deepEqual(state.progressByBook, {});
    assert.equal(state.syncStatus, "idle");
  });

  check("hydrate reads localStorage and registers lifecycle listeners", () => {
    storageBacking.set(
      "dars-study-progress-v1",
      JSON.stringify({ "book-x": { status: "in_progress", current_page: 5 } })
    );
    storageBacking.set(
      "dars-study-meta-v1",
      JSON.stringify({
        lastSyncedAt: "2026-12-22T10:00:00Z",
        pendingBookIds: ["book-x"],
      })
    );
    useStudyStore.getState().hydrate();
    const state = useStudyStore.getState();
    assert.equal(state.hasHydrated, true);
    assert.equal(state.progressByBook["book-x"].current_page, 5);
    assert.deepEqual(state.pendingBookIds, ["book-x"]);
    assert.equal(state.syncStatus, "idle"); // pending edits → not "saved"
    assert.ok(windowListeners.online, "online listener registered");
  });

  check("updateBookProgress persists to localStorage immediately (zero latency)", () => {
    useStudyStore.getState().updateBookProgress("book-x", {
      status: "in_progress",
      current_page: 10,
      percent_complete: 10,
    });
    const stored = JSON.parse(localStorageStub.getItem("dars-study-progress-v1"));
    assert.equal(stored["book-x"].current_page, 10);
    assert.ok(stored["book-x"].last_studied_at, "timestamp stamped");
    const state = useStudyStore.getState();
    assert.deepEqual(state.pendingBookIds, ["book-x"]);
    assert.equal(state.syncStatus, "syncing"); // queued for the debounced flush
  });

  await checkAsync("debounced flush PATCHes /api/progress and clears pending", async () => {
    let patchSeen = null;
    globalThis.fetch = async (url, init = {}) => {
      if (url === "/api/progress" && init.method === "PATCH") {
        patchSeen = { body: JSON.parse(init.body) };
        return new Response(
          JSON.stringify({
            saved: true,
            commitSha: "abc",
            syncedAt: "2026-12-23T00:00:00Z",
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    };

    await sleep(1700); // > SYNC_DEBOUNCE_MS (1.5s)

    assert.ok(patchSeen, "PATCH was sent after the debounce window");
    assert.equal(patchSeen.body.bookId, "book-x");
    assert.equal(patchSeen.body.progress.current_page, 10);

    const state = useStudyStore.getState();
    assert.equal(state.syncStatus, "saved");
    assert.deepEqual(state.pendingBookIds, []);
    assert.equal(state.lastSyncedAt, "2026-12-23T00:00:00Z");
    const meta = JSON.parse(localStorageStub.getItem("dars-study-meta-v1"));
    assert.deepEqual(meta.pendingBookIds, []);
    assert.equal(meta.lastSyncedAt, "2026-12-23T00:00:00Z");
  });

  await checkAsync("401 during sync flips to Local Only with a sign-in hint", async () => {
    useStudyStore.getState().updateBookProgress("book-y", { status: "completed" });
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });

    await useStudyStore.getState().flushSync();

    const state = useStudyStore.getState();
    assert.equal(state.syncStatus, "offline");
    assert.equal(state.isAuthenticated, false);
    assert.match(state.lastError, /sign in/i);
    assert.deepEqual(state.pendingBookIds, ["book-y"]); // edits preserved for later
  });

  await checkAsync("503 (unconfigured GitHub) is reported as Local Only", async () => {
    useStudyStore.getState().setAuthenticated(true);
    useStudyStore.getState().updateBookProgress("book-y", { current_page: 2 });
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: "Missing GITHUB_*" }), { status: 503 });

    await useStudyStore.getState().flushSync();

    const state = useStudyStore.getState();
    assert.equal(state.syncStatus, "offline");
    assert.match(state.lastError, /not configured/i);
  });

  check("offline browser queues edits without attempting sync", () => {
    Object.defineProperty(globalThis, "navigator", {
      value: { onLine: false },
      configurable: true,
    });
    useStudyStore.getState().updateBookProgress("book-z", { current_page: 1 });
    const state = useStudyStore.getState();
    assert.equal(state.syncStatus, "offline");
    assert.ok(state.pendingBookIds.includes("book-z"));
    Object.defineProperty(globalThis, "navigator", {
      value: { onLine: true },
      configurable: true,
    });
  });

  await checkAsync("coming back online flushes pending edits", async () => {
    let patchCount = 0;
    globalThis.fetch = async (url, init = {}) => {
      if (url === "/api/progress" && init.method === "PATCH") {
        patchCount += 1;
        return new Response(
          JSON.stringify({ saved: true, syncedAt: "2026-12-23T01:00:00Z" }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    };

    const onlineListener = windowListeners.online;
    assert.ok(onlineListener, "online listener available");
    onlineListener();

    await sleep(1700); // allow the scheduled debounce to fire
    await useStudyStore.getState().flushSync(); // and force-drain whatever remains

    assert.ok(patchCount >= 1, "pending edits flushed after reconnect");
    assert.deepEqual(useStudyStore.getState().pendingBookIds, []);
    assert.equal(useStudyStore.getState().syncStatus, "saved");
  });

  check("getBookProgress resolves store state, then fallback, then empty default", () => {
    const store = useStudyStore.getState();
    assert.equal(store.getBookProgress("book-x").current_page, 10);
    assert.equal(
      store.getBookProgress("unknown-book", { status: "completed" }).status,
      "completed"
    );
    assert.equal(store.getBookProgress("unknown-book").status, "not_started");
  });

  check("getSyncStatusLabel uses the four UI states from the spec", () => {
    assert.equal(storeModule.getSyncStatusLabel("saved", null), "Synced");
    assert.equal(storeModule.getSyncStatusLabel("syncing", null), "Saving…");
    assert.equal(storeModule.getSyncStatusLabel("offline", null), "Local Only");
    assert.equal(storeModule.getSyncStatusLabel("error", null), "Sync Error");
    assert.equal(storeModule.getSyncStatusLabel("idle", null), "Local Only");
    assert.equal(storeModule.getSyncStatusLabel("idle", "2026-01-01T00:00:00Z"), "Synced");
  });

  console.log(
    `\n${passed} / ${passed} checks passed (lib/github.ts + store/useStudyStore.ts)`
  );
}

main().catch((error) => {
  console.error("UNIT TEST RUNNER ERROR:", error);
  process.exit(1);
});
