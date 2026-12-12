# 08: Archive, restore and delete

**What to build:** The user can archive Ideas to declutter the Dashboard, find them again with "show archived", restore them to their old place, and permanently delete only Archived Ideas.

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] `POST /api/v1/ideas/:id/archive` and `/restore` bump `version`/`updatedAt` and keep Status and the Priority order position unchanged
- [ ] `DELETE /api/v1/ideas/:id` returns 409 Problem Details unless the Idea is Archived. Deleting removes its Tags, Competitors and Links
- [ ] `GET /ideas` takes `archived=false` (default) | `true` | `all`
- [ ] Dashboard has a "show archived" toggle kept in the URL. Archived rows are visibly marked
- [ ] Idea page actions: Archive, Restore, and (for Archived Ideas only) Delete permanently with a confirmation dialog. Success messages reuse the verb ("Archived", "Restored", "Deleted")
- [ ] API tests: archive/restore keep Status and position, delete rejected when not Archived, delete cascades. Playwright: archive → restore → archive → delete
