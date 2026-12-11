/**
 * Règles métier pures (sans I/O) : libellés des choix Dataverse, usure, créneau hors ouverture,
 * fuseau horaire. Testées dans test/domain.test.ts.
 */
import { WEAR_THRESHOLDS, type CalendarDay, type WorkOrderPriority, type WorkOrderStatus, type WorkOrderType } from "./contracts.js";

/** Valeurs des choix globaux (préfixe d'options 99961, voir dataverse/model/*.md). */
const BASE = 999610000;
const labels = (...l: string[]) => (v: number | null | undefined) => (v == null ? "—" : (l[v - BASE] ?? String(v)));

export const assetStatusLabel = labels("Ouvert", "Fermé pour maintenance", "En panne");
export const partFamilyLabel = labels(
  "Roues", "Freinage", "Lift et entraînement", "Sécurité passagers", "Roulements", "Câbles", "Moteurs", "Joints", "Électrique", "Hydraulique",
);
export const criticalityLabel = labels("Sécurité", "Disponibilité", "Confort");
export const lifespanUnitLabel = labels("heures", "cycles", "jours");
export const workOrderTypeLabel = labels("Préventif", "Correctif", "Réglementaire");
export const workOrderStatusLabel = labels("Créé", "Planifié", "En cours", "Clôturé", "Annulé");
export const workOrderPriorityLabel = labels("Basse", "Normale", "Haute", "Urgente");

export const ASSET_CATEGORY_RIDE = BASE;
export const WORK_ORDER_TYPE: Record<WorkOrderType, number> = { Preventive: BASE, Corrective: BASE + 1, Regulatory: BASE + 2 };
export const WORK_ORDER_PRIORITY: Record<WorkOrderPriority, number> = { Low: BASE, Normal: BASE + 1, High: BASE + 2, Urgent: BASE + 3 };
export const WORK_ORDER_STATUS: Record<WorkOrderStatus, number> = {
  Created: BASE, Planned: BASE + 1, InProgress: BASE + 2, Closed: BASE + 3, Cancelled: BASE + 4,
};
/** Statuts d'un OT encore ouvert : créé, planifié, en cours. */
export const OPEN_WORK_ORDER_STATUSES = [WORK_ORDER_STATUS.Created, WORK_ORDER_STATUS.Planned, WORK_ORDER_STATUS.InProgress];
export const LINE_ACTION_REPLACEMENT = BASE;
export const LINE_STATUS_TODO = BASE;

/** % d'usure d'une pièce installée : min(100, compteur / durée de vie × 100), arrondi (formule de la colonne WearPercent). */
export function wearPercent(counter: number | null | undefined, lifespan: number | null | undefined): number {
  if (!lifespan || lifespan <= 0 || counter == null) return 0;
  return Math.round(Math.min(100, (counter / lifespan) * 100));
}

export type WearLevel = "ok" | "watch" | "warn" | "critical";
export function wearLevel(pct: number): WearLevel {
  if (pct > WEAR_THRESHOLDS.critical) return "critical";
  if (pct >= WEAR_THRESHOLDS.warn) return "warn";
  if (pct >= WEAR_THRESHOLDS.watch) return "watch";
  return "ok";
}

/** Libellé de la pièce sans le suffixe « · <équipement> » des données de démo. */
export function partLabel(name: string, assetName: string): string {
  const suffix = ` · ${assetName}`;
  return name.endsWith(suffix) ? name.slice(0, -suffix.length) : name;
}

/** Priorité suggérée : urgente si une pièce est à 100 %, haute au-delà du seuil critique, normale sinon. */
export function suggestedPriority(wears: number[]): WorkOrderPriority {
  const max = Math.max(0, ...wears);
  if (max >= 100) return "Urgent";
  if (max > WEAR_THRESHOLDS.critical) return "High";
  return "Normal";
}

/** Durée estimée (heures, au quart d'heure supérieur) : somme des durées d'intervention des références. */
export function estimatedHours(minutes: Array<number | null | undefined>): number {
  const total = minutes.reduce<number>((s, m) => s + (m ?? 60), 0);
  return Math.ceil(total / 15) / 4;
}

// --- Fuseau horaire -------------------------------------------------------------------------
// Les horaires d'ouverture sont en heure locale du parc. Tous les parcs de la démo sont en
// Europe centrale : on convertit avec Europe/Paris.
export const PARK_TIME_ZONE = "Europe/Paris";

/** Décalage (minutes) d'un fuseau par rapport à UTC à un instant donné. */
function tzOffsetMinutes(instant: Date, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(instant).map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year!, +parts.month! - 1, +parts.day!, +parts.hour!, +parts.minute!);
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/** « 2026-12-14 » + 360 min (06:00 heure du parc) → ISO UTC. */
export function localToUtcIso(date: string, minute: number, timeZone = PARK_TIME_ZONE): string {
  const naive = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), 0, minute);
  // Deux passes : le décalage dépend de l'instant (heure d'été).
  let utc = naive - tzOffsetMinutes(new Date(naive), timeZone) * 60_000;
  utc = naive - tzOffsetMinutes(new Date(utc), timeZone) * 60_000;
  return new Date(utc).toISOString().replace(".000Z", "Z");
}

/** Date du jour (YYYY-MM-DD) dans le fuseau des parcs. */
export const parkToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: PARK_TIME_ZONE }).format(now);

/** Heure de début au plus tôt d'une intervention un jour d'ouverture (06:00). */
export const EARLIEST_START_MINUTE = 6 * 60;

export interface Slot {
  date: string;
  startMinute: number;
  endMinute: number;
  /** true : le créneau ne chevauche pas les heures d'ouverture (impact visiteurs nul). */
  outsideOpeningHours: boolean;
}

/**
 * Premier créneau hors ouverture à partir de `fromDate` : un jour de fermeture (08:00 → 08:00 + durée),
 * ou un jour d'ouverture avant l'ouverture (fin = heure d'ouverture, début ≥ 06:00).
 * À défaut, le lendemain de `fromDate` à 06:00 (créneau qui chevauche l'ouverture).
 */
export function suggestSlot(calendar: CalendarDay[], hours: number, fromDate: string): Slot {
  const duration = Math.max(15, Math.round(hours * 60));
  for (const day of [...calendar].sort((a, b) => a.date.localeCompare(b.date))) {
    if (day.date < fromDate) continue;
    if (!day.isOpen) return { date: day.date, startMinute: 8 * 60, endMinute: 8 * 60 + duration, outsideOpeningHours: true };
    const opening = day.openingMinute ?? 10 * 60;
    if (opening - duration >= EARLIEST_START_MINUTE) {
      return { date: day.date, startMinute: opening - duration, endMinute: opening, outsideOpeningHours: true };
    }
  }
  const date = calendar.find((d) => d.date >= fromDate)?.date ?? fromDate;
  return { date, startMinute: EARLIEST_START_MINUTE, endMinute: EARLIEST_START_MINUTE + duration, outsideOpeningHours: false };
}

/** Ajoute n jours à une date YYYY-MM-DD. */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Minuscules sans accents, pour comparer des noms saisis par l'utilisateur. */
export const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Échappe une chaîne pour un littéral OData ('…'). */
export const odataString = (s: string) => `'${s.replace(/'/g, "''")}'`;
