# Workforce — technicians and certifications

Maintenance technicians attached to a park, their availability, and the certifications (habilitations) they hold, required by parts and preventive plans.

```mermaid
erDiagram
  Park ||--o{ Technician : employs
  Technician ||--o{ TechnicianCertification : "holds (parental)"
  Certification ||--o{ TechnicianCertification : granted
```

## Technicien — `tchinnin_vtgmnt_Technician` (150)

Technicien de maintenance rattaché à un parc.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (100) | Primary name, Req — full name |
| Matricule | `tchinnin_EmployeeNumber` | Text (20) | Req, **AK** |
| Parc | `tchinnin_ParkId` | Lookup → Parc | Req, Restrict |
| E-mail | `tchinnin_Email` | Text (Email format, 100) | |
| Niveau | `tchinnin_LevelCode` | Choice → Technician Level Choice | |
| Taux horaire | `tchinnin_HourlyRate` | Decimal (precision 2) | Q2 (Decimal vs money) |
| Statut | `tchinnin_StatusCode` | Choice → Technician Status Choice | Req, default Actif |
| Début d'absence | `tchinnin_AbsenceStartDate` | Date only | |
| Fin d'absence | `tchinnin_AbsenceEndDate` | Date only | |
| Motif d'absence | `tchinnin_AbsenceReasonCode` | Choice → Absence Reason Choice | |
| Photo | `tchinnin_PhotoUrl` | Text (URL format, 500) | Avatar |

## Habilitation — `tchinnin_vtgmnt_Certification` (30)

Habilitation technique ou réglementaire nécessaire pour intervenir.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (100) | Primary name, Req |
| Code | `tchinnin_Code` | Text (20) | Req, **AK** |
| Domaine | `tchinnin_DomainCode` | Choice → Certification Domain Choice | Req |
| Validité | `tchinnin_ValidityMonths` | Whole number | In months |

## Habilitation de technicien — `tchinnin_vtgmnt_TechnicianCertification` (~600)

Habilitation détenue par un technicien, avec sa période de validité.

| Display name | Schema name | Type | Notes |
|---|---|---|---|
| Nom | `tchinnin_Name` | Text (150) | Primary name, Req — « Martin – Freins magnétiques » |
| Technicien | `tchinnin_TechnicianId` | Lookup → Technicien | Req, **Parental**, **AK** |
| Habilitation | `tchinnin_CertificationId` | Lookup → Habilitation | Req, Restrict, **AK** |
| Date d'obtention | `tchinnin_ObtainedDate` | Date only | |
| Date d'expiration | `tchinnin_ExpirationDate` | Date only | |

Alternate key: (Technicien, Habilitation).

## Global Choices

| Display name | Schema name | Values |
|---|---|---|
| Technician Level Choice | `tchinnin_vtgmnt_choice_TechnicianLevel` | Junior, Confirmé, Expert |
| Technician Status Choice | `tchinnin_vtgmnt_choice_TechnicianStatus` | Actif, Absent, Inactif |
| Absence Reason Choice | `tchinnin_vtgmnt_choice_AbsenceReason` | Maladie, Congés, Formation |
| Certification Domain Choice | `tchinnin_vtgmnt_choice_CertificationDomain` | Électrique, Mécanique, Hauteur, Hydraulique, Réglementaire |

## Open questions

- **Q-W1 — Link to Dataverse users.** Technicians are standalone records (no `systemuser` lookup) — enough for the demo?
- **Q-W2 — Absence** is a single period on the technician (current/next absence only). A history would need a separate table — not proposed for the demo.
