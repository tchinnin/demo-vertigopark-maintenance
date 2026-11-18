# Vertigo Maintenance 360 — data model overview

Review view of the Dataverse schema of the `tchinnin_vtgmnt_Core` solution. **Status: applied to DEV on 2026-11-02** (source: `dataverse/metadata/*.dv.metadata.yaml`, post-apply plan = zero drift). Deferred: 2 formula columns and 2 rollups (see below).

| Domain doc | Tables |
|---|---|
| [assets.md](./assets.md) | Parc, Zone thématique, Fabricant, Type d'équipement, Équipement, Référence pièce, Pièce installée, Stock |
| [workforce.md](./workforce.md) | Technicien, Habilitation, Habilitation de technicien |
| [maintenance.md](./maintenance.md) | Calendrier d'ouverture, Plan préventif, Incident, Ordre de travail, Ligne d'OT |

16 tables, 19 global Choices, ~330,000 demo rows.

## Global ERD

```mermaid
erDiagram
  Park ||--o{ ThemedZone : contains
  Park ||--o{ Asset : hosts
  ThemedZone ||--o{ Asset : groups
  AssetType ||--o{ Asset : types
  Manufacturer ||--o{ Asset : builds
  Manufacturer ||--o{ PartReference : supplies
  Certification ||--o{ PartReference : "required for"
  Asset ||--o{ InstalledPart : "made of (cascade)"
  PartReference ||--o{ InstalledPart : "instance of"
  Park ||--o{ StockLevel : stores
  PartReference ||--o{ StockLevel : stocked
  Park ||--o{ Technician : employs
  Technician ||--o{ TechnicianCertification : "holds (cascade)"
  Certification ||--o{ TechnicianCertification : granted
  Park ||--o{ ParkCalendarDay : opens
  Asset ||--o{ MaintenancePlan : "planned on"
  Certification ||--o{ MaintenancePlan : "required for"
  Asset ||--o{ Incident : suffers
  InstalledPart ||--o{ Incident : suspected
  Asset ||--o{ WorkOrder : "worked on"
  Technician ||--o{ WorkOrder : assigned
  MaintenancePlan ||--o{ WorkOrder : generates
  Incident ||--o{ WorkOrder : triggers
  WorkOrder ||--o{ WorkOrderLine : "contains (cascade)"
  InstalledPart ||--o{ WorkOrderLine : targets
  PartReference ||--o{ WorkOrderLine : consumes
```

## Conventions applied

| Topic | Rule (ppbp) | Applied here |
|---|---|---|
| Table schema name | `{prefix}_{project}_{Table}`, English, singular | `tchinnin_vtgmnt_Asset`, … |
| Column schema name | `{prefix}_{Column}`, English, no project code | `tchinnin_CommissioningDate` |
| Lookup / Choice / Boolean | suffix `Id` / suffix `Code` / prefix `Is`/`Has` | `tchinnin_ParkId`, `tchinnin_StatusCode`, `tchinnin_IsOpen` |
| Global Choice | `tchinnin_vtgmnt_choice_{Name}`, display `… Choice`, values from `999610000` | see each domain doc |
| Display names / descriptions | environment primary language | English (DEV base 1033), French as 1036 translation. French names in these docs are the 1036 labels. |
| Ownership | User Owned | all 16 tables |
| Auditing | off | all tables |
| Business codes | alternate key, used by data-as-code upserts | `Code`, `Matricule`, composite keys |
| Sequential identifiers | AutoNumber primary name | Incident `INC-{SEQNUM:6}`, OT `OT-{SEQNUM:6}` |
| Cascade | explicit on every relationship | Parental for the 3 "deleted with" links; **Restrict** delete on required lookups; **Remove Link** on optional lookups |

Every table also gets the OOB `statecode`/`statuscode` (Active/Inactive). The business status columns (`tchinnin_StatusCode`) are separate global Choices and do not replace them.

## Computed columns strategy

No plug-ins (out of scope). Each "Calculé" column of the spec is mapped to the lightest Dataverse mechanism that can produce it:

| Column | Mechanism (proposed) | Why |
|---|---|---|
| Pièce installée · % d'usure *(deferred)* | **Formula** (Power Fx): `Min(100, Counter / 'Part reference'.Lifespan * 100)` | Real-time, one lookup hop |
| Ligne d'OT · Coût *(deferred)* | **Formula**: `Quantity * 'Part reference'.'Unit price'` | Real-time, one lookup hop |
| Incident · Durée d'arrêt *(applied)* | **Formula**: `DateDiff(Start, End, TimeUnit.Minutes)` | Real-time, same row |
| Ordre de travail · Coût des pièces / Nombre de lignes *(deferred — not supported by dvac-metadata, use `dataverse:dv-metadata`)* | **Rollup** (SUM / COUNT of lines) | Native aggregation; async refresh (≈ 1 h) |
| Incident · Visiteurs impactés | Plain column, written by the data script | Needs 2 lookup hops (Asset → Asset type → throughput) — to validate (Q4) |
| Pièce installée · Usure journalière | Plain column, written by the data script | Depends on the part's unit (cycles / hours / days) and park opening hours |
| Pièce installée · Date de fin de vie estimée | Plain column, written by the data script | Depends on the opening calendar — not expressible in a formula |
| Équipement · Usure max / Nombre de pièces critiques | Plain columns, written by the data script | A rollup cannot aggregate a formula column |

"Written by the data script" = denormalised values computed at seeding time (demo data is static); the app recomputes live projections client-side (slider E3).

## Delivery plan (each step = plan → confirm → apply with `dvac-metadata`)

0. **Prerequisites** — `az login --tenant chin-nin.tech` with the project owner account; check that solution `tchinnin_vtgmnt_Core` exists in DEV (create it via `dv-solution` if not).
1. **Global Choices** — the 19 Choices.
2. **Reference tables** — Parc, Fabricant, Habilitation, Type d'équipement, Zone thématique, Référence pièce (+ alternate keys).
3. **Operational tables** — Équipement, Pièce installée, Stock, Technicien, Habilitation de technicien, Calendrier d'ouverture, Plan préventif.
4. **Maintenance tables** — Incident, Ordre de travail, Ligne d'OT.
5. **Computed columns** — formula and rollup columns (once their source columns exist).
6. README update (architecture diagram + data model section).

Data seeding (≈ 330k rows) is a separate track: `dvac-data` for reference rows, bulk scripts (`ppbp-dv-data-scripts`) for the volume tables.

## Decisions (cross-cutting)

- **Q1 — Display language** → English base labels, French translations (DEV base language is 1033, 1036 provisioned).
- **Q2 — Currency** → Decimal (precision 2), no `money` columns.
- **Q3 — Date/time behaviour** → Time-zone independent for OT/Incident date-times; Date only for dates.
- **Q4 — Computed columns** → strategy above; `WearPercent`, `WorkOrderLine.Cost` and the two rollups still to be added.
- **Cascade** → the 3 parental relationships were confirmed twice by the project owner.

## Known gaps

- `WorkOrderLine.Quantity` has no default value (tool limitation) — set to 1 by the app / data scripts.
- `PartReference.ReplacementMinutes` is a plain integer (no Duration format).
