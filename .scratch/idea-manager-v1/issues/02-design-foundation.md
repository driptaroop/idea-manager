# 02: Design foundation

**What to build:** The Dashboard looks and feels like the card catalogue from ADR 0004, in light and dark themes. It also sets up the tokens, fonts and primitives every later UI ticket uses.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Design tokens (colour, type scale, spacing, radii) as CSS custom properties with light and dark sets using the ADR 0004 palette, used through CSS Modules
- [ ] Theme follows the system setting by default. A manual toggle (light / dark / system) in the header menu is remembered
- [ ] Atkinson Hyperlegible Next (UI, body) and Literata (titles, long-form) bundled as the official, unmodified files with their OFL.txt, with no CDN requests
- [ ] Unstyled accessible primitives set up for menus, dialogs, selects and toggles. One outline icon set, used only where an icon is clearer than a word
- [ ] Header: "Idea Manager", Add idea button, and a menu (the theme toggle for now)
- [ ] Dashboard rows in the card-catalogue style: Kind as plain text at the front, then title, Short description, Status stamp and date updated
- [ ] Status stamp component: outlined, rotated −2°, in the Status colour, always showing the Status word
- [ ] Colour is used only for Status and the single accent (links, focus, primary action)
- [ ] Visible keyboard focus everywhere, and no page-load or hover animations
