# Card-catalogue design language, colour reserved for Status

The UI is designed like a library card catalogue. The Dashboard is a dense, ruled index with one Idea per row, not a grid of cards. The Idea page is a filled-in card where every detail has a fixed, labelled spot, and empty spots show a short prompt, so unfinished thinking is visible. We chose this over a dark "workbench" look (worn out for dev tools, and wrong for Startup Ideas) and a neutral Linear-style tool (calm, but easy to mistake for any other app).

## Rules a future change shouldn't quietly break

- **Colour means Status, nothing else.** Everything except the Status stamps is in ink and paper tones, with one blue accent for links, focus and the primary action. Kind is plain text and Tags are ink outlines. Adding colour to Kind or Tags would make Status harder to read at a glance.
- **The Status stamp is the one memorable element.** It's an outlined, slightly rotated mark in the Status colour that always includes the word, so Status never relies on colour alone. Everything around it stays plain.
- **Motion only answers your actions:** dragging, and the stamp landing when Status changes. No load or hover animations, and all of it is off when the system's reduced-motion setting is on.
- **Type:** Atkinson Hyperlegible Next for UI and body text, and Literata for Idea titles and the rendered long-form fields. Both use SIL OFL 1.1. They ship bundled as the official, unmodified files with their OFL.txt, never loaded from a CDN, so offline, Docker and desktop all render the same.
- **Styling:** design tokens are CSS custom properties, with a light and a dark set (the system setting by default, plus a manual toggle), used by plain CSS Modules. Interactive widgets are unstyled accessible primitives (Radix / React Aria style), not a ready-made component kit, so the look stays our own and keyboard and screen-reader support isn't hand-built.
- **Target:** WCAG 2.2 AA in both themes. Every drag action has a keyboard equivalent.

## Palette

| Role | Light | Dark |
|---|---|---|
| Drawer (page) | `#E6EAE8` | `#151B27` |
| Card surface | `#F7F8F5` | `#1D2433` |
| Ink | `#1E2A45` | `#DCE2EC` |
| Muted / rules | `#5C6678` / `#B8C1C8` | `#8D97A8` / `#33405A` |
| Accent | `#2D4FA0` | `#8FAEF0` |

Status: Raw `#6B7280`, Exploring `#2D6FA0`, Building `#B7791F`, Shipped `#2F7D4F`, Shelved `#5A6478`, Rejected `#A63A3A`. These are starting values. Dark-theme Status colours and every pair get checked against AA contrast at implementation time.
