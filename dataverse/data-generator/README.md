# Reference data generator

`generate_reference_data.py` writes the `dataverse/data/*.dv.data.yaml` model of the reference tables (dvac-data). The output is deterministic (fixed seed): re-running it gives the same files, so the dvac-data plan stays empty once the model is applied.

- **What:** rows of Park (12), Themed Zone (72), Manufacturer (10), Asset Type (20), Certification (30), Part Reference (1,200), Asset (1,200) and Technician (150).
- **When:** after the schema of `tchinnin_vtgmnt_Core` is applied. Run the generator, then plan → confirm → apply with `dvac-data` (`--stage dev`).
- **Dependencies:** tables, global Choices and alternate keys in `dataverse/metadata/`.
- **Environments:** demo data, DEV only.

```sh
python3 dataverse/data-generator/generate_reference_data.py
```

Never edit the generated YAML files by hand: change the generator and re-run it.

## Hero data

| Code | Row |
|---|---|
| `PARC-01` | Vertigo Atlantique (Nantes): showcase and demo park (zone map + 3D ride), home of Le Kraken |
| `PARC-02` | Vertigo Île-de-France (Meaux): neighbouring park (future stock transfer) |
| `PARC-07` | Vertigo Costa Brava (Gérone): high season starts 21 days after the seeding date (opening calendar, deferred) |
| `EQ-KRAKEN` | Le Kraken: looping coaster by FAB-01 Altavia Rides, PARC-01, zone Les Abysses (`ZONE-01-1`), status Open |
| `TECH-HERO` | Julien Morvan, PARC-01, Expert, absent (sick leave) |

## Modelling choices

- Part families map to the 10 options of the *Part Family* Choice (guide wheels → Wheels, gearboxes, anti-rollback and belts → Lift and drive, sensors and breakers → Electrical, filters, pumps and exchangers → Hydraulics).
- Criticality: "maximal" = Safety, "high" = Availability, "medium" = Comfort.
- "B2V or BR" → B2V. Wheels, bearings and gearboxes require the ride maker's certification when one exists (Altavia, Brenner, Montañas, Dutch Motion).
- The glTF mesh name of each family (`wheels`, `lap_bar`, …) is not stored on Part Reference. It is kept in the generator (`FAMILIES`) for the installed parts seed.
- The 18 roaming group technicians (`TECH-G01`…`TECH-G18`) are attached to a home park, because Park is required on Technician.
- Maximum wear and critical part count are 0 until the installed parts are seeded.

## Deferred

Technician Certification and Opening Calendar: their alternate key contains a lookup (technician + certification, park + date), which dvac-data does not support.
