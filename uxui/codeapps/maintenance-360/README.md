# Vertigo Maintenance 360 — design previews

The HTML previews of this app are **not copied here**: they live in the Claude artifact
[Vertigo Maintenance 360](https://claude.ai/artifact/WnMdsHkge4vSFr9Ho4SNzL) (type "Design") and
depend on its runtime.

- `project/Main.dc.html` — the whole interactive prototype (shell + 7 screens). Version
  `1793640429-1ee8` (2026-11-02): a single rail entry **Parcs** opens the path Parcs (Europe map +
  list) › Parc (park map, zones / attractions, Gantt) › Attraction (3D model, parts tree, part
  sheet, planning), and the indicators are shown as one 3-bar glyph (availability · wear · late
  work orders) aggregated attraction → zone → park.
- `project/<Screen>.dc.html` — the same prototype opened on one screen
  (Parcs, Equipement, Planning, OrdresTravail, Pieces, Techniciens)
- `project/DesignSystem.dc.html`, `project/ds/vertigo-park/tokens.json` — design system

## Rendering a mockup locally (for pixel comparison)

1. Read the files with the Claude Code **Artifact** tool (`read` with `paths`), including
   `artifact-type/dc-runtime.js`.
2. Put `project/*.dc.html` in a scratch folder and copy `dc-runtime.js` next to them as `support.js`.
3. Serve the folder (`python3 -m http.server`) and open `Main.dc.html` at 1920×1080.
   To open another screen, copy `Parcs.dc.html` and change its `initial-screen` attribute.
4. Screenshot the app (`npm run dev`) and the mockup on the same screen and compare them.
