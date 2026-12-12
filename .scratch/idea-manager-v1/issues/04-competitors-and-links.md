# 04: Competitors and Links

**What to build:** The user can record Competitors (name, optional link, notes on how it differs) and Links (label + URL) on an Idea, and edit, reorder and remove them. External apps can set them through the API.

**Blocked by:** 03

**Status:** done

- [x] Competitors: ≤ 50 ordered entries of `{ name (1–120), url? (http/https only), notes? (≤ 2,000 chars markdown) }`, stored in their own table
- [x] Links: ≤ 20 ordered entries of `{ label (1–120), url (http/https only) }`, stored in their own table
- [x] Create and PATCH accept both lists. PATCH replaces a list as a whole, and order is preserved
- [x] Idea page shows Competitors (name linked when a URL exists, notes rendered as safe markdown) and Links in fixed spots, with empty-spot prompts when there are none
- [x] The editor can add, edit, reorder (with a keyboard alternative) and remove entries in both lists
- [x] API tests: limits, URL validation (rejecting `javascript:` and other schemes), order preserved, replace-on-PATCH

## Comments

Implementation notes:

- **Storage:** migration 3 adds `competitors` and `links` tables keyed by `(idea_id, position)`, with `ON DELETE CASCADE`. Creating or updating an Idea writes it and its lists in one transaction. The Dashboard list loads every entry in two queries, not one per Idea.
- **API:** a PATCH that sends a list replaces it whole and bumps the version, like any other change. A PATCH that leaves a list out doesn't touch it, and `[]` clears it. Blank `url` and `notes` on a Competitor are stored as null. Error paths name the entry, e.g. `competitors.2.url`.
- **URLs:** checked with Zod's `z.url({ protocol: /^https?$/i })`, so `javascript:`, `data:`, `mailto:` and scheme-less addresses are rejected on the server and in the form. The OpenAPI schema says "An http or https link".
- **Editor:** reordering uses Move up and Move down buttons on each entry, rather than drag and drop. They work the same with a mouse, touch or keyboard. Focus stays on the moved entry's button and the move is announced ("ag moved to position 1 of 3"). Drag and drop arrives with the Priority order in ticket 07, and could be added here too if wanted.
- **Blank entries:** an entry left completely blank is dropped on save, so opening a list from its empty-spot prompt (which starts it with one blank entry) and saving without typing changes nothing. Errors from the server are mapped back to the entry on screen even when a blank entry before it was skipped.
- **Idea page:** the order follows the spec: Pitch, Target audience, Gap, Risks, Competitors, Why build, Why not build, USP, Links. Each Link shows its host next to the label, so a label can't hide where it goes.
