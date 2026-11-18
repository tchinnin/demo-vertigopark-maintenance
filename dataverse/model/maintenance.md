# Maintenance — calendar, plans, incidents and work orders

Maintenance activity: park opening calendar (to schedule outside opening hours), preventive plans, incidents, work orders and their part lines.

```mermaid
erDiagram
  Park ||--o{ ParkCalendarDay : opens
  Asset ||--o{ MaintenancePlan : "planned on"
  Certification ||--o{ MaintenancePlan : "required for"
  Asset ||--o{ Incident : suffers
  InstalledPart ||--o{ Incident : suspected
  Asset ||--o{ WorkOrder : "worked on"
  Technician ||--o{ WorkOrder : assigned
  MaintenancePlan ||--o{ WorkOrder : generates
  Incident ||--o{ WorkOrder : triggers
  WorkOrder ||--o{ WorkOrderLine : "contains (parental)"
  InstalledPart ||--o{ WorkOrderLine : targets
  PartReference ||--o{ WorkOrderLine : consumes
```

## Calendrier d'ouverture — `tchinnin_vtgmnt_ParkCalendarDay` (8,800)

Jour du calendrier d'un parc : ouverture, horaires et saison. Display name proposed singular: « Jour de calendrier » (plural « Calendrier d'ouverture » shown in navigation).

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (50) | Primary name, Req — « LYO – 2026-11-14 » |
| Parc | `tchinnin_ParkId` | Lookup → Parc | Req, Restrict, **AK** |
| Date | `tchinnin_CalendarDate` | Date only | Req, **AK** |
| Ouvert | `tchinnin_IsOpen` | Yes/No | |
| Heure d'ouverture | `tchinnin_OpeningMinute` | Whole number (0…1440) | Minutes since midnight, park local time |
| Heure de fermeture | `tchinnin_ClosingMinute` | Whole number (0…1440) | |
| Saison | `tchinnin_SeasonCode` | Choice → Season Choice | |
| Fréquentation prévue | `tchinnin_ExpectedAttendance` | Whole number | |

Alternate key: (Parc, Date).

## Plan préventif — `tchinnin_vtgmnt_MaintenancePlan` (3,600)

Opération de maintenance récurrente prévue sur un équipement.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (150) | Primary name, Req |
| Équipement | `tchinnin_AssetId` | Lookup → Équipement | Req, Restrict |
| Type | `tchinnin_TypeCode` | Choice → Maintenance Plan Type Choice | Req |
| Périodicité | `tchinnin_PeriodDays` | Whole number | In days |
| Dernière exécution | `tchinnin_LastExecutionDate` | Date only | |
| Prochaine échéance | `tchinnin_NextDueDate` | Date only | |
| Durée estimée | `tchinnin_EstimatedHours` | Decimal (precision 2) | |
| Habilitation requise | `tchinnin_RequiredCertificationId` | Lookup → Habilitation | Remove link |
| Description | `tchinnin_Description` | Multiline text (4,000) | |

## Incident — `tchinnin_vtgmnt_Incident` (9,000)

Panne ou dysfonctionnement constaté sur un équipement.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Numéro | `tchinnin_Name` | **AutoNumber** `INC-{SEQNUM:6}` | Primary name |
| Équipement | `tchinnin_AssetId` | Lookup → Équipement | Req, Restrict |
| Pièce suspectée | `tchinnin_SuspectedInstalledPartId` | Lookup → Pièce installée | Remove link |
| Début | `tchinnin_StartDateTime` | Date and time | Req — Q3 |
| Fin | `tchinnin_EndDateTime` | Date and time | Q3 |
| Durée d'arrêt | `tchinnin_DowntimeMinutes` | Formula (Whole number) | **Calc** — `DateDiff(Start, End, Minutes)` |
| Visiteurs impactés | `tchinnin_ImpactedVisitors` | Whole number | **Calc** (seeded) |
| Symptôme | `tchinnin_SymptomCode` | Choice → Incident Symptom Choice | |
| Gravité | `tchinnin_SeverityCode` | Choice → Incident Severity Choice | Req |
| Statut | `tchinnin_StatusCode` | Choice → Incident Status Choice | Req, default Ouvert |
| Cause | `tchinnin_Cause` | Multiline text (4,000) | |

## Ordre de travail — `tchinnin_vtgmnt_WorkOrder` (55,000)

Intervention de maintenance planifiée ou réalisée sur un équipement.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Numéro | `tchinnin_Name` | **AutoNumber** `OT-{SEQNUM:6}` | Primary name |
| Titre | `tchinnin_Title` | Text (200) | Req |
| Équipement | `tchinnin_AssetId` | Lookup → Équipement | Req, Restrict |
| Type | `tchinnin_TypeCode` | Choice → Work Order Type Choice | Req |
| Statut | `tchinnin_StatusCode` | Choice → Work Order Status Choice | Req, default Créé |
| Priorité | `tchinnin_PriorityCode` | Choice → Work Order Priority Choice | Req, default Normale |
| Technicien | `tchinnin_TechnicianId` | Lookup → Technicien | Remove link |
| Début planifié | `tchinnin_PlannedStartDateTime` | Date and time | Q3 |
| Fin planifiée | `tchinnin_PlannedEndDateTime` | Date and time | |
| Début réel | `tchinnin_ActualStartDateTime` | Date and time | |
| Fin réelle | `tchinnin_ActualEndDateTime` | Date and time | |
| Durée estimée | `tchinnin_EstimatedHours` | Decimal (precision 2) | |
| Plan préventif | `tchinnin_MaintenancePlanId` | Lookup → Plan préventif | Remove link |
| Incident | `tchinnin_IncidentId` | Lookup → Incident | Remove link |
| Impact visiteurs | `tchinnin_VisitorImpact` | Whole number | 0 if outside opening hours |
| Coût des pièces | `tchinnin_PartsCost` | Rollup (Decimal) | **Calc** — SUM(lines.Coût), Q2 |
| Nombre de lignes | `tchinnin_LineCount` | Rollup (Whole number) | **Calc** — COUNT(lines) |
| Description | `tchinnin_Description` | Multiline text (4,000) | |
| Commentaire de clôture | `tchinnin_ClosingComment` | Multiline text (4,000) | |

## Ligne d'OT — `tchinnin_vtgmnt_WorkOrderLine` (200,000)

Action à réaliser sur une pièce dans le cadre d'un ordre de travail.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (200) | Primary name, Req |
| Ordre de travail | `tchinnin_WorkOrderId` | Lookup → Ordre de travail | Req, **Parental** |
| Pièce installée | `tchinnin_InstalledPartId` | Lookup → Pièce installée | Remove link |
| Référence pièce | `tchinnin_PartReferenceId` | Lookup → Référence pièce | Restrict — see Q-M2 |
| Action | `tchinnin_ActionCode` | Choice → Work Order Line Action Choice | Req |
| Quantité | `tchinnin_Quantity` | Whole number | Default 1 |
| Statut | `tchinnin_StatusCode` | Choice → Work Order Line Status Choice | Req, default À faire |
| Coût | `tchinnin_Cost` | Formula (Decimal) | **Calc** — `Quantity × 'Part reference'.'Unit price'` |

## Global Choices

| Display name | Schema name | Values |
|---|---|---|
| Season Choice | `tchinnin_vtgmnt_choice_Season` | Basse, Moyenne, Haute |
| Maintenance Plan Type Choice | `tchinnin_vtgmnt_choice_MaintenancePlanType` | Réglementaire, Constructeur, Interne |
| Incident Symptom Choice | `tchinnin_vtgmnt_choice_IncidentSymptom` | Bruit anormal, Vibrations, Arrêt d'urgence, Défaut électrique, Fuite, Autre |
| Incident Severity Choice | `tchinnin_vtgmnt_choice_IncidentSeverity` | Mineure, Majeure, Critique |
| Incident Status Choice | `tchinnin_vtgmnt_choice_IncidentStatus` | Ouvert, Résolu |
| Work Order Type Choice | `tchinnin_vtgmnt_choice_WorkOrderType` | Préventif, Correctif, Réglementaire |
| Work Order Status Choice | `tchinnin_vtgmnt_choice_WorkOrderStatus` | Créé, Planifié, En cours, Clôturé, Annulé |
| Work Order Priority Choice | `tchinnin_vtgmnt_choice_WorkOrderPriority` | Basse, Normale, Haute, Urgente |
| Work Order Line Action Choice | `tchinnin_vtgmnt_choice_WorkOrderLineAction` | Remplacement, Contrôle, Réglage, Lubrification |
| Work Order Line Status Choice | `tchinnin_vtgmnt_choice_WorkOrderLineStatus` | À faire, Fait, Non applicable |

## Open questions

- **Q-M1 — Incident schema name.** `tchinnin_vtgmnt_Incident` does not collide with the OOB `incident` (Case) table thanks to the prefix, but labels may confuse makers in the same environment. OK to keep?
- **Q-M2 — Ligne d'OT.Référence pièce** duplicates Pièce installée → Référence. Kept so a line can consume a part with no installed instance (lubricant, consumable) and so that the Coût formula has a one-hop lookup.
- **Q-M3 — Rollup refresh.** Coût des pièces / Nombre de lignes refresh asynchronously (≈ 1 h by default). Acceptable for the demo (the app can sum lines itself on the detail screen)?
