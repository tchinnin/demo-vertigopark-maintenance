# Vertigo Maintenance 360 — Code App

Power Apps Code App (React 19 + Vite + TypeScript), scaffolded from Microsoft's `starter` template
(React Router · TanStack Query), Zustand removed. UI built on the **Vertigo Park design system**
(`@tchinnin-demo-vertigo/tokens`, `/icons`, `/ui`), which replaced shadcn/ui, Tailwind, Radix, sonner and the
`@fontsource` fonts.

- Environment: DEV (`d6b0b2cd-588d-4cb1-b657-6a8ad7951d40`) — see `power.config.json`
- Design system: [tchinnin-demo-vertigo/packages-frontend](https://github.com/tchinnin-demo-vertigo/packages-frontend)
  (GitHub Packages) — tokens, fonts, icons, logo and components; usage rules in its `docs/guidelines.md`
- Visual reference for the screens: [mockups artifact](https://claude.ai/artifact/WnMdsHkge4vSFr9Ho4SNzL); where the
  mockup and the design system differ, the design system wins (see "Design system" below)

## Design system

The packages are on GitHub Packages, which needs a token even to read: export `GITHUB_TOKEN` (classic token with
`read:packages`) before `npm install`; `.npmrc` maps the `@tchinnin-demo-vertigo` scope to `npm.pkg.github.com`.

| From the design system | Where |
|---|---|
| Tokens (colours, light/dark via `data-theme` on `<html>`), fonts, component styles | `src/index.css` imports `tokens.css` and `ui/styles.css` |
| `AppShell` (SideNav ≥ 760 px, BottomNav below, logo "vertigo maintenance", user block) | `src/pages/_layout.tsx`, nav items in `src/components/shell/navigation.ts` |
| `Menu` (breadcrumb switchers, account menu, explorer filters), `Button`, `IconButton`, `SegmentedControl`, `Input`, `Badge`, `Count`, `Skeleton` | shell, screens, panels |
| `DataGrid` (all parks, sortable), `Toaster` / `toast` (work order created), `EmptyState` / `ErrorState` / `Spinner` | Parcs screen, layout, 404 / route error, 3D scene states |
| `Icon` | everywhere; only 2 glyphs missing from the set stay local (`park-3d.icons.tsx`: frame, cube) |

App-specific on purpose: `src/styles/maintenance-tokens.css` (wear scale, attraction status, work-order types),
the 3-bar global indicator, the Europe map, the 3D scenes and the work-order Gantt (Zone › Attraction ›
Intervention with folding, which the design system `Gantt` does not do). Visible changes from the mockup: the
navigation comes from `SideNav` (white in light theme, `[` or the hamburger folds it, remembered), the top bar
keeps the breadcrumb switchers, search, notifications and account menu; buttons, menus, badges and the parks
table take the design system look.

## Commands

```sh
npm install
npm run dev        # local dev + "Local Play" URL in the Power Apps host
npm run lint
npm run build
npx --no-install pa app push   # deploy to DEV
```

## Structure

| Path | Content |
|---|---|
| `src/router.tsx` | Routes (lazy pages, `handle.screen`), template basename block kept as is |
| `src/lib/routes.ts` | Typed paths, screen keys, modules |
| `src/pages/` | One page per screen: group, parks, asset, planning, work-orders, parts, technicians |
| `src/components/shell/` | Shell around the design system `AppShell`: navigation items, top bar, breadcrumb (+ switchers), account menu, page header, status badge, tool button |
| `src/components/shell/shell.css`, `panels.css` | App layout on design system tokens: top bar, screen headers, shared panels (side panels, dock, rows, 3D scene panel) |
| `src/components/shell/side-panel.tsx`, `dock.tsx` | Collapsible side panel (`.side` + `.strip`), resizable bottom dock (`.dock` + `.grip`) |
| `src/lib/health.ts` | Global indicator: 3 KPIs (availability, wear, late work orders), 4 levels, aggregation attraction → zone → park |
| `src/lib/hierarchy.ts` | Park › Zone › Equipment hierarchy (Dataverse) and its indicator tree |
| `src/components/health/` | 3-bar glyph, indicator chips, detail rows, level legend |
| `src/components/hierarchy/hierarchy.queries.ts` | TanStack Query hooks: hierarchy, KPIs, work orders, part families |
| `src/services/kpi.service.ts` | Single seam for KPI / work-order / part-wear data — **temporary fixtures** (`kpi.fixtures.ts`, `parts.fixtures.ts`) until WorkOrder / InstalledPart / Incident rows exist |
| `src/components/group/` | Parcs screen: Europe map with indicator markers, styles |
| `src/components/park-3d/` | Parc screen: explorer, 3D park scene, detail panel |
| `src/components/ride-3d/` | Attraction screen: 3D viewer (shared with `/dev/model-preview`), parts tree, part sheet |
| `src/components/gantt/` | Work-order Gantt (Zone › Attraction › Intervention) and per-type lanes |
| `src/styles/maintenance-tokens.css` | App-only tokens on top of the design system (wear scale, attraction status, work-order types) |

## Routes

| URL | Screen |
|---|---|
| `/` | Parcs — Europe map, Top 10 attractions at risk, all parks (rail entry "Parcs") |
| `/parcs/:parkId[?zone=…\|?equipement=…]` | Parc — 3D park map, zones / attractions explorer, detail panel, Gantt of interventions |
| `/parcs/:parkId/equipements/:assetId[?piece=…]` | Attraction — 3D model, parts tree, part sheet, planning by work-order type |
| `/planning`, `/ordres-travail`, `/pieces`, `/techniciens` | Modules (park context in `?parc=`) |

Note: in local dev, opening a deep URL directly (e.g. `/parcs/lyon`) shows the 404 page, because the
template's basename block derives the base path from the loaded URL. Start from `/` and navigate;
in the Power Apps host the app is always loaded from its root.

## Global indicator (3 bars)

Every level shows one chip with a 3-bar glyph: availability · wear · late work orders
(`src/lib/health.ts`, mockup `health()`). Each indicator has 4 levels (Bon, À surveiller,
Alerte, Critique); the colour is the worst level, and every indicator tied at that level stays
opaque and is named in the text. Values are measured per attraction, then aggregated: zone and
park = average availability, average wear, sum of late work orders (thresholds for late work
orders grow with the scope: 1/2/3 per attraction, 2/4/6 per zone, 8/12/16 per park).
The projection slider of the Parc screen projects wear (+1.4 pt per month, provisional).

**Data:** the hierarchy (parks, zones, equipment, types, models) is read from Dataverse. KPI
values, work orders and part wear are **fixtures** (`src/services/*.fixtures.ts`, deterministic per
asset code; Le Kraken matches the mockup) behind `kpi.service.ts`, until the transactional data is
generated (next step).

## Fidelity checks

Before the design system (history): the shell (top bar, rail, breadcrumb menus, account menu, screen headers) was compared pixel by
pixel with the mockup rendered locally at 1920×1080 (dark theme): 0 differing pixels on the top
bar and rail for the 7 screens; menus and headers differ only by sub-pixel anti-aliasing.

Validated deviation: rail items use the designed `padding: 0 13px` (overridden by a CSS reset in
the mockup), so icons are centred when the rail is collapsed — the expanded rail is shifted 13px
right compared with the rendered mockup.

### Group map (Vue groupe)

The mockup's "Carte de l'Europe" placeholder is replaced by the map designed in the Claude
artifact [vertigo-carte-europe.svg](https://claude.ai/artifact/GFeve3KzfRumj6mc3HuLJU)
(`src/components/group/`). Validated choices:

- Basemap paths copied verbatim (`europe-basemap.data.ts`); parks are positioned from their
  lon/lat with the artifact's projection (`europe-projection.ts`), using the **app's 12 parks**
  (mockup data), not the 12 parks drawn in the artifact.
- The mockup's 3 indicators (Disponibilité / Usure / OT en retard) are kept; markers, labels,
  level colours and glyphs (✓ ● ◆ ▲) follow the artifact. Legend bottom-left and zoom controls
  bottom-right as in the mockup.
- The artifact is dark only: the light palette in `park-map.css` is derived. Labels use the app
  font (Instrument Sans) instead of the artifact's unloaded Geist/Inter stack.
- The viewBox fits all parks to the panel size; zoom (+ / − / recentrer) and drag-to-pan.

### Parcs path (Parcs › Parc › Attraction)

Checked at 1920×1080 against the mockup boards (`Main.dc.html` screens `groupe`, `parcs`,
`equipement`), with the Dataverse seed rows loaded headlessly: in DEV only, the QueryClient is
exposed as `window.__vmQueryClient` so a script (playwright-core, headless Edge) can fill the cache
outside the Power Apps host. Deviations:

- Europe map markers are anchored on the pin (the mockup centres the whole marker on its point,
  which is wrong on a real basemap); the Anvers label is drawn left of its pin to avoid an overlap.
- Buttons styled `.vm-btn` and table rows `.vm-tr` keep their designed padding, border and
  background (the mockup's `.vm button` reset removes them), as for the rail.
- The 3D scene placeholders are replaced by the low-poly park and the ride models; their overlays
  follow the mockup. Zone labels of the park scene carry the zone glyph (mockup `.zl`).
- The Attraction parts tree is the model's technical composition: family group › part family ›
  modelled parts (`P_*` nodes), instead of the mockup's Train › Wagon › Essieu sample.
