# 08: Archive, restore and delete

**What to build:** The user can archive Ideas to declutter the Dashboard, find them again with "show archived", restore them to their old place, and permanently delete only Archived Ideas.

**Blocked by:** 06

**Status:** done

- [x] `POST /api/v1/ideas/:id/archive` and `/restore` bump `version`/`updatedAt` and keep Status and the Priority order position unchanged
- [x] `DELETE /api/v1/ideas/:id` returns 409 Problem Details unless the Idea is Archived. Deleting removes its Tags, Competitors and Links
- [x] `GET /ideas` takes `archived=false` (default) | `true` | `all`
- [x] Dashboard has a "show archived" toggle kept in the URL. Archived rows are visibly marked
- [x] Idea page actions: Archive, Restore, and (for Archived Ideas only) Delete permanently with a confirmation dialog. Success messages reuse the verb ("Archived", "Restored", "Deleted")
- [x] API tests: archive/restore keep Status and position, delete rejected when not Archived, delete cascades. Playwright: archive → restore → archive → delete

## Comments

- **API:** `POST /ideas/:id/archive` and `/restore` need no `version` (like move, they change nothing an edit could lose). Archiving an Archived Idea, or restoring a listed one, is a no-op that returns the Idea unchanged, with no version bump. `DELETE /ideas/:id` answers 204, 404, or 409 "Idea isn't archived" with a detail saying to archive first. Tags, Competitors and Links go with the Idea through the existing `ON DELETE CASCADE` keys.
- **List query:** `archived` (`false` default, `true`, `all`) is a known, single-value parameter in the shared query reader, so the Dashboard URL and the API read it the same way. It doesn't count as a filter for `isFiltered` (it changes which Ideas exist in the view, not a narrowing the "Clear filters" button should undo). Tag and Source counts still include Archived Ideas.
- **Dashboard:** "Show archived" is a checkbox in the toolbar that sets `archived=all`. Archived rows get greyed title and description plus a dashed "Archived" label beside the Status stamp; colour stays for Status only. When the default view is empty but Archived Ideas exist, the empty state says "Every idea is archived (n)" with a "Show archived" button instead of the first-run prompt.
- **Idea page:** "Archive" sits next to "Edit". An Archived Idea shows a hatched strip at the top of the card with "Restore" and "Delete permanently". Delete opens a Radix AlertDialog (focus starts on Cancel and returns to the trigger). If the server refuses because the Idea was restored elsewhere meanwhile, the dialog stays open with the reason, and the page reloads when it closes. After a delete the app goes to the Dashboard, which shows "Deleted “title”.".
- **Tests:** `apps/server/test/archive.test.ts` (Status, lists and position kept; list views; no-ops; 404s; 409 before delete; cascade checked in the tables; OpenAPI). `e2e/archive.spec.ts`: archive → restore → archive → delete, and a refused delete.
