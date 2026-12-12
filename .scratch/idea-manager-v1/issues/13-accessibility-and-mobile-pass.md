# 13: Accessibility and mobile pass

**What to build:** The finished v1 meets WCAG 2.2 AA in both themes, adding Ideas works well on a phone, and the e2e suite covers every core flow in the spec.

**Blocked by:** 04, 07, 08, 10, 11

**Status:** done

- [x] axe accessibility checks run in the Playwright flows in both light and dark themes, with no violations
- [x] Every token colour pair (text, Status stamps, accent, rules on both surfaces) is checked against AA contrast in both themes. Failing values are adjusted and ADR 0004's palette table is updated to match
- [x] Reduced motion turns off all motion (drag lift, stamp press)
- [x] Dashboard and Idea page are usable at 375 px wide. The add form is comfortable on a phone (touch targets, no horizontal scroll)
- [x] Any spec Playwright flow not already covered by earlier tickets is added, and the full suite passes in CI

## Comments

Done.

- **axe** (`@axe-core/playwright`, WCAG 2.0–2.2 A/AA tags). `e2e/axe.ts` checks every state in both themes:
  - Dashboard rows, the filter and header menus, no matches, and the add form with errors.
  - Idea page, the Status menu, editing, an archived Idea, and the delete dialog.
  - The shortcuts dialog and the token prompt.
  - The 375px screens.

  One real violation: an open Radix drop-down menu set `aria-hidden` on `#root` while it still held focusable controls. The three drop-down menus are now `modal={false}`. Esc, Tab and clicking outside still close them.
- **Contrast.** `e2e/contrast.spec.ts` resolves every token from the live CSS in each theme and computes WCAG ratios:
  - Text colours (ink, muted, accent, danger, six Statuses) on card and drawer.
  - The primary button, the danger button and the count badge.
  - Control edges and the focus ring at 3:1.

  Dark already passed. Light Raw, Exploring and Shipped fell below 4.5:1 on the drawer (3.98, 4.44, 4.15). Each was darkened a little, keeping its hue.

  Rules (about 1.5:1) left text fields with no visible edge (1.4.11). A new `--edge` token fixes this: a border on the search box, Sort select and token field, and a writing line under each Idea form field. ADR 0004's palette now lists Edge, On accent and Danger, with the reasons.
- **Reduced motion.** The stamp press drops from 150ms to none. dnd-kit already honours the setting: the test counts the animations it starts during a drag. There is one 250ms drop normally, and none under reduced motion.
- **375px.** `e2e/mobile.spec.ts` covers the Dashboard, adding by tap, the Idea page and the edit form. It fails on sideways scroll, on controls under 24×24 (2.5.8; inline links in text are exempt), and on any axe violation. Fixes:
  - "Clear filters" was 20px tall.
  - Tag remove × buttons were 20×20.
  - Long code blocks and new table wrappers scroll inside themselves and are focusable, so the keyboard can scroll them.
- **Flows.** Every spec flow was already covered. Running the suite three times exposed five older tests that looked for their Idea on an unfiltered Dashboard, which other tests had filled. They now search for it.
