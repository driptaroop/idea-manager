# Card-catalogue design language, colour reserved for Status

The UI is designed like a library card catalogue. The Dashboard is a dense, ruled index with one Idea per row, not a grid of cards. The Idea page is a filled-in card where every detail has a fixed, labelled spot, and empty spots show a short prompt, so unfinished thinking is visible. We chose this over a dark "workbench" look (worn out for dev tools, and wrong for Startup Ideas) and a neutral Linear-style tool (calm, but easy to mistake for any other app).

## Rules a future change shouldn't quietly break

- **Colour means Status, nothing else.** Everything except the Status stamps is in ink and paper tones, with one blue accent for links, focus and the primary action. Kind is plain text and Tags are ink outlines. Adding colour to Kind or Tags would make Status harder to read at a glance.
- **The Status stamp is the one memorable element.** It's an outlined, slightly rotated mark in the Status colour that always includes the word, so Status never relies on colour alone. Everything around it stays plain.
- **Motion only answers your actions:** dragging, and the stamp landing when Status changes. No load or hover animations, and all of it is off when the system's reduced-motion setting is on.
- **Type:** Atkinson Hyperlegible Next for UI and body text, and Literata (with optical sizing) for Idea titles and the rendered long-form fields. Both are SIL OFL 1.1. They ship bundled through Fontsource, never loaded from a CDN, so offline, Docker and desktop all render the same. Fontsource provides Google Fonts' web subsets (split by Unicode range), not the original font files. Each font's OFL licence is served alongside the app at `/licenses/`.
- **Styling:** design tokens are CSS custom properties, with a light and a dark set (the system setting by default, plus a manual toggle), used by plain CSS Modules. Interactive widgets are unstyled accessible primitives (Radix / React Aria style), not a ready-made component kit, so the look stays our own and keyboard and screen-reader support isn't hand-built.
- **Target:** WCAG 2.2 AA in both themes. Every drag action has a keyboard equivalent.

## Palette

Each token is one CSS `light-dark()` value, so the theme is set entirely by `color-scheme`. That's the system setting by default, or forced by the toggle.

| Role | Light | Dark |
|---|---|---|
| Drawer (page) | `#E6EAE8` | `#151B27` |
| Card surface | `#F7F8F5` | `#1D2433` |
| Ink | `#1E2A45` | `#DCE2EC` |
| Muted / rules | `#5C6678` / `#B8C1C8` | `#8D97A8` / `#33405A` |
| Edge (text fields, selects) | `#80868B` | `#67718A` |
| Accent | `#2D4FA0` | `#8FAEF0` |
| On accent | `#FFFFFF` | `#151B27` |
| Danger | `#A63A3A` | `#E68A8A` |

| Status | Light | Dark |
|---|---|---|
| Raw | `#626875` | `#A3AAB6` |
| Exploring | `#2C6C9B` | `#7DB3E0` |
| Building | `#8E5C12` | `#E0A84A` |
| Shipped | `#2C754A` | `#6CC08E` |
| Shelved | `#5A6478` | `#9AA4B8` |
| Rejected | `#A63A3A` | `#E68A8A` |

Every text colour is at least 4.5:1 against both the card surface and the drawer, in both themes, because a hovered row mixes the two under its Status stamp. Light-theme Building was darkened from the original `#B7791F` (3.4:1) to `#8E5C12` (5.3:1). Ticket 13 checked every pair (`e2e/contrast.spec.ts` resolves them from the live CSS) and darkened three light-theme Status colours that fell below 4.5:1 on the drawer: Raw `#6B7280` → `#626875`, Exploring `#2D6FA0` → `#2C6C9B`, Shipped `#2F7D4F` → `#2C754A`, each keeping its hue.

Rules are decoration and stay quiet (about 1.5–1.7:1). Text fields and selects need an edge you can see (WCAG 1.4.11, 3:1), so they get their own Edge token: a border on the search box, Sort select and token field, and a writing line under each field of the Idea form, in keeping with a card you fill in. Buttons keep rule-coloured borders, since their text already says what they are.
