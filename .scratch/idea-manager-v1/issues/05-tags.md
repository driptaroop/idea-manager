# 05: Tags

**What to build:** The user can tag Ideas, reusing existing Tags through suggestions, and can't create near-duplicates like `Rust` and `rust`.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Tags normalised on write: trimmed, lowercased, internal whitespace runs → `-`, each 1–40 chars after normalising, ≤ 20 per Idea, duplicates removed. Stored in their own table
- [ ] Create and PATCH accept `tags`. PATCH replaces the set
- [ ] `GET /api/v1/tags` returns every Tag in use with its Idea count
- [ ] Tags shown as small ink-outlined labels on Dashboard rows and the Idea page (no colour)
- [ ] Tag field in the editor is an accessible combobox that suggests existing Tags as you type and accepts new ones
- [ ] Unit tests for normalisation edge cases. API tests for limits, normalisation on write and `/tags` counts
