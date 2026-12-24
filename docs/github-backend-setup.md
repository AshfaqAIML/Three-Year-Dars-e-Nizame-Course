# GitHub-as-Backend Setup Guide (Curriculum CMS & Progress Sync)

This guide configures **GitHub's REST API as the database** for the LMS:

- `main` branch stores the canonical syllabus (`data/dars_e_nizami_curriculum.json`) — editable through the admin portal, every change is an audited commit.
- `study-data` branch stores mutable study progress (`data/progress.json`) — automatically created on first write, kept off `main` so progress syncs never trigger production rebuilds.

---

## 1. Create the Fine-Grained Personal Access Token

1. Open **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens**.
2. Click **Generate new token**:
   - **Token name:** `dars-e-nizami-lms-backend`
   - **Expiration:** your choice (rotate before expiry — the app surfaces 401s with a hint when a token dies)
   - **Repository access:** *Only select repositories* → `Three-Year-Dars-e-Nizame-Course`
3. Under **Repository permissions**, set **Contents: Read and write** — nothing else is needed.
4. Generate and copy the token (starts with `github_pat_`), then set it in `.env.local` and Vercel Environment Variables as `GITHUB_TOKEN`.

> **Least privilege:** the token can read and write file contents of this one repository only. It cannot delete the repository, manage secrets, open PRs or touch any other repo.

## 2. Environment variables

```ini
GITHUB_OWNER=AshfaqAIML
GITHUB_REPO=Three-Year-Dars-e-Nizame-Course
GITHUB_BRANCH=main
GITHUB_DATA_BRANCH=study-data
GITHUB_TOKEN=github_pat_...
```

`GITHUB_BRANCH` and `GITHUB_DATA_BRANCH` are optional (default `main` for the syllabus; the data branch falls back to `GITHUB_BRANCH` when unset — set `study-data` explicitly in production).

## 3. How the engine works

| Behaviour | Detail |
| --- | --- |
| Unicode safety | All file contents travel as UTF-8 ↔ Base64 via `TextEncoder`/`TextDecoder` — Arabic *mutūn* and Nastaliq Urdu titles never corrupt (never `btoa(text)`). |
| Branch bootstrap | The first progress write auto-creates `study-data` from the `main` HEAD commit (`POST /git/refs`); concurrent creation (422) is treated as success. |
| Optimistic concurrency | Writes carry the current blob SHA. A `409` (SHA mismatch) or first-write `422` triggers exactly one re-fetch → merge → retry, so simultaneous writers never silently lose data. |
| Cache discipline | `GET /api/curriculum` uses a 60 s edge cache (bypass with `?fresh=1` after an edit); progress reads are always `no-store`. |
| Fallback | If GitHub is unreachable or unconfigured, `GET /api/curriculum` falls back to the bundled local syllabus and reports `source: "local"` / `"local_fallback"`. |

## 4. The `study-data` branch contract

```
study-data
└── data
    └── progress.json    # { "schema_version": "1.0", "updated_at": ..., "books": { "<bookId>": { ... } } }
```

- One JSON file, one object per book keyed by book ID, merged field-by-field on every sync (`last_studied_at` is the conflict arbiter).
- Keep this branch out of deployment pipelines: when the app deploys on Vercel, `vercel.json` (Prompt 7) sets `"git": { "deploymentEnabled": { "study-data": false } }` so progress commits never rebuild the site.

## 5. Verifying the integration

```bash
# With GITHUB_* variables set in .env.local:
curl -s http://localhost:3000/api/curriculum | jq '.source, .branch, .dataBranch'
#   → "github", "main", "study-data"

# Authenticated sync round-trip (requires admin session cookie):
curl -s http://localhost:3000/api/progress | jq '.configured, .exists, .branch'
```

Then check the repository's **Commits** tab: progress syncs appear as `chore(progress): sync <bookId>` on `study-data`, and admin edits as `chore(curriculum): ...` on `main`.

## 6. Rate limits & failure behaviour

- GitHub allows **5,000 requests/hour** per authenticated token — far beyond this app's traffic (progress syncs are debounced to 1.5 s and batched per book).
- On `401` the API routes return an actionable hint (expired/revoked token); on `403` a permission hint; on network failure the client store keeps everything in `localStorage` and shows **Local Only**.
- The client retries syncs when the browser comes back online, and flushes pending changes on tab hide via `keepalive`.
