/**
 * Types d'équipement modélisés en 3D (attractions TYP-01…15).
 * Source : dataverse/data-generator/generate_reference_data.py (ASSET_TYPES, TYPE_FAMILIES) —
 * à garder synchronisé. `slug` = nom du fichier (tchinnin_modelurl = /models/<slug>.glb).
 * Les infrastructures (TYP-16…20) n'ont pas de modèle 3D.
 */
import type { Famille } from "./core/model.ts"

export interface CatalogEntry {
  code: string
  slug: string
  nom: string
  /** Familles de pièces du type : le modèle doit en couvrir chacune, et aucune autre. */
  familles: Famille[]
}

export const CATALOG: CatalogEntry[] = [
  { code: "TYP-01", slug: "grand-huit-looping", nom: "Grand huit à looping", familles: ["wheels", "guide_wheels", "magnetic_brakes", "friction_brakes", "lift_chain", "anti_rollback", "lap_bar", "harness", "bearings", "motor", "gearbox", "sensors", "seals"] },
  { code: "TYP-02", slug: "grand-huit-familial", nom: "Grand huit familial", familles: ["wheels", "guide_wheels", "magnetic_brakes", "friction_brakes", "lift_chain", "anti_rollback", "lap_bar", "bearings", "motor", "gearbox", "sensors", "seals"] },
  { code: "TYP-03", slug: "tour-de-chute", nom: "Tour de chute", familles: ["magnetic_brakes", "cables", "harness", "bearings", "motor", "gearbox", "sensors", "hydraulic_cylinder", "seals"] },
  { code: "TYP-04", slug: "chaises-volantes", nom: "Chaises volantes", familles: ["cables", "lap_bar", "bearings", "motor", "gearbox", "sensors", "hydraulic_cylinder", "seals"] },
  { code: "TYP-05", slug: "grande-roue", nom: "Grande roue", familles: ["wheels", "friction_brakes", "cables", "bearings", "motor", "gearbox", "sensors", "seals"] },
  { code: "TYP-06", slug: "carrousel", nom: "Carrousel", familles: ["friction_brakes", "bearings", "motor", "gearbox", "sensors", "seals"] },
  { code: "TYP-07", slug: "bateau-pirate", nom: "Bateau pirate", familles: ["wheels", "friction_brakes", "lap_bar", "bearings", "motor", "gearbox", "sensors", "hydraulic_cylinder"] },
  { code: "TYP-08", slug: "buches", nom: "Bûches", familles: ["wheels", "lift_chain", "anti_rollback", "bearings", "motor", "gearbox", "sensors", "seals"] },
  { code: "TYP-09", slug: "rapides-bouees", nom: "Rapides en bouées", familles: ["guide_wheels", "lift_chain", "anti_rollback", "harness", "bearings", "motor", "gearbox", "sensors", "seals"] },
  { code: "TYP-10", slug: "train-fantome", nom: "Train fantôme", familles: ["wheels", "guide_wheels", "friction_brakes", "lap_bar", "bearings", "motor", "sensors", "seals"] },
  { code: "TYP-11", slug: "tasses-tournantes", nom: "Tasses tournantes", familles: ["friction_brakes", "bearings", "motor", "gearbox", "sensors", "seals"] },
  { code: "TYP-12", slug: "auto-tamponneuses", nom: "Auto-tamponneuses", familles: ["wheels", "cables", "bearings", "motor", "sensors", "seals"] },
  { code: "TYP-13", slug: "simulateur", nom: "Simulateur", familles: ["hydraulic_cylinder", "harness", "lap_bar", "bearings", "motor", "sensors", "seals"] },
  { code: "TYP-14", slug: "petit-train", nom: "Petit train", familles: ["wheels", "guide_wheels", "friction_brakes", "bearings", "motor", "gearbox", "sensors"] },
  { code: "TYP-15", slug: "kamikaze", nom: "Kamikaze", familles: ["harness", "lap_bar", "friction_brakes", "bearings", "motor", "gearbox", "sensors", "hydraulic_cylinder", "seals"] },
]

export function findType(codeOrSlug: string): CatalogEntry {
  const e = CATALOG.find((c) => c.code === codeOrSlug.toUpperCase() || c.slug === codeOrSlug)
  if (!e) throw new Error(`Type inconnu : ${codeOrSlug} (attendu TYP-01…TYP-15 ou un slug)`)
  return e
}
