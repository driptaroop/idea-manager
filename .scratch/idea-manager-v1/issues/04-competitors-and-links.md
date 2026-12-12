# 04: Competitors and Links

**What to build:** The user can record Competitors (name, optional link, notes on how it differs) and Links (label + URL) on an Idea, and edit, reorder and remove them. External apps can set them through the API.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Competitors: ≤ 50 ordered entries of `{ name (1–120), url? (http/https only), notes? (≤ 2,000 chars markdown) }`, stored in their own table
- [ ] Links: ≤ 20 ordered entries of `{ label (1–120), url (http/https only) }`, stored in their own table
- [ ] Create and PATCH accept both lists. PATCH replaces a list as a whole, and order is preserved
- [ ] Idea page shows Competitors (name linked when a URL exists, notes rendered as safe markdown) and Links in fixed spots, with empty-spot prompts when there are none
- [ ] The editor can add, edit, reorder (with a keyboard alternative) and remove entries in both lists
- [ ] API tests: limits, URL validation (rejecting `javascript:` and other schemes), order preserved, replace-on-PATCH
