# 03: Idea page and editing

**What to build:** Clicking an Idea opens its Idea page, a read-only catalogue card with every detail in a fixed spot. The user can edit everything (including Status) with the same form used for adding. Stale saves are caught instead of overwriting someone else's changes.

**Blocked by:** 02

**Status:** done

- [x] `GET /api/v1/ideas/:id` (404 Problem Details when missing)
- [x] `PATCH /api/v1/ideas/:id`: partial update with a required `version`. 409 when the version is stale. `source`, `id` and timestamps can't be changed. Every change increments `version` and updates `updatedAt`
- [x] Long fields Pitch, Target audience, Gap, Risks, Why build, Why not build and USP: optional markdown, ≤ 20,000 chars each, empty stored as null
- [x] Idea page at `/ideas/:id`: title in Literata, Status stamp, Kind, Source, created/updated dates, and every long field in a fixed, labelled spot with rendered markdown
- [x] Markdown rendering is safe: raw HTML stripped or sanitised, links open in a new tab with `rel="noopener noreferrer"`
- [x] Each empty spot shows a ruled line and a short prompt (e.g. "Gap: What isn't being solved today?"). Clicking it opens editing at that field
- [x] Edit button switches to the same form used for adding. Each long field has a Write/Preview toggle
- [x] The add form gains an "Add details" section that expands to all long fields
- [x] Status can be changed to any other Status. The new stamp lands with one ~150 ms press-down, which is off under reduced motion
- [x] Leaving the editor with unsaved changes asks for confirmation (in-app navigation and browser unload)
- [x] On a 409 the editor keeps the user's text and shows "This idea changed since you opened it", with options to reload or copy their text first
- [x] API tests: get/404, patch, version conflict, immutable fields, long-field limits. Playwright: open an Idea, fill a detail through its empty-spot prompt, edit with the unsaved-changes guard, and the 409 conflict message

## Comments

Implementation notes:

- **Storage:** migration 2 adds the seven long-field columns. An existing database is backed up first, as for every migration. The migration tests now run the real migrations (`MIGRATIONS` is exported) instead of a hand-copied v1 table.
- **Updates:** a single `UPDATE … WHERE id = ? AND version = ?` makes the version check atomic. A test fires three PATCHes from the same version at once and checks that exactly one wins. A PATCH that changes nothing returns the Idea unchanged, with no version bump.
- **Errors:** read-only fields (`id`, `source`, `archived`, `createdAt`, `updatedAt`) get the error "Can't be changed", not "Unknown field", so API clients learn why. A 409 carries `currentVersion`.
- **Routing:** a small router (`apps/web/src/router.ts`) instead of a library, because the app has two pages and needs navigation blocking. Back/forward can't be cancelled, so a refused back navigation pushes the old URL back.
- **Markdown:** `react-markdown` + `remark-gfm`. Raw HTML is skipped and images are not rendered (no requests to other sites from text an agent wrote). Only http(s) and mailto links survive; any other link shows as plain text. The e2e test covers `<img onerror>` and `javascript:` links.
- **Form:** `AddIdeaForm` became `IdeaForm` (`mode: "create" | "edit"`). Edit sends only the fields that changed. On a 409, "Copy my changes" copies the changed fields as markdown sections.
- **Layout:** on the Idea page, Kind sits in the card's margin column, matching the Dashboard rows. The whole Dashboard row is clickable through a stretched title link. The app name in the header is now a link home, so the Dashboard's page heading is a visually hidden "All ideas" h1.
