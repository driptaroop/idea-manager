# 06: Dashboard sort, filter and search

**What to build:** The user can sort, filter and search the Dashboard. The view lives in the URL, so it survives reloads and bookmarks. External apps get the same list semantics, paginated.

**Blocked by:** 05

**Status:** done

- [x] `GET /api/v1/ideas` supports `kind`, `status`, `tag`, `source` (each repeatable), `q`, `sort` (`priority` | `created` | `updated` | `title` | `status`), `order` (`asc`/`desc`), `limit` (default 50, max 200) and `offset`, and returns `{ items, total, limit, offset }`
- [x] Repeated values of one filter are OR-ed; different filters are AND-ed; several `tag` values are AND-ed
- [x] `q` is a case-insensitive substring match over title, Short description and Pitch
- [x] Status sorts in lifecycle order (Raw → Exploring → Building → Shipped → Shelved → Rejected). Title sorting is case-insensitive. Ties break on Priority order (until 07 lands, ties break on creation order)
- [x] Dashboard controls for sort, the Kind/Status/Tag/Source filters and search. All of it is held in the URL query string, and back/reload/bookmark restore the view
- [x] Dashboard refetches when the window regains focus
- [x] Empty Dashboard (no Ideas at all) shows a short message and an "Add idea" button. "No Ideas match these filters" shows a way to clear the filters
- [x] Unit tests for query-string ↔ filter-state mapping. API tests for every filter, sort, search and pagination combination listed above. Playwright: filter + search survive reload

## Comments

Implementation notes:

- **One query module** (`packages/shared/src/query.ts`): `readIdeaQuery` / `writeIdeaQuery` are used by both `GET /ideas` and the Dashboard's URL, so the two read parameters identically.
  - The API answers 422 with every problem. The Dashboard drops bad values and carries on.
  - `writeIdeaQuery` leaves out defaults, so the default view is just `/` and equal views have equal URLs.
  - Unknown parameters are rejected (e.g. `tags=`), so a typo can't silently widen a list an agent reads. Ticket 08 must add `archived` to the known parameters.
- **Default order per sort:** newest first for `created` and `updated`, ascending for the rest. `order` overrides it. Ties always fall back to Priority order, top first. Until ticket 07, that's creation order (marked `shortcut:` in `sqlite.ts`).
- **Search** is case-insensitive beyond ASCII. SQLite's `lower()` and `LIKE` only fold ASCII, so a custom `fold()` SQL function (NFC + `toLowerCase`) does it, and `instr` matches, so `%` and `_` are plain characters. Title sorting uses the same fold. A Postgres version would use `ILIKE` or `lower()` there.
- **Added `GET /api/v1/sources`** (not in the original API table): Sources with counts, the same shape as `/tags`, for the Source filter menu.
- **Dashboard:**
  - Filter menus (Radix checkbox menus that stay open, so several can be picked in a row). Sort select plus a direction button labelled in plain words ("Newest first", "A to Z", "Raw first").
  - Removable chips for each active filter, with a count of matches.
  - It loads 200 at a time, with "Show more" past that, and refetches on window focus or when the tab becomes visible. Only the newest request may update the list.
- **Header search:** on the Dashboard it filters as you type (250 ms debounce). The first keystroke adds a history entry and refining replaces it, so Back returns to the unsearched list. From an Idea page it goes to the Dashboard with the search applied.
- **Refactor:** the drop-down menu styles moved into a shared `Menu.module.css`, now used by the header, the Status menu and the filters.
