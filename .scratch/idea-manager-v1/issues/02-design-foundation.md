# 02: Design foundation

**What to build:** The Dashboard looks and feels like the card catalogue from ADR 0004, in light and dark themes. It also sets up the tokens, fonts and primitives every later UI ticket uses.

**Blocked by:** 01

**Status:** ready-for-agent

- [x] Design tokens (colour, type scale, spacing, radii) as CSS custom properties with light and dark sets using the ADR 0004 palette, used through CSS Modules
- [x] Theme follows the system setting by default. A manual toggle (light / dark / system) in the header menu is remembered
- [x] Atkinson Hyperlegible Next (UI, body) and Literata (titles, long-form) bundled as the official, unmodified files with their OFL.txt, with no CDN requests
- [x] Unstyled accessible primitives set up for menus, dialogs, selects and toggles. One outline icon set, used only where an icon is clearer than a word
- [x] Header: "Idea Manager", Add idea button, and a menu (the theme toggle for now)
- [x] Dashboard rows in the card-catalogue style: Kind as plain text at the front, then title, Short description, Status stamp and date updated
- [x] Status stamp component: outlined, rotated −2°, in the Status colour, always showing the Status word
- [x] Colour is used only for Status and the single accent (links, focus, primary action)
- [x] Visible keyboard focus everywhere, and no page-load or hover animations

## Comments

**Implementation notes (2026-12-12):**
- Each colour token is one `light-dark()` value. "Match system" leaves `color-scheme` alone, and Light/Dark set `html[data-theme]`. A tiny inline script in `index.html` applies the saved choice before first paint.
- The palette was checked against WCAG: every text colour is ≥ 4.5:1 on the card surface in both themes. Light Building changed from `#B7791F` (3.4:1) to `#8E5C12`. The dark-theme Status colours are new. ADR 0004 is updated.
- Fonts come via Fontsource (`@fontsource-variable/*`): Google Fonts' web subsets, not the original font files. The build emits each OFL licence to `/licenses/`. ADR 0004 records this.
- Primitives: `radix-ui` (the header menu uses its DropdownMenu, with keyboard support and focus return). Icons: `lucide-react`. The Kind field stays a native `<select>`, which is accessible and better on phones. Radix is there for dialogs and comboboxes in later tickets.
- The Dashboard is a single ruled card, with Kind in a margin column divided by a vertical rule. Below 40rem, Kind and the stamp move above the title. The add form is a blank catalogue card, with labels in the margin and answers on ruled lines.
- Reviewed in screenshots (light, dark, 375 px mobile, form with errors, open menu). An empty Kind now says "Required" rather than "Must be one of…".
- Tests: `e2e/design.spec.ts` covers the theme default, forcing and persistence; keyboard use of the menu; row contents including the stamp word; and fonts loading from the same origin with their licences served.
