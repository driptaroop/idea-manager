# 01: Walking skeleton: add and list Ideas

**What to build:** The thinnest end-to-end path. The user starts one server, opens it in a browser, adds an Idea with a title, Short description and Kind, and sees it listed on the Dashboard. An external app can do the same through the API. This sets up the repo shape, storage, testing and CI that every later ticket builds on. See the spec sections "Shape", "Domain model", "Storage", "Configuration" and "Testing Decisions", plus ADRs 0001–0003.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] pnpm-workspace monorepo with a server app (Hono, Node LTS), a web app (React + Vite) and a shared package holding the Idea schema and types that both apps use
- [x] Storage module behind an interface (no SQL outside it), with a SQLite implementation in WAL mode in the configured data directory, using portable column types only
- [x] Automatic migrations at startup. When any migration is pending, the database file is first copied to a timestamped backup in the data directory
- [x] Ideas have UUIDv7 ids, `version` (starting at 1), `createdAt`/`updatedAt`, `status` defaulting to `raw`, `source` defaulting to `manual`, `archived` false. Title (1–120 chars) and Short description (1–280 chars) are required and trimmed, and Kind is one of startup/product/tool/other
- [x] `POST /api/v1/ideas` and `GET /api/v1/ideas` (unfiltered, newest-last order for now; full list semantics come in 06)
- [x] Every error is RFC 9457 Problem Details. Validation errors list `{ field, message }` per failing field
- [x] `GET /api/v1/health` and `GET /api/v1/openapi.json`, with the spec generated from the shared schemas
- [x] Config from env vars with defaults: `IDEA_MANAGER_HOST` (127.0.0.1), `IDEA_MANAGER_PORT` (8080), `IDEA_MANAGER_DATA_DIR`, `IDEA_MANAGER_LOG_LEVEL` (info). Structured JSON logs on stdout
- [x] The server serves the built web app; non-`/api` routes fall back to the web entry page
- [x] Web: a bare Dashboard listing Ideas (title + Short description), and an add form with title, Short description and Kind showing field-level validation errors. It uses only the public API
- [x] API test harness that starts the real server against a fresh temporary SQLite database for each test file, with tests for create, list, validation limits, Problem Details shape and the pre-migration backup
- [x] One Playwright smoke test against a production build: add an Idea, see it on the Dashboard
- [x] GitHub Actions CI on push and PR: frozen-lockfile install, lint, typecheck, unit + API tests, Playwright e2e, Docker build (no push; a minimal Dockerfile is fine here, and 12 hardens it)

## Comments

**Implementation notes (2026-12-12):**
- Runs on Node 26 with native TypeScript type stripping, so the server and the shared package have no build step. Only the web app is built (Vite).
- SQLite comes from Node's built-in `node:sqlite`, including its online `backup()` for the pre-migration copy, so there are no native dependencies to compile for arm64.
- Validation errors are 422 and malformed JSON is 400, both as Problem Details. Unknown body fields are rejected per field ("Unknown field") rather than silently dropped.
- Tooling: Biome for lint and format, Vitest for the API tests, TypeScript 7.
- **Docker verified (2026-12-12, rootless Docker 29):** `docker build` succeeds. The container runs as `node` (uid 1000), answers `/api/v1/health`, serves the web app for client routes, and an Idea survives a container restart on the `/data` volume. The image is 654 MB (node:26-slim + global pnpm + full lockfile resolution); ticket 12 should slim it.
- **CI verified (2026-12-12):** run 49000345602 on `main` passed both jobs (check: lint, typecheck, tests, build, e2e; docker: image build). The GitHub repo must stay SHA-1, because `actions/checkout` can't fetch SHA-256 repos (actions/checkout#1843).
