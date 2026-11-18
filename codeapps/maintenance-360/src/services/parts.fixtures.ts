/*
 * TEMPORARY fixtures — wear of the installed parts of an attraction, per part family, until
 * InstalledPart rows exist in Dataverse (next plan). Families per ride type mirror
 * 3d-models/src/catalog.ts; labels, reference prefixes and lifespans mirror the data generator
 * (dataverse/data-generator/generate_reference_data.py, `FAMILIES`).
 * The worst family carries the attraction wear (attraction wear = max of its parts).
 */
import { pick, rng } from "@/lib/prng"

type FamilyDef = { label: string; prefix: string; group: string; life: readonly [number, number] }

export const FAMILIES: Record<string, FamilyDef> = {
  wheels: { label: "Roues porteuses", prefix: "WHL", group: "Roues", life: [800, 1500] },
  guide_wheels: { label: "Roues de guidage", prefix: "GWH", group: "Roues", life: [800, 1500] },
  magnetic_brakes: { label: "Freins magnétiques", prefix: "MBR", group: "Freinage", life: [3000, 6000] },
  friction_brakes: { label: "Freins à friction", prefix: "FBR", group: "Freinage", life: [3000, 6000] },
  lift_chain: { label: "Chaîne de lift", prefix: "LFT", group: "Lift", life: [4000, 8000] },
  anti_rollback: { label: "Anti-recul", prefix: "ARB", group: "Lift", life: [4000, 8000] },
  lap_bar: { label: "Barres de sécurité", prefix: "LAP", group: "Sécurité", life: [5000, 10000] },
  harness: { label: "Harnais", prefix: "HRN", group: "Sécurité", life: [5000, 10000] },
  bearings: { label: "Roulements", prefix: "BRG", group: "Roulements", life: [2000, 5000] },
  cables: { label: "Câbles", prefix: "CBL", group: "Câbles", life: [3000, 6000] },
  motor: { label: "Moteur", prefix: "MOT", group: "Moteurs", life: [15000, 30000] },
  gearbox: { label: "Réducteur", prefix: "GBX", group: "Lift", life: [10000, 20000] },
  hydraulic_cylinder: { label: "Vérins hydrauliques", prefix: "HYD", group: "Hydraulique", life: [5000, 10000] },
  seals: { label: "Joints", prefix: "SEL", group: "Joints", life: [1000, 3000] },
  sensors: { label: "Capteurs de position", prefix: "SNS", group: "Électrique", life: [8000, 15000] },
}

/** Part families of each ride type (3d-models/src/catalog.ts). */
const TYPE_FAMILIES: Record<string, readonly string[]> = {
  "TYP-01": ["wheels", "guide_wheels", "magnetic_brakes", "friction_brakes", "lift_chain", "anti_rollback", "lap_bar", "harness", "bearings", "motor", "gearbox", "sensors", "seals"],
  "TYP-02": ["wheels", "guide_wheels", "magnetic_brakes", "friction_brakes", "lift_chain", "anti_rollback", "lap_bar", "bearings", "motor", "gearbox", "sensors", "seals"],
  "TYP-03": ["magnetic_brakes", "cables", "harness", "bearings", "motor", "gearbox", "sensors", "hydraulic_cylinder", "seals"],
  "TYP-04": ["cables", "lap_bar", "bearings", "motor", "gearbox", "sensors", "hydraulic_cylinder", "seals"],
  "TYP-05": ["wheels", "friction_brakes", "cables", "bearings", "motor", "gearbox", "sensors", "seals"],
  "TYP-06": ["friction_brakes", "bearings", "motor", "gearbox", "sensors", "seals"],
  "TYP-07": ["wheels", "friction_brakes", "lap_bar", "bearings", "motor", "gearbox", "sensors", "hydraulic_cylinder"],
  "TYP-08": ["wheels", "lift_chain", "anti_rollback", "bearings", "motor", "gearbox", "sensors", "seals"],
  "TYP-09": ["guide_wheels", "lift_chain", "anti_rollback", "harness", "bearings", "motor", "gearbox", "sensors", "seals"],
  "TYP-10": ["wheels", "guide_wheels", "friction_brakes", "lap_bar", "bearings", "motor", "sensors", "seals"],
  "TYP-11": ["friction_brakes", "bearings", "motor", "gearbox", "sensors", "seals"],
  "TYP-12": ["wheels", "cables", "bearings", "motor", "sensors", "seals"],
  "TYP-13": ["hydraulic_cylinder", "harness", "lap_bar", "bearings", "motor", "sensors", "seals"],
  "TYP-14": ["wheels", "guide_wheels", "friction_brakes", "bearings", "motor", "gearbox", "sensors"],
  "TYP-15": ["harness", "lap_bar", "friction_brakes", "bearings", "motor", "gearbox", "sensors", "hydraulic_cylinder", "seals"],
}
const DEFAULT_FAMILIES = ["bearings", "motor", "sensors", "seals"]

export type PartFamilyWear = {
  family: string
  label: string
  group: string
  /** Part reference (fixture). */
  ref: string
  wear: number
  /** Lifespan, hours. */
  life: number
  /** Last replacement, dd/mm/yyyy. */
  last: string
  stock: string
}

const dmy = (d: Date) => d.toLocaleDateString("fr-FR")

/** Wear per part family of one attraction, worst first; the worst equals the attraction wear. */
export function partFamiliesFixture(assetCode: string, typeCode: string, assetWear: number): PartFamilyWear[] {
  const fams = TYPE_FAMILIES[typeCode] ?? DEFAULT_FAMILIES
  const r = rng(`parts:${assetCode}`)
  const worst = Math.floor(r() * fams.length)
  const tag = assetCode.replace(/^EQ-/, "").slice(0, 3).toUpperCase()
  return fams
    .map((family, i) => {
      const def = FAMILIES[family] ?? { label: family, prefix: "PRT", group: "Autres", life: [2000, 5000] as const }
      const wear = i === worst ? assetWear : Math.round(Math.min(assetWear - 1, 10 + r() * Math.max(0, assetWear - 10)))
      const life = Math.round((def.life[0] + r() * (def.life[1] - def.life[0])) / 100) * 100
      const last = new Date(2026, 10, 2 - Math.round(30 + r() * 900))
      const stock = pick(r(), [[0.7, `${1 + Math.floor(r() * 12)} au magasin du parc`], [0.9, "Rupture · 1 commandée"], [1, "Rupture au groupe"]])
      return { family, label: def.label, group: def.group, ref: `${def.prefix}-${tag}-${String(100 + Math.floor(r() * 900))}`, wear, life, last: dmy(last), stock }
    })
    .sort((a, b) => b.wear - a.wear)
}

/** Wear of one modelled part (glTF mesh) of the family: the family value minus a small per-part spread. */
export function pieceWear(assetCode: string, mesh: string, familyWear: number, first: boolean): number {
  if (first) return familyWear
  return Math.max(5, familyWear - Math.floor(rng(`piece:${assetCode}:${mesh}`)() * 9))
}

/** Mockup `part.advice`. */
export function wearAdvice(wear: number, today = new Date()): string {
  if (wear > 85) {
    const due = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 16)
    return `Remplacement recommandé avant le ${due.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}`
  }
  if (wear >= 70) return "À surveiller : seuil d’alerte à 85 %"
  if (wear >= 50) return "À surveiller : seuil d’alerte à 70 %"
  return "État nominal"
}
