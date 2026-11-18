/*
 * TEMPORARY fixtures — indicator values and work orders of the equipment, until the transactional
 * data exists in Dataverse. Deterministic per asset code (same values on every load).
 *
 * Future Dataverse sources (next plan):
 * - wear:  max of InstalledPart.DailyWearPercent-based wear of the asset's installed parts
 * - late:  WorkOrder of the asset not closed after PlannedEnd
 * - dispo: 1 − Incident downtime / ParkCalendarDay opening minutes, over 30 days
 * - work orders: WorkOrder (type, planned start / end, status) of the asset
 *
 * Hero values follow the mockup (`project/Main.dc.html`): Le Kraken = 91,8 % · 94 % · 2 OT and the
 * three interventions of its Gantt.
 */
import type { Kpi } from "@/lib/health"
import { pick, rng } from "@/lib/prng"

export type WorkOrderType = "prev" | "corr" | "regl"

export type WorkOrder = {
  id: string
  /** Asset code. */
  asset: string
  title: string
  type: WorkOrderType
  /** Planned start, in days from today (0 = today). */
  day: number
  /** Planned duration, days. */
  days: number
}

const HERO_KPI: Record<string, Kpi> = {
  "EQ-KRAKEN": { dispo: 91.8, wear: 94, late: 2 },
}

const HERO_WORK_ORDERS: Record<string, ReadonlyArray<Omit<WorkOrder, "asset">>> = {
  "EQ-KRAKEN": [
    { id: "OT-47982", title: "Remplacement roulements de roue", type: "corr", day: 0, days: 3 },
    { id: "OT-48166", title: "Inspection hebdomadaire", type: "prev", day: 4, days: 1 },
    { id: "OT-48107", title: "Contrôle annuel par organisme agréé", type: "regl", day: 8, days: 2 },
  ],
}

const TITLES: Record<WorkOrderType, readonly string[]> = {
  prev: ["Inspection hebdomadaire", "Graissage des trains", "Visite trimestrielle", "Essais à vide", "Révision des nacelles", "Vidange circuit hydraulique"],
  corr: ["Remplacement galet de guidage", "Réglage capteurs de position", "Remplacement de l'automate de sécurité", "Réfection de la coque", "Remplacement pompe principale", "Capteur de porte"],
  regl: ["Contrôle annuel par organisme agréé", "Contrôle électrique", "Contrôle des harnais", "Contrôle des freins"],
}

const r1 = (x: number) => Math.round(x * 10) / 10

/** Indicator values of one equipment (attraction or technical asset). */
export function kpiFixture(code: string, ride: boolean): Kpi {
  const hero = HERO_KPI[code]
  if (hero) return hero
  const r = rng(`kpi:${code}`)
  // Park bias (asset codes EQ-<park>-<n>): some parks are in better shape than others, so that the
  // group map shows the 4 levels. The showcase park (PARC-01, home of Le Kraken) is the worst one.
  const parkNo = code.slice(3, 5)
  const bias = parkNo === "01" ? 1.15 : rng(`park:${parkNo}`)()
  const dispo = pick(r(), [[0.66, 97 + r() * 3], [0.88, 95 + r() * 2], [0.97, 93 + r() * 2], [1, 86 + r() * 7]])
  const wear = pick(r(), [[0.94, 12 + r() * 70], [1, 86 + r() * 11]])
  const p0 = 0.93 - bias * 0.3
  const late = ride ? pick(r(), [[p0, 0], [p0 + (1 - p0) * 0.6, 1], [p0 + (1 - p0) * 0.9, 2], [1, 3]]) : pick(r(), [[0.92, 0], [1, 1]])
  return { dispo: Math.min(100, r1(dispo)), wear: Math.round(wear), late }
}

/** Interventions planned on one equipment over the next 14 days. */
export function workOrderFixtures(code: string): WorkOrder[] {
  const hero = HERO_WORK_ORDERS[code]
  if (hero) return hero.map((w) => ({ ...w, asset: code }))
  const r = rng(`ot:${code}`)
  const n = pick(r(), [[0.3, 0], [0.65, 1], [0.9, 2], [1, 3]])
  return Array.from({ length: n }, (_, i) => {
    const type = pick<WorkOrderType>(r(), [[0.5, "prev"], [0.8, "corr"], [1, "regl"]])
    const titles = TITLES[type]
    return {
      id: `OT-${48000 + Math.floor(r() * 999)}`,
      asset: code,
      title: titles[Math.floor(r() * titles.length)]!,
      type,
      day: Math.floor(r() * 12) + (i === 0 ? 0 : 1),
      days: pick(r(), [[0.5, 1], [0.8, 2], [0.95, 3], [1, 5]]),
    }
  }).sort((a, b) => a.day - b.day)
}
