# 11: Keyboard shortcuts

**What to build:** The user can capture, browse, open and edit Ideas without the mouse.

**Blocked by:** 03, 06

**Status:** done

- [x] `n` opens the add form, `/` focuses search, `j`/`k` move focus through Dashboard rows, `Enter` opens the focused Idea, `e` edits the open Idea, `Esc` cancels editing or goes back to the Dashboard
- [x] Shortcuts are ignored while focus is in a text field, textarea or combobox, and don't clash with screen-reader or browser shortcuts
- [x] Focused row is clearly visible, and focus goes back to the previously focused row when returning to the Dashboard
- [x] Shortcuts are discoverable (e.g. listed in the header menu or a `?` help dialog)
- [x] Playwright: full keyboard-only flow (add, browse, open, edit, back)

## Comments

- **One hook:** `useShortcut(key, handler, enabled)` in `apps/web/src/shortcuts.ts` listens on the document and skips the key when Ctrl, Alt or Meta is held, when focus is in a text input, textarea, select, contenteditable or a combobox/listbox, when the event target is inside a menu or dialog, or when any dialog is open. So browser shortcuts and screen-reader commands keep working (screen readers in browse mode keep plain letters anyway). `SHORTCUTS` there is the one list the help dialog renders.
- **Keys:** `n` opens the add form (from an Idea page it goes to the Dashboard first); `/` selects the search box; `j`/`k` move focus through the row links (from outside the list: first/last; they stop at the ends); `Enter` is the link's own; `e` edits the open Idea; `Esc` on an Idea page goes back to the Dashboard; `?` opens the help dialog, also in the header menu as "Keyboard shortcuts". `aria-keyshortcuts` is on the Add idea button, search box and menu item.
- **Esc in forms:** handled on the add/edit form itself, so it works from inside any field. An expanded Tag suggestion list takes Esc first. With unsaved changes it asks "Leave without saving?" first, since Esc is easy to press by accident; the Cancel button keeps its existing behaviour (no question).
- **Back to the same view and row:** the router remembers the last Dashboard URL, so Esc and the "All ideas" link return to it with filters and search kept. The Dashboard puts focus back on the row of the Idea you came from; `n` from an Idea page skips that so the title field keeps focus (a bug the e2e flow caught).
- **Tests:** `e2e/keyboard.spec.ts` (keyboard-only add, browse, open, edit with the Esc confirmation, back to the same row and URL; `/`, `?` and letters typed in fields; `n` from an Idea page).
