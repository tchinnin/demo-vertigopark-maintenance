# Data scripts — run log

| Script | Environment | Date | Run by | Notes |
|---|---|---|---|---|
| prereq/prereq-assettype-models.py | dev | 2026-11-02 | theophile | First upload: TYP-01 Grand huit à looping (model 800 KB + LOD 18 KB); 28 models not generated yet, skipped. Round-trip download verified byte-identical. |
| prereq/prereq-assettype-models.py | dev | 2026-11-02 | theophile | All 15 rides TYP-01…15 (model + LOD, 30 files, ~7 MB); TYP-01 replaced by the version aligned on part families (`famille` extras). Round-trip download verified byte-identical (30/30). Token taken from a subscription of the project tenant, so the default `az` account no longer matters. |
| dvac-data apply (dataverse/data) | dev | 2026-11-02 | theophile | 1,284 updates: park 12 (sitelayout), themedzone 72 (positionx/positionz/outline), asset 1,200 (positionx/positionz/rotationdegrees). 1284/1284 applied, post-apply plan empty. |
