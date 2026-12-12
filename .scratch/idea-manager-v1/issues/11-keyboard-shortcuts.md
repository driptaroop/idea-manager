# 11: Keyboard shortcuts

**What to build:** The user can capture, browse, open and edit Ideas without the mouse.

**Blocked by:** 03, 06

**Status:** ready-for-agent

- [ ] `n` opens the add form, `/` focuses search, `j`/`k` move focus through Dashboard rows, `Enter` opens the focused Idea, `e` edits the open Idea, `Esc` cancels editing or goes back to the Dashboard
- [ ] Shortcuts are ignored while focus is in a text field, textarea or combobox, and don't clash with screen-reader or browser shortcuts
- [ ] Focused row is clearly visible, and focus goes back to the previously focused row when returning to the Dashboard
- [ ] Shortcuts are discoverable (e.g. listed in the header menu or a `?` help dialog)
- [ ] Playwright: full keyboard-only flow (add, browse, open, edit, back)
