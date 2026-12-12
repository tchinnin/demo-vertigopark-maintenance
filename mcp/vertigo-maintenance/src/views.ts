/** Construction de la vue « attraction en 3D » (structuredContent du widget) et de son résumé texte. */
import type { CallToolResult } from "@modelcontextprotocol/server";
import { WEAR_THRESHOLDS, type RideSummary, type RideView, type WorkOrderSummary } from "./contracts.js";
import { addDays } from "./domain.js";
import type { ToolContext } from "./tools/context.js";
import { fitResponse, frDateTime, ok } from "./tools/shared.js";

export const CALENDAR_DAYS = 14;

export async function buildRideView(ctx: ToolContext, ride: RideSummary, created?: WorkOrderSummary): Promise<RideView> {
  const today = ctx.today();
  const [type, parts, workOrders, calendar] = await Promise.all([
    ctx.repo.assetType(ride.typeId),
    ctx.repo.parts(ride),
    ctx.repo.openWorkOrders(ride.id),
    ctx.repo.calendar(ride.parkId, addDays(today, 1), CALENDAR_DAYS),
  ]);
  return {
    kind: "ride",
    today,
    ride,
    model: { assetTypeId: type.id, fileName: type.modelFileName },
    parts,
    workOrders,
    calendar,
    ...(created ? { created } : {}),
  };
}

export const woLine = (w: WorkOrderSummary) =>
  `- ${w.number} · ${w.title} · ${w.type}, ${w.status}, priorité ${w.priority.toLowerCase()} · ${frDateTime(w.plannedStart)} · ${w.partIds.length} pièce(s)`;

export function rideText(view: RideView, limit = Infinity): string {
  const { ride, parts } = view;
  const critical = parts.filter((p) => p.wear > WEAR_THRESHOLDS.critical);
  const warn = parts.filter((p) => p.wear >= WEAR_THRESHOLDS.warn && p.wear <= WEAR_THRESHOLDS.critical);
  const lines = [
    `${ride.name} (${ride.code}) · ${ride.typeName} · ${ride.parkName}${ride.zoneName ? `, zone ${ride.zoneName}` : ""} · statut ${ride.status}.`,
    `${parts.length} pièces suivies : ${critical.length} critiques (> ${WEAR_THRESHOLDS.critical} %), ${warn.length} à surveiller (${WEAR_THRESHOLDS.warn}–${WEAR_THRESHOLDS.critical} %).` +
      (view.model.fileName ? "" : " Pas de modèle 3D pour ce type d'équipement."),
  ];
  if (view.created) lines.push(`OT créé : ${woLine(view.created).slice(2)}.`);
  const shown = parts.slice(0, limit);
  if (shown.length) {
    lines.push("Pièces, de la plus usée à la moins usée (id entre crochets, pour create_work_order) :");
    for (const p of shown) {
      lines.push(
        `- ${p.label} : ${p.wear} % (${p.counter}/${p.lifespan} ${p.unit}) · ${p.family}, ${p.criticality.toLowerCase()}` +
          ` · réf. ${p.reference.code}, stock ${p.stock ?? "?"}` +
          (p.openWorkOrder ? ` · déjà dans ${p.openWorkOrder.number}` : "") +
          ` [${p.id}]`,
      );
    }
    if (shown.length < parts.length) lines.push(`(… ${parts.length - shown.length} pièces moins usées non listées)`);
  }
  if (view.workOrders.length) lines.push("OT ouverts sur l'attraction :", ...view.workOrders.map(woLine));
  else lines.push("Aucun OT ouvert sur l'attraction.");
  return lines.join("\n");
}

/** Réponse texte + structuredContent, sous le budget de taille (le texte est tronqué d'abord, puis les pièces). */
export function rideResult(view: RideView): CallToolResult {
  return fitResponse(view.parts.length, (limit) => ok(rideText(view, Math.min(limit, 40)), limit >= view.parts.length ? view : { ...view, parts: view.parts.slice(0, limit) }));
}
