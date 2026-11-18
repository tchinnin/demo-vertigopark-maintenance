# 3D models

3D models (`.glb`) of the asset types (`tchinnin_vtgmnt_assettype`), generated procedurally — no downloaded asset.
They are **not** bundled in the Code App: they are uploaded to the asset type's Dataverse File columns
and downloaded at runtime (`useAssetTypeModel` in `codeapps/maintenance-360`).

## Workflow

```bash
cd 3d-models
npm install
npm run build -- --all        # or TYP-01 … → output/<slug>.glb, -lod.glb, .pieces.json
npm run validate -- --all     # gltf-validator + data contract checks (families, names, extras, budgets)
npm run snapshot -- --all     # headless renders → snapshots/<slug>/*.png (Edge, playwright-core)
npm run preview               # http://localhost:5180/?model=<slug>
cd ..
python3 data/import/prereq/prereq-assettype-models.py --dry-run   # then without --dry-run
```

## Layout

| Path | Content |
|---|---|
| `src/catalog.ts` | Modelled asset types (code, slug, families) — mirrors the data generator |
| `src/types/<slug>.ts` | One model definition per asset type (one `.glb` per type, not per asset) — see `AUTHORING.md` |
| `src/core/` | Track centreline and frames, geometry helpers, shared PBR materials, glTF writer, model contract (`FAMILIES`) |
| `src/kit/` | Reusable parametric parts: track, vehicle, mechanical, site |
| `src/build.ts`, `src/validate.ts`, `src/snapshot.ts` | Build, validator, headless snapshots |
| `output/` | Generated files (committed: the upload script reads them) |
| `preview/` | Standalone preview page (r3f + drei): model picker, exploded view, wear, part selection, camera presets, URL-driven snapshot mode |
| `snapshots/` | Headless renders (gitignored) |

## Data contract

- Every identifiable part is a node `P_<FAMILY CODE>_<LOCATION>` (`^P_[A-Z0-9_]+$`) under `PIECES`, with glTF extras
  `vtgPiece`, `famille`, `libelle`, `explode`, `focus`. Its name is the value of `tchinnin_vtgmnt_installedpart.tchinnin_meshname`;
  `famille` is a part family of the data generator (`wheels`, `harness`, `lift_chain`…) and must belong to the type's families.
- `output/<model>.pieces.json` lists the parts (`nomMesh`, `famille`, `libelle`, `explode`, `focus`) for the installed-part seed.
- Non-interactive structure: `S_*` nodes under `STRUCTURE`. Camera presets: empty nodes `CAM_*` (`extras.target`).
- Budgets: full model < 3 MB and < 150k triangles; LOD < 5k triangles, no parts. Quantized geometry (`KHR_mesh_quantization`), no meshopt compression: its decoder is WebAssembly, blocked by the Power Apps runtime CSP.

## Park map prototype (screen "Parcs (3D)")

Generator and review page of the semi-3D low-poly plan of **one** park (Code App screen "Parcs (3D)").
The data generator (`dataverse/data-generator/generate_reference_data.py`) writes `src/park/park-input.json`
(zones and assets of the 12 parks), runs `npm run park:layout -- --all`, and stores the result in Dataverse:
zone centre and outline, asset position and rotation, and the site plan on `Park.tchinnin_sitelayout`.

```bash
npm run preview                         # http://localhost:5180/park.html?park=PARC-01
npm run park:layout -- PARC-01 | --all  # src/park/park-input.json → output/parks/<code>.layout.json
npm run park:snapshot -- PARC-01 | --all  # → snapshots/parks/<code>.png, <code>-statut-q1.png (headless Edge)
```

| Path | Content |
|---|---|
| `src/park/layout.ts` | Layout generator (deterministic per park code + variant): irregular site boundary, entrance + car park on the road side, main walking loop, lake inside the loop, contiguous zones with soft borders (Voronoi cells along the loop, bent by a smooth displacement field), rides set back from the loop, technical assets in the back-of-house band |
| `src/park/decor.ts` | Decor derived from the layout (not stored): tree clusters per theme, tree belt along the boundary, countryside fields and woods |
| `src/park/geo2d.ts` | 2D helpers (PRNG, noise, polygons, splines, clipping) |
| `preview/park-scene.ts` | three.js scene: flat-shaded ground, paths, water, ride silhouettes (one per type TYP-01…20), one landmark per zone theme, instanced trees |
| `preview/park-map.tsx` | Page: mockup overlays (Calque, view buttons, legend, `.hs` pins), zone labels, hover / selection, review panel (park, variant, toggles) |

Choices made for the review:

- The generator works in metres centred on the site (x → east, z → south, entrance on the south side).
  Dataverse stores the same values shifted by 500 m ("park plane", 0…1000), `origin` in the site JSON.
- Low detail: one landmark per zone, simple ride silhouettes, no props; about 50–60k triangles per park
  (measured), including ~1,300–1,600 instanced trees (600–1,000 inside the park).
- Pins and labels are one HTML layer projected every frame (not drei `<Html>`, which loses elements
  under React 19 and costs one React root per pin).
- Wear is **fictitious** (hash of the asset code): installed parts are not imported yet.
