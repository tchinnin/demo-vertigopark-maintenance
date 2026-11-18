# prereq-assettype-models

**What:** uploads the generated 3D models (`.glb`) into the File columns of `tchinnin_vtgmnt_assettype`:

| Local file (`3d-models/output/`) | Column |
|---|---|
| `<name>.glb` (full model, identifiable `P_*` parts) | `tchinnin_modelfile` |
| `<name>-lod.glb` (simplified, park overview) | `tchinnin_lodmodelfile` |

`<name>` comes from the row's `tchinnin_modelurl` (e.g. `/models/grand-huit-looping.glb`). Types whose model has not been generated yet are skipped. Each upload replaces the existing file, so re-running is safe.

**When:** after the asset types are seeded (`dataverse/data/tchinnin_vtgmnt_assettype.dv.data.yaml`), and every time a model is regenerated (`npm run build:kraken` in `3d-models/`).

**Dependencies:**
- schema: `tchinnin_ModelFile` and `tchinnin_LodModelFile` on `tchinnin_vtgmnt_AssetType` (`dataverse/metadata`);
- data: asset type rows with `tchinnin_code` (alternate key) and `tchinnin_modelurl`;
- an `az login` session on the project tenant (it doesn't need to be the default account: the script requests the token through a subscription of `TENANT_ID`); Python 3 with `requests`.

**Environments:** dev, uat, prod (reference data — the models are needed everywhere). Use `--dry-run` first.

```bash
python3 data/import/prereq/prereq-assettype-models.py --dry-run
python3 data/import/prereq/prereq-assettype-models.py
```
