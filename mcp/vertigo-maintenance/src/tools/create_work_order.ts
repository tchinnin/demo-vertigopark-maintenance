import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import type { WorkOrderPriority, WorkOrderType } from "../contracts.js";
import {
  LINE_ACTION_REPLACEMENT, LINE_STATUS_TODO, WORK_ORDER_PRIORITY, WORK_ORDER_STATUS, WORK_ORDER_TYPE, addDays, estimatedHours,
  localToUtcIso, suggestSlot, suggestedPriority,
} from "../domain.js";
import { SETS, toWorkOrder } from "../repository.js";
import { buildRideView, CALENDAR_DAYS, rideResult } from "../views.js";
import { WIDGETS } from "../widgets.js";
import type { ToolRegistrar } from "./context.js";
import { fail, safely, WRITE_ANNOTATIONS } from "./shared.js";

const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Date et heure attendues au format YYYY-MM-DDTHH:mm, heure locale du parc, par exemple 2026-12-14T06:00");

const input = z.object({
  ride: z.string().trim().min(1).describe("Attraction : code (EQ-06-004), id ou nom"),
  park: z.string().trim().min(1).optional().describe("Parc, si le nom de l'attraction est ambigu"),
  partIds: z.array(z.string().uuid()).min(1).max(50).describe("Ids des pièces installées à remplacer (donnés par open_ride_3d)"),
  title: z.string().trim().min(1).max(200).optional().describe("Titre de l'OT (par défaut « Remplacement de N pièce(s) usée(s) – <attraction> »)"),
  type: z.enum(["Preventive", "Corrective", "Regulatory"]).optional().describe("Type d'OT : Preventive (défaut), Corrective ou Regulatory"),
  priority: z.enum(["Low", "Normal", "High", "Urgent"]).optional()
    .describe("Priorité ; par défaut Urgent si une pièce est à 100 %, High au-delà de 85 %, Normal sinon"),
  plannedStart: localDateTime.optional().describe("Début planifié, heure locale du parc. Par défaut : premier créneau hors ouverture du parc"),
  plannedEnd: localDateTime.optional().describe("Fin planifiée, heure locale du parc. Par défaut : début + durée estimée"),
  description: z.string().trim().max(3000).optional().describe("Commentaire ajouté à la description générée (pièces et usure)"),
}).strict();

type Args = z.infer<typeof input>;

const splitLocal = (s: string) => ({ date: s.slice(0, 10), minute: Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16)) });

export const registerCreateWorkOrder: ToolRegistrar = (server, ctx) => {
  registerAppTool(
    server,
    "create_work_order",
    {
      title: "Créer un ordre de travail de remplacement de pièces",
      description:
        "Crée dans Dataverse un ordre de travail (OT, statut Créé) sur une attraction, avec une ligne « Remplacement » par pièce installée choisie. " +
        "Durée estimée = somme des durées d'intervention des références ; créneau par défaut = premier créneau hors heures d'ouverture du parc " +
        "(impact visiteurs 0). Refuse une pièce déjà présente dans un OT ouvert. " +
        "Avant d'appeler cet outil depuis la conversation, récapituler l'attraction, les pièces, le créneau et la priorité, et obtenir un oui explicite. " +
        "Renvoie la vue 3D de l'attraction mise à jour (widget).",
      inputSchema: input,
      annotations: WRITE_ANNOTATIONS,
      _meta: { ui: { resourceUri: WIDGETS.ride3d } },
    },
    async (args: Args) =>
      safely(async () => {
        const ride = await ctx.repo.resolveRide(args.ride, args.park);
        const parts = await ctx.repo.parts(ride);
        const byId = new Map(parts.map((p) => [p.id.toLowerCase(), p]));
        const ids = [...new Set(args.partIds.map((id) => id.toLowerCase()))];
        const missing = ids.filter((id) => !byId.has(id));
        if (missing.length) return fail(`Pièce(s) introuvable(s) sur ${ride.name} (${ride.code}) : ${missing.join(", ")}. Reprenez les ids donnés par open_ride_3d.`);
        const selected = ids.map((id) => byId.get(id)!);
        const busy = selected.filter((p) => p.openWorkOrder);
        if (busy.length) {
          return fail(`Déjà dans un OT ouvert : ${busy.map((p) => `${p.label} (${p.openWorkOrder!.number})`).join(", ")}. Retirez ces pièces ou complétez l'OT existant.`);
        }

        const hours = estimatedHours(selected.map((p) => p.reference.replacementMinutes));
        let start: { date: string; minute: number };
        let end: { date: string; minute: number };
        let outsideOpeningHours: boolean | undefined;
        if (args.plannedStart) {
          start = splitLocal(args.plannedStart);
          end = args.plannedEnd ? splitLocal(args.plannedEnd) : { date: start.date, minute: start.minute + Math.round(hours * 60) };
          if (`${end.date}${String(end.minute).padStart(4, "0")}` <= `${start.date}${String(start.minute).padStart(4, "0")}`) {
            return fail("La fin planifiée doit être après le début.");
          }
        } else {
          if (args.plannedEnd) return fail("Indiquez plannedStart avec plannedEnd.");
          const tomorrow = addDays(ctx.today(), 1);
          const slot = suggestSlot(await ctx.repo.calendar(ride.parkId, tomorrow, CALENDAR_DAYS), hours, tomorrow);
          start = { date: slot.date, minute: slot.startMinute };
          end = { date: slot.date, minute: slot.endMinute };
          outsideOpeningHours = slot.outsideOpeningHours;
        }

        const type: WorkOrderType = args.type ?? "Preventive";
        const priority: WorkOrderPriority = args.priority ?? suggestedPriority(selected.map((p) => p.wear));
        const title = (args.title ?? `Remplacement de ${selected.length} pièce${selected.length > 1 ? "s" : ""} usée${selected.length > 1 ? "s" : ""} – ${ride.name}`).slice(0, 200);
        const description = [
          "Pièces à remplacer :",
          ...selected.map((p) => `- ${p.label} : usure ${p.wear} % (${p.counter}/${p.lifespan} ${p.unit}), réf. ${p.reference.code}, stock parc ${p.stock ?? "?"}`),
          ...(args.description ? ["", args.description] : []),
          "",
          "Créé depuis l'agent VertigoPark Maintenance (MCP).",
        ].join("\n").slice(0, 4000);

        const ids2 = await ctx.dv.batch([
          {
            method: "POST",
            path: SETS.workOrder,
            body: {
              tchinnin_title: title,
              "tchinnin_AssetId@odata.bind": `/${SETS.asset}(${ride.id})`,
              tchinnin_typecode: WORK_ORDER_TYPE[type],
              tchinnin_statuscode: WORK_ORDER_STATUS.Created,
              tchinnin_prioritycode: WORK_ORDER_PRIORITY[priority],
              tchinnin_plannedstartdatetime: localToUtcIso(start.date, start.minute),
              tchinnin_plannedenddatetime: localToUtcIso(end.date, end.minute),
              tchinnin_estimatedhours: hours,
              ...(outsideOpeningHours ? { tchinnin_visitorimpact: 0 } : {}),
              tchinnin_description: description,
            },
          },
          ...selected.map((p) => ({
            method: "POST" as const,
            path: SETS.workOrderLine,
            body: {
              tchinnin_name: `Remplacement – ${p.label}`.slice(0, 200),
              "tchinnin_WorkOrderId@odata.bind": "$1",
              "tchinnin_InstalledPartId@odata.bind": `/${SETS.installedPart}(${p.id})`,
              ...(p.reference.id ? { "tchinnin_PartReferenceId@odata.bind": `/${SETS.partReference}(${p.reference.id})` } : {}),
              tchinnin_actioncode: LINE_ACTION_REPLACEMENT,
              tchinnin_quantity: 1,
              tchinnin_statuscode: LINE_STATUS_TODO,
            },
          })),
        ]);
        const woId = ids2[0];
        if (!woId) return fail("Dataverse n'a pas renvoyé l'id de l'OT créé.");
        const row = await ctx.dv.get<Record<string, unknown>>(
          SETS.workOrder,
          woId,
          "$select=tchinnin_vtgmnt_workorderid,tchinnin_name,tchinnin_title,tchinnin_typecode,tchinnin_statuscode,tchinnin_prioritycode,tchinnin_plannedstartdatetime,tchinnin_plannedenddatetime",
        );
        const created = toWorkOrder(row, selected.map((p) => p.id));
        return rideResult(await buildRideView(ctx, ride, created));
      }),
  );
};
