/*
 * Indicateur global — mockup `project/Main.dc.html` (`LV`, `lvDispo`, `lvWear`, `lvLate*`, `chipSt`,
 * `health`, `pw`). Three indicators (availability, wear, late work orders) share 4 severity levels;
 * the colour is the worst level, the tied drivers are named and their bars stay opaque.
 * Values are measured per attraction and aggregated upwards: attraction → zone → park.
 */
import type { CSSProperties } from "react"

export type Kpi = {
  /** Availability over 30 days, %. */
  dispo: number
  /** Wear, % (max of the installed parts for an attraction, average below). */
  wear: number
  /** Late work orders (sum below the attraction). */
  late: number
}

/** Aggregation scope: the late-work-order thresholds grow with the number of attractions. */
export type HealthScope = "attraction" | "zone" | "park"

export type Level = 0 | 1 | 2 | 3

/** Mockup `LV`: label and colour of each level. */
export const LEVELS: ReadonlyArray<readonly [string, string]> = [
  ["Bon", "var(--wear-1)"],
  ["À surveiller", "var(--wear-2)"],
  ["Alerte", "var(--wear-3)"],
  ["Critique", "var(--wear-4)"],
]

export const lvDispo = (d: number): Level => (d >= 97 ? 0 : d >= 95 ? 1 : d >= 93 ? 2 : 3)
export const lvWear = (w: number): Level => (w > 85 ? 3 : w >= 70 ? 2 : w >= 50 ? 1 : 0)
/** Mockup `lvLateE` / `lvLateZ` / `lvLateP`. */
const LATE_THRESHOLDS: Record<HealthScope, readonly [number, number, number]> = {
  attraction: [1, 2, 3],
  zone: [2, 4, 6],
  park: [8, 12, 16],
}
export const lvLate = (n: number, scope: HealthScope): Level => {
  const [a, b, c] = LATE_THRESHOLDS[scope]
  return n >= c ? 3 : n >= b ? 2 : n >= a ? 1 : 0
}

/** French decimal with one digit (mockup `fr1`). */
export const fr1 = (x: number) => x.toFixed(1).replace(".", ",")

/** Mockup `soft`: colour mixed with transparency. */
export const soft = (c: string, n = 18) => `color-mix(in srgb, ${c} ${n}%, transparent)`

/** Mockup `chipSt`: neutral outline for "Bon", tinted chip otherwise. */
export const chipStyle = (lv: Level): CSSProperties =>
  lv === 0
    ? { background: "transparent", color: "var(--ink)", boxShadow: "inset 0 0 0 1px var(--border)" }
    : { background: soft(LEVELS[lv]![1], 16), color: LEVELS[lv]![1] }

export type HealthIndicator = {
  /** Short key shown in the chip text ("Dispo", "Usure", "Retard"). */
  k: string
  label: string
  /** Formatted value ("91,8 %", "94 %", "2 OT"). */
  text: string
  lv: Level
  level: string
  color: string
}

export type Health = {
  lv: Level
  /** Number of indicators at the worst level. */
  n: number
  level: string
  color: string
  /** "Nominal" or the drivers ("Usure 94 % · Retard 2 OT"). */
  text: string
  /** The 3 bars of the glyph: colour of each level, opaque only for the drivers. */
  bars: ReadonlyArray<{ color: string; opacity: number }>
  inds: ReadonlyArray<HealthIndicator>
}

/** Mockup `health(dispo, wear, late, lateFn)`. */
export function health(kpi: Kpi, scope: HealthScope): Health {
  const inds = [
    { k: "Dispo", label: "Disponibilité", text: `${fr1(kpi.dispo)} %`, lv: lvDispo(kpi.dispo) },
    { k: "Usure", label: "Usure", text: `${Math.round(kpi.wear)} %`, lv: lvWear(kpi.wear) },
    { k: "Retard", label: "OT en retard", text: `${kpi.late} OT`, lv: lvLate(kpi.late, scope) },
  ].map((i) => ({ ...i, level: LEVELS[i.lv]![0], color: LEVELS[i.lv]![1] }))
  const lv = Math.max(...inds.map((i) => i.lv)) as Level
  const drivers = inds.filter((i) => i.lv === lv)
  return {
    lv,
    n: drivers.length,
    level: LEVELS[lv]![0],
    color: LEVELS[lv]![1],
    text: lv === 0 ? "Nominal" : drivers.map((i) => `${i.k} ${i.text}`).join(" · "),
    bars: inds.map((i) => ({ color: i.color, opacity: i.lv === lv ? 1 : 0.3 })),
    inds,
  }
}

/** Zone / park aggregation (mockup): average availability, rounded average wear, sum of late work orders. */
export function aggregate(children: ReadonlyArray<Kpi>): Kpi {
  if (children.length === 0) return { dispo: 100, wear: 0, late: 0 }
  const avg = (f: (k: Kpi) => number) => children.reduce((s, k) => s + f(k), 0) / children.length
  return {
    // rounded like its label, so that the level matches the value shown ("97,0 %" is Bon)
    dispo: Math.round(avg((k) => k.dispo) * 10) / 10,
    wear: Math.round(avg((k) => k.wear)),
    late: children.reduce((s, k) => s + k.late, 0),
  }
}

/**
 * Projected wear after `months` (mockup `pw`: +1.4 pt / month, capped at 99). PROVISIONAL until the
 * daily wear rate of the installed parts is available.
 */
export const projectWear = (wear: number, months: number) => Math.min(99, Math.round(wear + months * 1.4))

/** Severity order of the mockup lists: level, then number of drivers. */
export const bySeverity = (a: Health, b: Health) => b.lv - a.lv || b.n - a.n
