# 06: Dashboard sort, filter and search

**What to build:** The user can sort, filter and search the Dashboard. The view lives in the URL, so it survives reloads and bookmarks. External apps get the same list semantics, paginated.

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] `GET /api/v1/ideas` supports `kind`, `status`, `tag`, `source` (each repeatable), `q`, `sort` (`priority` | `created` | `updated` | `title` | `status`), `order` (`asc`/`desc`), `limit` (default 50, max 200) and `offset`, and returns `{ items, total, limit, offset }`
- [ ] Repeated values of one filter are OR-ed; different filters are AND-ed; several `tag` values are AND-ed
- [ ] `q` is a case-insensitive substring match over title, Short description and Pitch
- [ ] Status sorts in lifecycle order (Raw → Exploring → Building → Shipped → Shelved → Rejected). Title sorting is case-insensitive. Ties break on Priority order (until 07 lands, ties break on creation order)
- [ ] Dashboard controls for sort, the Kind/Status/Tag/Source filters and search. All of it is held in the URL query string, and back/reload/bookmark restore the view
- [ ] Dashboard refetches when the window regains focus
- [ ] Empty Dashboard (no Ideas at all) shows a short message and an "Add idea" button. "No Ideas match these filters" shows a way to clear the filters
- [ ] Unit tests for query-string ↔ filter-state mapping. API tests for every filter, sort, search and pagination combination listed above. Playwright: filter + search survive reload
