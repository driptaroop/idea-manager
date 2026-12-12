# 05: Tags

**What to build:** The user can tag Ideas, reusing existing Tags through suggestions, and can't create near-duplicates like `Rust` and `rust`.

**Blocked by:** 03

**Status:** done

- [x] Tags normalised on write: trimmed, lowercased, internal whitespace runs → `-`, each 1–40 chars after normalising, ≤ 20 per Idea, duplicates removed. Stored in their own table
- [x] Create and PATCH accept `tags`. PATCH replaces the set
- [x] `GET /api/v1/tags` returns every Tag in use with its Idea count
- [x] Tags shown as small ink-outlined labels on Dashboard rows and the Idea page (no colour)
- [x] Tag field in the editor is an accessible combobox that suggests existing Tags as you type and accepts new ones
- [x] Unit tests for normalisation edge cases. API tests for limits, normalisation on write and `/tags` counts

## Comments

Implementation notes:

- **Normalisation** (`packages/shared/src/tags.ts`): NFC, then trim, `toLowerCase()` (locale-independent, so the same on every machine), then each whitespace run (including no-break spaces) becomes `-`. Hyphens typed by the user are kept as they are, so `dev - tools` is `dev---tools`. Length is counted in characters, so one emoji counts as one. The 20-per-Idea limit is checked after duplicates are removed. Tags come back sorted, since they're a set.
- **Unit tests** live in `packages/shared` (Vitest added there). `pnpm test` runs them with the API tests.
- **Storage:** migration 4 adds `idea_tags (idea_id, tag)`, primary key on both, plus an index on `tag` for ticket 06's filters. `GET /api/v1/tags` returns `{ items: [{ name, count }] }`, most used first, then by name. A Tag no Idea uses any more drops out. Archived Ideas still count until ticket 08 decides otherwise.
- **Combobox:** built on Downshift (`useCombobox` + `useMultipleSelection`), since Radix has no combobox.
  - Existing Tags are suggested first, with how many Ideas use each, and matching ignores hyphens so `devtools` finds `dev-tools`. "Add new Tag" comes last, so Enter reuses an existing Tag rather than starting a near-duplicate.
  - Enter or `,` adds a Tag. Backspace in the empty input removes the last one, and arrow keys move between chips, where Delete removes one. A hint shows the normalised spelling ("Will be saved as “dev-t”").
  - Text typed but not confirmed is added when the field loses focus, so clicking Save straight away keeps it.
- **Downshift pitfalls found while testing** (each has a comment in `TagField.tsx`):
  - Setting the text from `onStateChange` dropped characters for fast typists, because it runs after rendering. The input's own `onChange` sets it now.
  - Downshift's blur handling runs on mouseup, after the Save click has started, so the input's own `onBlur` adds the typed Tag.
  - A custom `onKeyDown` must be called alongside `getDropdownProps`' handler, not passed into it or spread over it. Otherwise Backspace removal or the comma stops working.
