# 03: Idea page and editing

**What to build:** Clicking an Idea opens its Idea page, a read-only catalogue card with every detail in a fixed spot. The user can edit everything (including Status) with the same form used for adding. Stale saves are caught instead of overwriting someone else's changes.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] `GET /api/v1/ideas/:id` (404 Problem Details when missing)
- [ ] `PATCH /api/v1/ideas/:id`: partial update with a required `version`. 409 when the version is stale. `source`, `id` and timestamps can't be changed. Every change increments `version` and updates `updatedAt`
- [ ] Long fields Pitch, Target audience, Gap, Risks, Why build, Why not build and USP: optional markdown, ≤ 20,000 chars each, empty stored as null
- [ ] Idea page at `/ideas/:id`: title in Literata, Status stamp, Kind, Source, created/updated dates, and every long field in a fixed, labelled spot with rendered markdown
- [ ] Markdown rendering is safe: raw HTML stripped or sanitised, links open in a new tab with `rel="noopener noreferrer"`
- [ ] Each empty spot shows a ruled line and a short prompt (e.g. "Gap: What isn't being solved today?"). Clicking it opens editing at that field
- [ ] Edit button switches to the same form used for adding. Each long field has a Write/Preview toggle
- [ ] The add form gains an "Add details" section that expands to all long fields
- [ ] Status can be changed to any other Status. The new stamp lands with one ~150 ms press-down, which is off under reduced motion
- [ ] Leaving the editor with unsaved changes asks for confirmation (in-app navigation and browser unload)
- [ ] On a 409 the editor keeps the user's text and shows "This idea changed since you opened it", with options to reload or copy their text first
- [ ] API tests: get/404, patch, version conflict, immutable fields, long-field limits. Playwright: open an Idea, fill a detail through its empty-spot prompt, edit with the unsaved-changes guard, and the 409 conflict message
