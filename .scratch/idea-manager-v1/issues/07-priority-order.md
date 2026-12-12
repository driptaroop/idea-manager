# 07: Priority order

**What to build:** The user drags Ideas (or uses Alt+↑/↓) into their own Priority order, which is the default sort. Dragging in a filtered view places the Idea next to its visible neighbour in the overall order. New Ideas join at the bottom.

**Blocked by:** 06

**Status:** done

- [x] Each Idea has a text position key (fractional/lexicographic ranking). New Ideas get a key after the current last. A migration assigns keys to existing Ideas in creation order
- [x] `POST /api/v1/ideas/:id/move` with `{ before: id }` or `{ after: id }` rewrites only the moved Idea's key. It bumps `version`/`updatedAt` but doesn't require `version`. Moving relative to an Archived Idea is allowed
- [x] `sort=priority` is the default for the API and the Dashboard, and every other sort breaks ties by it
- [x] Drag to reorder on the Dashboard, with a drag handle: the dragged row lifts and the others make room (no motion under reduced motion)
- [x] Alt+↑/↓ on a focused row moves it one place, with the change announced to screen readers
- [x] In a filtered view, dropping above/below a visible neighbour calls move relative to that neighbour
- [x] Moves show immediately and roll back with an error message if the server rejects them
- [x] Unit tests for key generation between two keys (including the edges and many repeated inserts at the same spot). API tests for move semantics, including in a filtered subset. Playwright: reorder by drag and by keyboard, persisted after reload

## Comments

Implementation notes:

- **Position keys** come from `fractional-indexing` (base-62 text keys, compared byte by byte). They're wrapped in `apps/server/src/storage/position.ts`, which also refuses bounds given in the wrong order: the library would quietly swap them, and here that can only mean a bug. A unique index on `ideas.position` backs this up. On Postgres the column needs `COLLATE "C"`.
- **Migration 5** is the first one written as code rather than SQL. It gives existing Ideas keys in creation order, which is the order they were already shown in. `MIGRATIONS` now takes SQL or a function.
- **Keys stay internal.** They aren't part of the Idea in the API, so clients reorder only through `move` and the key format can change later.
- **Move:**
  - The new key goes between the target and its neighbour on the far side, in the order of all Ideas, Archived ones included. The moved Idea itself is left out of that lookup.
  - Moving an Idea to where it already is changes nothing visible. It still bumps the version.
  - A missing target or the Idea itself gives 422 on the `before`/`after` field. An unknown Idea gives 404.
- **Dashboard:**
  - Reordering is offered only when sorted by Priority. Under other sorts a drag has no meaning.
  - When Priority is sorted bottom first, before and after are swapped.
  - A drop or Alt+↑/↓ names the visible neighbour at the new spot, so a move in a filtered view lands next to the Ideas you can see.
  - The list updates at once. If the server refuses, it rolls back, shows an alert and reloads.
  - Screen readers hear titles and positions during a drag, not ids. Focus stays on the row after a keyboard move.
- **Drag and drop:** `@dnd-kit/react` 0.5.3. 0.5.4 was released the same day, inside pnpm's default minimum release age, so I used the previous release rather than add an exclusion. The rows below the dragged card make room as it moves (turned off under reduced motion), and the moved card lifts with a shadow. dnd-kit leaves an invisible copy in the old spot, and the styles leave that copy out of the lift.
- **Bundle:** the web bundle was already over Vite's 500 kB warning (629 kB) before this ticket. dnd-kit adds about 117 kB (38 kB gzipped). It's worth splitting later.
