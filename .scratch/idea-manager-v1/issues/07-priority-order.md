# 07: Priority order

**What to build:** The user drags Ideas (or uses Alt+↑/↓) into their own Priority order, which is the default sort. Dragging in a filtered view places the Idea next to its visible neighbour in the overall order. New Ideas join at the bottom.

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] Each Idea has a text position key (fractional/lexicographic ranking). New Ideas get a key after the current last. A migration assigns keys to existing Ideas in creation order
- [ ] `POST /api/v1/ideas/:id/move` with `{ before: id }` or `{ after: id }` rewrites only the moved Idea's key. It bumps `version`/`updatedAt` but doesn't require `version`. Moving relative to an Archived Idea is allowed
- [ ] `sort=priority` is the default for the API and the Dashboard, and every other sort breaks ties by it
- [ ] Drag to reorder on the Dashboard, with a drag handle: the dragged row lifts and the others make room (no motion under reduced motion)
- [ ] Alt+↑/↓ on a focused row moves it one place, with the change announced to screen readers
- [ ] In a filtered view, dropping above/below a visible neighbour calls move relative to that neighbour
- [ ] Moves show immediately and roll back with an error message if the server rejects them
- [ ] Unit tests for key generation between two keys (including the edges and many repeated inserts at the same spot). API tests for move semantics, including in a filtered subset. Playwright: reorder by drag and by keyboard, persisted after reload
