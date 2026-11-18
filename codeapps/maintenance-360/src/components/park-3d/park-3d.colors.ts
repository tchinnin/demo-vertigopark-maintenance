/** Projection and part-wear colours of the Parcs path (mockup `MONTHS`, `wc`, `wearLegend`). */

/** Projection months (mockup `MONTHS`): index 0 = today. */
export const PROJECTION_MONTHS = [
  "nov. 2026", "déc. 2026", "janv. 2027", "févr. 2027", "mars 2027", "avr. 2027", "mai 2027",
  "juin 2027", "juil. 2027", "août 2027", "sept. 2027", "oct. 2027", "nov. 2027",
]

export const projectionLabel = (months: number) => (months === 0 ? "aujourd'hui" : `+${months} mois`)

/** Mockup `wc`: colour of a part wear. */
export const wearColor = (w: number) =>
  w > 85 ? "var(--wear-4)" : w >= 70 ? "var(--wear-3)" : w >= 50 ? "var(--wear-2)" : "var(--wear-1)"

/** Mockup `wearLegend`. */
export const WEAR_LEGEND = [
  { c: "var(--wear-1)", label: "< 50 %" },
  { c: "var(--wear-2)", label: "50–70 %" },
  { c: "var(--wear-3)", label: "70–85 %" },
  { c: "var(--wear-4)", label: "> 85 %" },
] as const
