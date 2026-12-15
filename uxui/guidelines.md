# Vertigo Park — UX/UI guidelines

> **Superseded for implementation (2026-12-15).** The apps now consume the published design system packages
> `@tchinnin-demo-vertigo/tokens`, `@tchinnin-demo-vertigo/icons` and `@tchinnin-demo-vertigo/ui`
> ([tchinnin-demo-vertigo/packages-frontend](https://github.com/tchinnin-demo-vertigo/packages-frontend), rules in its
> `docs/guidelines.md`). Use their tokens, components and icons; this page stays as the history of the mockup rules.
> Where it disagrees with the design system (e.g. a rail that stays dark in light theme, rail width 220px), the design system wins.

Source: design system **Vertigo Park** (`ds/vertigo-park/tokens.json`) of the Claude artifact
[Vertigo Maintenance 360](https://claude.ai/artifact/WnMdsHkge4vSFr9Ho4SNzL) (mockups).

## Core rule: fidelity to the mockups

Apps must render **identically** to the mockups (`project/Main.dc.html`, 1920×1080, dark theme).
When a mockup value differs from a token below, the mockup wins (e.g. rail width 220px, not 232px).
Compare by screenshot against the mockup rendered locally before delivering a screen.

## Colour roles

Dark is the default theme (as in the mockups); light is available (`.light` on `<html>`).
Navigation surfaces (`nav`: top bar, rail) are dark in both themes.

| Token | Dark | Light | Role |
|---|---|---|---|
| `bg` | #0F0E14 | #F5F4F8 | App background, behind panels |
| `surface` | #17151F | #FFFFFF | Panels, cards, grid body, lists |
| `sunken` | #0C0B11 | #EEECF3 | Grid headers, filter areas, Gantt tracks |
| `raised` | #211E2C | #FFFFFF | Menus, popovers, toasts, modals (always with a shadow) |
| `hover` | #24212F | #F2F0F7 | Row / list / menu item hover |
| `border` | #2E2A3B | #E1DDE9 | Separators (decorative) |
| `border-strong` | #6F6985 | #8A849C | Control outlines (3:1) |
| `ink` | #EEEBF5 | #17141F | Body text and titles |
| `muted` | #A8A2B8 | #5E586E | Secondary text, column labels, timestamps |
| `disabled` | #5C5770 | #A19BB0 | Disabled controls only |
| `primary` | #A592FF | #5B3CC4 | Primary action, links, checked, active tab |
| `primary-soft` | #2A2245 | #EEEAFB | Selected row, active nav item |
| `primary-ink` | #C9BEFF | #4A2FA8 | Text on `primary-soft`, links on `surface` |
| `accent` | #C6F432 | #C6F432 | "Vertigo" lemon: logo dot, active rail marker, counters — never text on light |
| `nav` / `nav-hover` | #0B0A10 / #1C1A26 | #17141F / #262232 | Top bar and rail |
| `nav-ink` / `nav-muted` | #EEEBF5 / #9690A8 | #EEEBF5 / #A8A2B8 | Labels / section titles on `nav` |
| `success` / `warning` / `danger` / `info` | #4CC98A / #F2B24C / #FF7A66 / #7AA8FF | #1E7F4F / #B36500 / #C4321D / #2563C9 | Status — always with a label or icon |
| `st-open` / `st-maint` / `st-down` | #4CC98A / #7AA8FF / #FF5A5F | #1E7F4F / #2563C9 / #C4321D | Ride status: open / closed for maintenance / down |
| `wear-1…4` | #4CC98A #F5D547 #FF9A3D #FF5A5F | #1E7F4F #A68A00 #C25E00 #C4321D | Wear < 50 / 50–69 / 70–85 / > 85 % |
| `ot-prev` / `ot-corr` / `ot-regl` | #2DD4BF / #F472B6 / #D6B98C | #0F8A7E / #B8327A / #8A6A35 | Work order type: preventive / corrective / regulatory |

Never convey a state by colour alone. Focus ring: 2px `accent` + 1px offset.

## Typography

| Style | Family | Size / line | Weight | Use |
|---|---|---|---|---|
| display | Bricolage Grotesque | 32/36, −0.02em | 800 | Key figure, once per page |
| title-1 | Bricolage Grotesque | 22/28, −0.01em | 700 | Screen title (h1) |
| title-2 | Bricolage Grotesque | 17/24 | 700 | Panel, modal, section title |
| body | Instrument Sans | 14/20 | 400 | Body text, grid cells, fields |
| body-strong | Instrument Sans | 14/20 | 600 | Buttons, entity names |
| small | Instrument Sans | 13/18 | 400 | Metadata, field help |
| caption | Instrument Sans | 12/16 | 500 | Badges, column headers |
| overline | Instrument Sans | 11/16, 0.08em, caps | 600 | Navigation section titles |
| mono / data | IBM Plex Mono | 13/18 | 400 / 500 | Identifiers (OT-2026-04817) / aligned numbers |

Fonts are self-hosted (`@fontsource`), not loaded from Google Fonts.

## Spacing, radii, sizes

- Spacing: 4 · 8 · 12 · 16 · 24 · 32 px.
- Radii: 4 (badges, checkboxes) · 6 (buttons, fields, menu items) · 10 (panels, cards, menus, modals) · 999 (pills, avatars).
- Controls: 28 (compact) · 34 (default) · 40 (touch). Rows: 32 (compact) · 40 (default).
- Shell: top bar 56px, rail 220px (64px collapsed).
- Shadows: `shadow-sm` (panels on `bg`), `shadow-pop` (menus, toasts), `shadow-modal`.
- z-index: sticky 10 · dropdown 100 · drawer 200 · modal 300 · toast 400.

## Logo

Official files in [`assets/`](./assets/) — always use them, never redraw the logo:

| File | Use |
|---|---|
| `vertigo-mark.svg` | Mark alone (favicon, collapsed spaces) |
| `vertigo-wordmark.svg` | Mark + "vertigo park" on light backgrounds |
| `vertigo-wordmark-reversed.svg` | Mark + "vertigo park" on dark backgrounds — the app top bar (`nav`, dark in both themes) |

In the Code App top bar the wordmark is 30px high, followed by the product name "Maintenance 360".
