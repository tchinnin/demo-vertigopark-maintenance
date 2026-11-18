# Assets — parks, rides and parts

Physical side of the group: parks and their themed zones, assets (rides and technical infrastructure) with their 3D placement, part catalogue, parts installed on each asset with their wear, and spare-part stock per park.

```mermaid
erDiagram
  Park ||--o{ ThemedZone : contains
  Park ||--o{ Asset : hosts
  ThemedZone ||--o{ Asset : groups
  AssetType ||--o{ Asset : types
  Manufacturer ||--o{ Asset : builds
  Manufacturer ||--o{ PartReference : supplies
  Certification ||--o{ PartReference : "required for"
  Asset ||--o{ InstalledPart : "made of (parental)"
  PartReference ||--o{ InstalledPart : "instance of"
  Park ||--o{ StockLevel : stores
  PartReference ||--o{ StockLevel : stocked
```

Legend for column tables: **Req** = business required · **AK** = part of an alternate key · **Calc** = computed (see [README](./README.md#computed-columns-strategy)).

## Parc — `tchinnin_vtgmnt_Park` (12 rows)

Parc d'attractions du groupe Vertigo.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (100) | Primary name, Req |
| Code | `tchinnin_Code` | Text (10) | Req, **AK** — « LYO » |
| Pays | `tchinnin_Country` | Text (100) | |
| Ville | `tchinnin_City` | Text (100) | |
| Latitude | `tchinnin_Latitude` | Decimal (precision 6, −90…90) | Map E1 |
| Longitude | `tchinnin_Longitude` | Decimal (precision 6, −180…180) | Map E1 |
| Fréquentation annuelle | `tchinnin_AnnualAttendance` | Whole number | |
| Début de saison | `tchinnin_SeasonStartDate` | Date only | |
| Fin de saison | `tchinnin_SeasonEndDate` | Date only | |
| Parc vitrine | `tchinnin_IsShowcase` | Yes/No (default No) | Single park (the Kraken's) — uniqueness not enforced by schema |
| Plan du site | `tchinnin_SiteLayout` | Multiline text (20,000) | JSON site plan, park map |

## Zone thématique — `tchinnin_vtgmnt_ThemedZone` (72)

Zone thématique d'un parc, avec son emprise au sol dans la scène 3D.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (100) | Primary name, Req |
| Code | `tchinnin_Code` | Text (20) | Req, **AK** — « LYO-PIR » |
| Parc | `tchinnin_ParkId` | Lookup → Parc | Req, Restrict delete |
| Thème | `tchinnin_Theme` | Text (100) | Free text per spec — see Q-A1 |
| Position X | `tchinnin_PositionX` | Decimal (precision 2) | Zone centre |
| Position Z | `tchinnin_PositionZ` | Decimal (precision 2) | |
| Contour | `tchinnin_Outline` | Multiline text (20,000) | JSON polygon `[[x,z],…]` |
| Couleur | `tchinnin_Color` | Text (7) | Hex `#RRGGBB` |

## Fabricant — `tchinnin_vtgmnt_Manufacturer` (10)

Constructeur d'équipements et fournisseur de pièces.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (100) | Primary name, Req |
| Code | `tchinnin_Code` | Text (20) | Req, **AK** |
| Pays | `tchinnin_Country` | Text (100) | |
| Contact support | `tchinnin_SupportEmail` | Text (Email format, 100) | |

## Type d'équipement — `tchinnin_vtgmnt_AssetType` (20)

Modèle d'attraction ou d'infrastructure, avec son modèle 3D.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (100) | Primary name, Req |
| Code | `tchinnin_Code` | Text (20) | Req, **AK** — « GH-LOOP » |
| Catégorie | `tchinnin_CategoryCode` | Choice → Asset Category Choice | Req |
| URL du modèle 3D | `tchinnin_ModelUrl` | Text (URL format, 500) | glTF; empty for infrastructures |
| Échelle 3D | `tchinnin_ModelScale` | Decimal (precision 3) | |
| Débit théorique | `tchinnin_HourlyThroughput` | Whole number | Visitors / hour |
| Icône | `tchinnin_IconName` | Text (50) | UI icon name |

## Équipement — `tchinnin_vtgmnt_Asset` (1,200)

Attraction ou équipement technique installé dans un parc.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (100) | Primary name, Req |
| Code | `tchinnin_Code` | Text (20) | Req, **AK** — « LYO-PIR-001 » |
| Parc | `tchinnin_ParkId` | Lookup → Parc | Req, Restrict — redundant with Zone, see Q-A2 |
| Zone | `tchinnin_ThemedZoneId` | Lookup → Zone thématique | Restrict |
| Type d'équipement | `tchinnin_AssetTypeId` | Lookup → Type d'équipement | Req, Restrict |
| Fabricant | `tchinnin_ManufacturerId` | Lookup → Fabricant | Remove link |
| Statut | `tchinnin_StatusCode` | Choice → Asset Status Choice | Req, default Ouvert |
| Date de mise en service | `tchinnin_CommissioningDate` | Date only | |
| Position X | `tchinnin_PositionX` | Decimal (precision 2) | 3D scene |
| Position Z | `tchinnin_PositionZ` | Decimal (precision 2) | |
| Rotation | `tchinnin_RotationDegrees` | Decimal (precision 1, 0…360) | |
| Cycles par jour | `tchinnin_DailyCycles` | Whole number | |
| Usure max | `tchinnin_MaxWearPercent` | Decimal (precision 1) | **Calc** (seeded) |
| Nombre de pièces critiques | `tchinnin_CriticalPartCount` | Whole number | **Calc** (seeded) — parts > 85 % |

## Référence pièce — `tchinnin_vtgmnt_PartReference` (1,200)

Article du catalogue de pièces détachées.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (100) | Primary name, Req |
| Code | `tchinnin_Code` | Text (20) | Req, **AK** — « RPU-250 » |
| Famille | `tchinnin_FamilyCode` | Choice → Part Family Choice | Req |
| Criticité | `tchinnin_CriticalityCode` | Choice → Part Criticality Choice | Req |
| Durée de vie | `tchinnin_Lifespan` | Whole number | Req, > 0 |
| Unité de durée de vie | `tchinnin_LifespanUnitCode` | Choice → Lifespan Unit Choice | Req |
| Prix unitaire | `tchinnin_UnitPrice` | Decimal (precision 2) | Q2 (Decimal vs money) |
| Durée d'intervention | `tchinnin_ReplacementMinutes` | Whole number (Duration format) | |
| Délai d'approvisionnement | `tchinnin_LeadTimeDays` | Whole number | |
| Fabricant | `tchinnin_ManufacturerId` | Lookup → Fabricant | Remove link |
| Habilitation requise | `tchinnin_RequiredCertificationId` | Lookup → Habilitation | Remove link |

## Pièce installée — `tchinnin_vtgmnt_InstalledPart` (40,000)

Pièce physiquement montée sur un équipement, avec son usure.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (150) | Primary name, Req |
| Équipement | `tchinnin_AssetId` | Lookup → Équipement | Req, **Parental** (deleted with the asset), **AK** |
| Référence pièce | `tchinnin_PartReferenceId` | Lookup → Référence pièce | Req, Restrict |
| Nom du mesh | `tchinnin_MeshName` | Text (100) | **AK** — exact glTF mesh name |
| Chemin dans l'arbre | `tchinnin_TreePath` | Text (300) | « Wagon 1/Train de roues » |
| Date d'installation | `tchinnin_InstallationDate` | Date only | |
| Compteur | `tchinnin_Counter` | Whole number | In the reference's unit |
| % d'usure | `tchinnin_WearPercent` | Formula (Decimal) | **Calc** — `Min(100, Counter / Lifespan × 100)` |
| Usure journalière | `tchinnin_DailyWearPercent` | Decimal (precision 4) | **Calc** (seeded) |
| Date de fin de vie estimée | `tchinnin_EstimatedEndOfLifeDate` | Date only | **Calc** (seeded) |

Alternate key: (Équipement, Nom du mesh).

## Stock — `tchinnin_vtgmnt_StockLevel` (10,000)

Stock d'une référence de pièce dans le magasin d'un parc.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (100) | Primary name, Req — « LYO – RPU-250 » |
| Parc | `tchinnin_ParkId` | Lookup → Parc | Req, Restrict, **AK** |
| Référence pièce | `tchinnin_PartReferenceId` | Lookup → Référence pièce | Req, Restrict, **AK** |
| Quantité | `tchinnin_Quantity` | Whole number | ≥ 0 |
| Seuil d'alerte | `tchinnin_AlertThreshold` | Whole number | |
| Emplacement | `tchinnin_Location` | Text (100) | |

Alternate key: (Parc, Référence pièce).

## Global Choices

| Display name | Schema name | Values (999610000 → …) |
|---|---|---|
| Asset Category Choice | `tchinnin_vtgmnt_choice_AssetCategory` | Attraction, Infrastructure |
| Asset Status Choice | `tchinnin_vtgmnt_choice_AssetStatus` | Ouvert, Fermé pour maintenance, En panne |
| Part Family Choice | `tchinnin_vtgmnt_choice_PartFamily` | Roues, Freinage, Lift et entraînement, Sécurité passagers, Roulements, Câbles, Moteurs, Joints, Électrique, Hydraulique |
| Part Criticality Choice | `tchinnin_vtgmnt_choice_PartCriticality` | Sécurité, Disponibilité, Confort |
| Lifespan Unit Choice | `tchinnin_vtgmnt_choice_LifespanUnit` | Heures, Cycles, Jours |

(Display names will be in the environment language — e.g. « Statut d'équipement Choice » — once Q1 is settled.)

## Open questions

- **Q-A1 — Thème** is free text in the spec, but themes repeat across parks (Pirates, Far West…). Policy says a category is a global Choice. Keep text (open list) or create a Theme Choice?
- **Q-A2 — Équipement.Parc** duplicates Zone → Parc. Proposal: keep it (direct filter for park views and the 3D scene, every asset has a park even without a zone); the seeding script keeps both consistent.
- **Q-A3 — Pièce installée alternate key** (Équipement, Nom du mesh) assumes a mesh appears only once per glTF. OK?
