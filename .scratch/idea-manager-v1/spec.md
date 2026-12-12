# Spec: Idea Manager v1

Status: ready-for-agent

Vocabulary follows `GLOSSARY.md`. Architectural decisions live in `docs/adr/` (0001–0004). This spec doesn't repeat their reasoning.

## Problem Statement

I keep having ideas for things to build: startups, products, open-source projects, small CLIs and TUIs. They end up scattered across notes, chats and my head. I can't see them all at once, can't tell which ones I've thought through and which are half-formed, can't rank them against each other, and forget why I rejected one last month. Other tools I run, such as research agents, also come up with Ideas, but have nowhere to put them where I'd see them next to my own.

## Solution

Idea Manager is a self-hosted, single-user app for capturing, evaluating and ranking Ideas. The Dashboard lists every Idea as a dense, card-catalogue-style index. I can sort it, filter it, search it and drag it into my own Priority order. Each Idea has an Idea page laid out like a filled-in catalogue card, with fixed spots for the Pitch, Target audience, Gap, Risks, Competitors, Why build / Why not build, USP and Links. Empty spots prompt me to fill them in. Adding an Idea takes seconds: title, Short description and Kind, with details later. Everything the UI does goes through a public, documented REST API, so other apps and agents can add and read Ideas too. It runs as one process, locally or in Docker, and stores everything in a single SQLite file.

## User Stories

### Capturing Ideas

1. As the user, I want to add an Idea with only a title, Short description and Kind, so that capturing a thought takes seconds.
2. As the user, I want the add form to show only those three fields at first, with an "add details" section that expands to the rest, so that quick capture isn't buried in fields.
3. As the user, I want to fill in any of the details while adding, so that I can capture a well-formed Idea in one go when I have one.
4. As the user, I want a new Idea to start with Status Raw, so that I don't have to classify it before saving.
5. As the user, I want a new Idea to join the bottom of the Priority order, so that it has to earn its rank.
6. As the user, I want ideas I add by hand to get Source "manual", so that I can tell them apart from Ideas added by other apps.
7. As the user, I want to press `n` anywhere on the Dashboard to start adding an Idea, so that capture is one keystroke away.
8. As the user on my phone, I want the add form to work well on a small screen, so that I can capture an Idea away from my desk.
9. As the user, I want clear messages next to any field that fails validation (e.g. title too long), so that I know exactly what to fix.

### Describing an Idea

10. As the user, I want to write a Pitch, Target audience, Gap, Risks, Why build, Why not build and USP for an Idea, so that I think it through properly.
11. As the user, I want those long fields to be markdown with a Write/Preview toggle, so that I can structure my thinking with lists, links and code.
12. As the user, I want to record Competitors as separate entries, each with a name, an optional link and notes on how it differs, so that I can compare them one by one.
13. As the user, I want to add, edit, reorder and remove Competitors on an Idea, so that the list stays accurate as I research.
14. As the user, I want to attach Links (label + URL) to an Idea, such as a repo, a site or research notes, so that everything about it is in one place.
15. As the user, I want to add Tags to an Idea, so that I can group Ideas across Kinds (e.g. `rust`, `devtools`, `open-source`).
16. As the user, I want the Tag field to suggest existing Tags as I type, so that I reuse Tags instead of creating near-duplicates.
17. As the user, I want Tags to be normalised (lowercased, trimmed, spaces turned into hyphens), so that `Dev Tools` and `dev-tools` are the same Tag.
18. As the user, I want to pick exactly one Kind (Startup, Product, Tool, Other) for each Idea, so that I can separate big bets from small tools.

### The Idea page

19. As the user, I want clicking an Idea on the Dashboard to open its Idea page, so that I can read the whole thing.
20. As the user, I want the Idea page to be read-only by default, with every detail in a fixed, labelled spot, so that it reads like a finished card.
21. As the user, I want empty details to show their spot as a blank ruled line with a short prompt (e.g. "Gap: What isn't being solved today?"), so that I can see what I haven't thought through yet.
22. As the user, I want to click an empty detail to start editing that field, so that filling gaps is quick.
23. As the user, I want an Edit button (and the `e` key) that switches the Idea page to the same form used for adding, so that editing feels familiar.
24. As the user, I want to be warned before leaving the editor with unsaved changes, so that I don't lose work.
25. As the user, I want to see an Idea's Status as a stamp, plus its Kind, Tags, Source, and created and updated dates, so that I know its context at a glance.
26. As the user, I want to change an Idea's Status to any other Status, so that I can record my thinking, including changing my mind (e.g. Rejected → Exploring).
27. As the user, I want `Esc` to take me back to the Dashboard, so that I can move around without the mouse.

### The Dashboard

28. As the user, I want the Dashboard to list all non-archived Ideas as dense rows, so that I can scan dozens of Ideas at once.
29. As the user, I want each row to show the title, Short description, Kind, Status stamp, Tags and date updated, so that I can judge an Idea without opening it.
30. As the user, I want to sort by Priority order (the default), date created, date updated, title and Status, so that I can look at my Ideas in different ways.
31. As the user, I want to filter by Kind, Status, Tags and Source, so that I can focus on one slice (e.g. Raw Tools tagged `rust`).
32. As the user, I want to search by text across title, Short description and Pitch, so that I can find an Idea I half-remember.
33. As the user, I want sort, filters and search to be in the URL, so that back, reload and bookmarks keep my view.
34. As the user, I want a "show archived" toggle, so that I can find and restore Archived Ideas.
35. As the user, I want `/` to focus search, `j`/`k` to move through rows and `Enter` to open the focused Idea, so that I can browse with the keyboard.
36. As the user, I want an empty Dashboard to show a short message and an "Add idea" button (no sample Ideas), so that I know how to start.
37. As the user, I want the Dashboard to refetch when I come back to the window, so that I see Ideas that agents added while I was away.

### Priority order

38. As the user, I want to drag Ideas on the Dashboard into my own Priority order, so that the list shows what I care about most.
39. As the user, I want to reorder with the keyboard (`Alt+↑` / `Alt+↓`), so that reordering doesn't need a mouse and is accessible.
40. As the user, I want to drag in a filtered view and have the Idea land directly above or below its new visible neighbour in the overall order, so that ranking a slice doesn't scramble the rest.
41. As the user, I want reordering to be saved immediately, so that my order survives reloads and restarts.
42. As the user, I want dragging to show the lifted row and the others making room, so that I can see where it will land.

### Archiving and deleting

43. As the user, I want to archive an Idea instead of deleting it, so that I can declutter without losing anything.
44. As the user, I want an Archived Idea to keep its Status and its place in the Priority order, so that restoring it puts it back where it was.
45. As the user, I want to restore an Archived Idea, so that I can pick up an old Idea again.
46. As the user, I want to permanently delete an Idea only once it's Archived, with a confirmation, so that I can't destroy an Idea by accident.

### Backup and export

47. As the user, I want an Export action in the UI that downloads a full snapshot of my data, so that I can back up or move my Ideas.
48. As the user, I want documented steps to restore from a snapshot, so that I can recover from a disaster or move machines.
49. As the user, I want the database to be backed up automatically before an upgrade changes its schema, so that a bad upgrade can't destroy my data.

### Look and feel

50. As the user, I want light and dark themes that follow my system setting, with a manual toggle, so that the app is comfortable at any time of day.
51. As the user, I want the card-catalogue look (ADR 0004), so that the app feels like a place for collecting and refining Ideas, not a generic admin panel.
52. As the user, I want Status to be the only thing shown in colour, always together with its word, so that I can read Status at a glance and colour-blind users can too.
53. As a user who relies on the keyboard or a screen reader, I want the whole app to meet WCAG 2.2 AA, so that I can use every feature.
54. As a user who prefers reduced motion, I want all animations turned off when my system asks for it, so that the app doesn't make me uncomfortable.

### External apps and agents

55. As an external app, I want a REST API under `/api/v1` to create, read, update, reorder, archive, restore and delete Ideas, so that I can do everything the UI can.
56. As an external app, I want an OpenAPI spec at `/api/v1/openapi.json`, so that I (or an agent) can discover the API without reading the source.
57. As an external app, I want to set Source when creating an Idea (e.g. `research-agent`), so that the user knows where it came from.
58. As an external app, I want to list Ideas with the same filters, sorts and search as the Dashboard, paginated, so that I can read exactly the slice I need.
59. As an external app, I want my update to be rejected with 409 Conflict when the Idea changed since I read it, so that I never silently overwrite the user's edits.
60. As an external app, I want every error as RFC 9457 Problem Details, with validation errors listed per field, so that I can handle failures in one place.
61. As an external app, I want deleting a non-archived Idea to be rejected, so that I can't destroy data in one call.
62. As an external app, I want to send `Authorization: Bearer <token>` when the server has an API token set, so that only clients I trust can reach the data.
63. As the user, I want the UI to ask for the API token once when the server needs one and remember it, so that a protected server is still convenient for me.

### Running and operating

64. As the user, I want to run the app locally with one command, listening on localhost by default, so that nothing is exposed unless I choose to.
65. As a self-hoster, I want a Docker image for amd64 and arm64 with a mounted data volume, so that I can run it on a server or a Raspberry Pi.
66. As a self-hoster, I want to configure host, port, data directory, API token, CORS origins and log level through environment variables, so that the setup fits my deployment.
67. As a self-hoster, I want the docs to warn me that exposing the port without an API token leaves the API open, so that I don't expose my data by accident.
68. As a self-hoster, I want a health endpoint, so that Docker and my monitoring can tell whether the app is up.
69. As a self-hoster, I want structured logs on stdout, so that container log tooling can collect them.

### Development

70. As a contributor, I want CI on every push and PR (lint, typecheck, tests, end-to-end tests, Docker build), so that broken changes are caught before merging.
71. As a maintainer, I want pushing a `v*` tag to publish a multi-arch image to GitHub Container Registry, so that releases are one step.
72. As a maintainer, I want Dependabot keeping npm packages, GitHub Actions and Docker base images up to date, so that dependencies don't rot.

## Implementation Decisions

### Shape (ADR 0001)

- One pnpm-workspace monorepo with three parts: a **server** app (Hono on Node, current LTS), a **web** app (React + Vite), and a **shared** package. The shared package holds the Idea types and validation schemas. Both apps use it, and it is the source of the OpenAPI spec, so the API's validation, the UI's form validation and the published spec all come from one definition.
- In production the server serves the built web app as static files plus the API. All web routes other than `/api/*` fall back to the web app's entry page. Web routes: `/` (Dashboard) and `/ideas/:id` (Idea page).
- The web app uses only the public API.

### Domain model

An **Idea** has these fields:

| Field | Rules |
|---|---|
| `id` | UUIDv7, assigned by the server |
| `title` | required, 1–120 chars, trimmed |
| `shortDescription` | required, 1–280 chars, trimmed |
| `kind` | required: `startup` \| `product` \| `tool` \| `other` |
| `status` | `raw` \| `exploring` \| `building` \| `shipped` \| `shelved` \| `rejected`; defaults to `raw`; any transition allowed |
| `tags` | ≤ 20 unique, normalised strings (lowercase, trimmed, internal whitespace → `-`), each 1–40 chars |
| `source` | 1–100 chars; defaults to `manual`; set at creation, read-only afterwards |
| `pitch`, `targetAudience`, `gap`, `risks`, `whyBuild`, `whyNotBuild`, `usp` | optional markdown, each ≤ 20,000 chars; empty string is stored as null |
| `competitors` | ≤ 50 ordered entries of `{ name (1–120), url? (http/https), notes? (≤ 2,000 markdown) }` |
| `links` | ≤ 20 ordered entries of `{ label (1–120), url (http/https) }` |
| `archived` | boolean, default false |
| `version` | integer, starts at 1, +1 on every change to the Idea |
| `createdAt`, `updatedAt` | ISO 8601 UTC, set by the server |

- **Priority order** is stored as a sortable position key on each Idea (fractional/lexicographic ranking stored as text). A move only rewrites the moved Idea's key, which stays portable to Postgres. New Ideas get a key after the current last one. Archived Ideas keep their key.
- Duplicates are allowed. There's no uniqueness rule on titles.
- No owner field in v1. The model must not stop one being added later (ADR 0001 / Q1).

### Storage (ADR 0002)

- A storage module exposes a small interface, roughly: list Ideas (filters, sort, search, pagination), get Idea, create Idea, update Idea (with expected version), move Idea (before/after another Idea), set archived, delete Idea, list Tags with counts, write a backup snapshot, run migrations. No other module touches SQL.
- v1 has one implementation, on SQLite in WAL mode, stored in the configured data directory. It uses portable column types only: text, integer and timestamps stored as ISO text. Tags, Competitors and Links live in their own tables (Idea → many), not in JSON columns, so filtering stays portable.
- Text search is a case-insensitive substring match over title, Short description and Pitch. That's good enough for one user's few hundred Ideas.
- Migrations run automatically at startup. If any migration is pending, the database file is first copied to a timestamped backup in the data directory.
- The backup snapshot uses SQLite's online backup mechanism (or an equivalent consistent snapshot). It never copies the live file directly.

### API contract (ADR 0003)

Base path: `/api/v1`. JSON throughout. Errors use `application/problem+json` (RFC 9457), and validation errors include an `errors` array of `{ field, message }`.

| Method & path | Purpose |
|---|---|
| `GET /ideas` | List. Query: `kind`, `status`, `tag`, `source` (each repeatable), `q` (search), `archived` (`false` by default, `true`, `all`), `sort` (`priority` default, `created`, `updated`, `title`, `status`), `order` (`asc`/`desc`), `limit` (default 50, max 200), `offset`. Returns `{ items, total, limit, offset }`. |
| `POST /ideas` | Create. Body: an Idea minus server-assigned fields; `source` optional. Returns 201 with the Idea. |
| `GET /ideas/:id` | Get one Idea. 404 if missing. |
| `PATCH /ideas/:id` | Partial update. Body must include `version`. 409 if it doesn't match the stored version. `source`, `id` and timestamps can't be changed. Returns the updated Idea. |
| `POST /ideas/:id/move` | Reorder. Body: `{ before: id }` or `{ after: id }`, placing this Idea directly before/after that one in the overall Priority order. |
| `POST /ideas/:id/archive`, `POST /ideas/:id/restore` | Archive / restore. |
| `DELETE /ideas/:id` | Permanently delete. 409 if the Idea isn't Archived. |
| `GET /tags` | All Tags in use, with counts (for suggestions and filters). |
| `GET /backup` | Download a consistent SQLite snapshot as `idea-manager-<UTC timestamp>.sqlite`. |
| `GET /health` | Liveness. Always unauthenticated. |
| `GET /openapi.json` | OpenAPI 3.1 spec, generated from the shared schemas. |

- Filter semantics: values of the same filter are OR-ed (`status=raw&status=exploring`), and different filters are AND-ed. Several `tag` values are AND-ed: an Idea must have every listed Tag.
- Sorting by `status` follows lifecycle order (Raw → Exploring → Building → Shipped → Shelved → Rejected). Title sorting is case-insensitive. Ties break on Priority order.
- Move, archive, restore and status changes all bump `version` and `updatedAt`. Move doesn't require `version`, since it only changes order.
- **Auth:** when `IDEA_MANAGER_API_TOKEN` is set, every `/api/v1/*` request except `/health` must send `Authorization: Bearer <token>` (constant-time comparison), or gets 401. Static web assets are never protected. The web app shows a token prompt on 401 and keeps the token in local storage.
- **CORS:** no cross-origin access unless `IDEA_MANAGER_CORS_ORIGINS` (comma-separated) lists origins.

### Configuration

Environment variables with defaults: `IDEA_MANAGER_HOST` (`127.0.0.1`), `IDEA_MANAGER_PORT` (`8080`), `IDEA_MANAGER_DATA_DIR` (a `data` folder next to the app), `IDEA_MANAGER_API_TOKEN` (unset), `IDEA_MANAGER_CORS_ORIGINS` (unset), `IDEA_MANAGER_LOG_LEVEL` (`info`). There's no config file. Logs are structured JSON on stdout.

### Frontend (ADR 0004)

- Design tokens are CSS custom properties, with light and dark sets, used by CSS Modules. Interactive widgets (menus, dialogs, selects, combobox for Tags, toggle) are built on unstyled accessible primitives. Icons come from one outline set and are used only where they're clearer than words.
- Typefaces: Atkinson Hyperlegible Next (UI, body) and Literata (Idea titles, rendered long-form fields), both bundled as official, unmodified files with their OFL.txt.
- Markdown is rendered safely: raw HTML stripped or sanitised, links open in a new tab with `rel="noopener noreferrer"`. Agents write these fields, so they're untrusted input.
- Header: app name ("Idea Manager"), search, Add idea, and a menu with the theme toggle and Export.
- Keyboard: `n` new, `/` search, `j`/`k` move, `Enter` open, `e` edit, `Esc` back/cancel, `Alt+↑/↓` reorder. Shortcuts are ignored while typing in a field.
- Conflicts: on a 409 from save, the editor keeps your changes and shows "This idea changed since you opened it", with options to reload (discarding your changes) or copy your text out first.
- Data refetches when the window regains focus. Reorders update the list immediately and roll back if the server rejects them.
- Copy is in sentence case with active verbs ("Add idea", "Save changes", "Archive", "Restore", "Delete permanently"), and success messages reuse the same verb ("Archived").

### Packaging, CI and release

- Docker: a multi-stage build with a small runtime image, listening on `0.0.0.0` inside the container, the data directory as a volume, and a healthcheck on `/health`. Built for `linux/amd64` and `linux/arm64`.
- GitHub Actions **CI** on push and PR: install (frozen lockfile), lint, typecheck, unit + API tests, Playwright e2e against a production build, Docker build (no push).
- GitHub Actions **Release** on `v*` tags: multi-arch build and push to GitHub Container Registry, tagged with the version and `latest`.
- **Dependabot** for npm, GitHub Actions and Docker.
- The README covers running locally, Docker usage, every environment variable, the warning about exposing the port without a token, and the manual restore steps (stop the server, put the snapshot in the data directory as the database file, start the server).

## Testing Decisions

- Good tests exercise behaviour through public seams only, never internals. A test that would break when we refactor without changing behaviour is a bad test.
- **Seam 1, HTTP API (the main one):** start the real server in-process against a fresh temporary SQLite database, and call it over HTTP. This covers create/read/update/delete, every validation limit, Tag normalisation, version conflicts (409), archive-before-delete, move semantics (including moving inside a filtered subset and moving relative to Archived Ideas), filter/sort/search/pagination combinations, auth on/off, CORS on/off, Problem Details shapes, the backup download being a valid SQLite database containing the data, and migrations creating a backup copy.
- **Seam 2, browser (a few flows):** Playwright against a production build, covering: add an Idea quickly; fill in details and see the empty-spot prompts disappear; edit with an unsaved-changes guard; reorder by drag and by keyboard; filter + search survives reload through the URL; archive → restore → delete; the 409 conflict message; the token prompt when the server requires one.
- **Unit tests** only for pure logic with many edge cases: Tag normalisation, position-key generation between two keys, and query-string ↔ filter-state mapping.
- Automated accessibility checks (axe) run inside the Playwright flows in both themes. Colour contrast for every token pair is checked once when the palette is implemented.
- There's no prior art in the repo yet. These tests set the pattern.

## Out of Scope

- Multiple users, login, owner field, and named or revocable API tokens.
- Postgres support (v2; storage interface prepared, ADR 0002) and its backup format.
- The desktop webview wrapper (v2; ADR 0001).
- An MCP server (v2; would wrap the REST API).
- Revision history of Ideas.
- JSON or markdown export/import and a restore endpoint (manual restore only).
- Scores or ratings (effort, impact, excitement).
- Bulk actions (multi-select archive or Status change).
- Live push updates (WebSocket/SSE); refetch on focus instead.
- Duplicate detection.
- Localisation (English only).
- Rate limiting (single user, localhost default).
- A real product name and wordmark ("Idea Manager" is the working name).

## Further Notes

- The design session that produced this spec covered Q1–Q72. Every decision in it is either here, in `GLOSSARY.md`, or in ADRs 0001–0004.
- Small calls made while writing this spec (not discussed explicitly), easy to change: default port 8080; the `IDEA_MANAGER_` env-var prefix; Tag filters AND-ed together; move not requiring `version`; per-field length limits for Competitor and Link entries; the 1–40 character Tag length.
- Set `git config user.name` before the first commit. The repo is initialised on `main` with an MIT LICENSE.
