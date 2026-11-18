import { soft } from "@/lib/health"
import type { WorkOrderType } from "@/services/kpi.service"

/** Mockup `TY`: label and colour of each work-order type. */
export const WO_TYPE: Record<WorkOrderType, readonly [string, string]> = {
  prev: ["Préventif", "var(--ot-prev)"],
  corr: ["Correctif", "var(--ot-corr)"],
  regl: ["Réglementaire", "var(--ot-regl)"],
}

export const GANTT_DAYS = 14
const DAYN = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."]
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]

/** Mockup `days14`: 14 days from today, today in bold, week-ends dimmed. */
export function ganttDays(today = new Date()) {
  return Array.from({ length: GANTT_DAYS }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i)
    return { key: i, label: `${DAYN[d.getDay()]} ${d.getDate()}`, today: i === 0, weekend: d.getDay() === 0 || d.getDay() === 6 }
  })
}

/** Mockup dock subtitle period: "du 2 au 15 nov.". */
export function ganttPeriod(today = new Date()) {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + GANTT_DAYS - 1)
  const from = end.getMonth() === today.getMonth() ? `${today.getDate()}` : `${today.getDate()} ${MONTHS[today.getMonth()]}`
  return `du ${from} au ${end.getDate()} ${MONTHS[end.getMonth()]}`
}

/** Position of the "now" line within the 14-day track, % (mockup: accent line at 3 %). */
export const nowPct = (now = new Date()) => ((now.getHours() + now.getMinutes() / 60) / 24 / GANTT_DAYS) * 100

/** Offset or width of `days` days on the 14-day track, %. */
export const pct = (days: number) => `${((days / GANTT_DAYS) * 100).toFixed(2)}%`

export const typeSoft = (t: WorkOrderType, n: number) => soft(WO_TYPE[t][1], n)
