# Vertigo Maintenance 360 — Memory Bank

## Project
- Path: codeapps/maintenance-360/
- App name: Vertigo Maintenance 360
- Environment: DEV (d6b0b2cd-588d-4cb1-b657-6a8ad7951d40), tenant chin-nin.tech
- App ID: 6d6b4a08-7ba6-4df8-aa04-0c26192c224f
- App URL: https://apps.powerapps.com/play/e/d6b0b2cd-588d-4cb1-b657-6a8ad7951d40/app/6d6b4a08-7ba6-4df8-aa04-0c26192c224f

## Completed steps
- [x] Prerequisites (Node 25)
- [x] Scaffold (starter template, Zustand removed)
- [x] Initialize (pa app init)
- [x] Shell structure: router + 7 pages, top bar, breadcrumb, rail (pixel-identical to mockup)
- [x] Baseline deploy (pa app push, 2026-11-02)
- [x] Office 365 Users connector (2026-11-02): header avatar + account menu name/photo (`MyProfile_V2`, `UserPhoto_V2`)
- [x] Dataverse `tchinnin_vtgmnt_park` (2026-11-02): group map parks (name, city, lat/lon); build + lint green, not pushed yet
- [x] 3D model spike (2026-11-02): models generated outside the app in `/3d-models` (generator, validator, preview); dev-only page `/dev/model-preview` loads TYP-01 from Dataverse
- [x] Dataverse `tchinnin_vtgmnt_assettype` (2026-11-02): .glb models in File columns `tchinnin_modelfile` / `tchinnin_lodmodelfile` (uploaded by `data/import/prereq/prereq-assettype-models.py`)

- [x] Parcs path (2026-11-02, mockup version 1793640429): single rail entry "Parcs"; screens Parcs (Europe map, Top 10, parks dock), Parc (explorer, 3D scene, detail panel, Gantt dock), Attraction (3D model, parts tree, part sheet, planning dock); 3-bar global indicator; breadcrumb on Dataverse (shell.fixtures.ts removed). Build + lint green, pushed to DEV (pa app push, 2026-11-03, account theophile@chin-nin.tech)

- [x] Vertigo Park design system (2026-12-15): `@tchinnin-demo-vertigo/tokens`, `/icons`, `/ui` 1.0.0 from GitHub Packages; AppShell + Menu + Button + DataGrid + toast…; shadcn/ui, Tailwind, Radix, sonner, @fontsource removed. Build + lint green, not pushed to DEV

## Data sources
- Office 365 Users (`shared_office365users`, dev connection `0797fce6…` — token expired on 2026-10-14, re-authenticate it in make.powerapps.com) → `src/services/current-user.service.ts`
- Dataverse `tchinnin_vtgmnt_park` → `src/services/parks.service.ts` → `components/group/parks.queries.ts`
- Dataverse `tchinnin_vtgmnt_assettype` → `src/services/asset-types.service.ts` (`downloadFile`) → `components/ride-3d/asset-type-model.queries.ts` (`useAssetTypeModel(code)` → Blob URL for `useGLTF`, cached for the session)
- Dataverse `tchinnin_vtgmnt_park` / `_themedzone` / `_asset` / `_assettype` → `src/services/hierarchy.service.ts` → `components/hierarchy/hierarchy.queries.ts` (`useHierarchy`, shell + Parcs path)
- KPIs (availability, wear, late WOs), work orders and part wear: **fixtures** behind `src/services/kpi.service.ts` (`kpi.fixtures.ts`, `parts.fixtures.ts`)

## Next steps
- Page contents (screen by screen, from the mockup)
- Generate WorkOrder / InstalledPart / Incident data (dvac-data), then replace the fixtures of `kpi.service.ts` with Dataverse queries (add the tables with `add-dataverse`)
- Planning, OT, Pièces, Techniciens module content
- Command palette (Ctrl K), notifications panel, toasts
