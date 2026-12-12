import { z } from "zod";
import type { ToolRegistrar } from "./context.js";
import { fitResponse, ok, READ_ANNOTATIONS, safely } from "./shared.js";

const input = z.object({
  query: z.string().trim().min(1).optional().describe("Nom ou code d'attraction (recherche partielle), par exemple « Hyperloop » ou « EQ-06-004 »"),
  park: z.string().trim().min(1).optional().describe("Parc : nom (« Vertigo Bayern »), code ou id"),
  minWear: z.number().min(0).max(100).optional().describe("Usure maximale des pièces au moins égale à ce pourcentage (ex. 85 = pièces critiques)"),
  limit: z.number().int().min(1).max(100).optional().describe("Nombre maximal d'attractions renvoyées (20 par défaut)"),
}).strict();

export const registerSearchRides: ToolRegistrar = (server, ctx) => {
  server.registerTool(
    "search_rides",
    {
      title: "Rechercher des attractions",
      description:
        "Liste les attractions (manèges) du groupe VertigoPark, triées de la plus usée à la moins usée : code, parc, zone, type, statut, " +
        "usure maximale des pièces et nombre de pièces critiques (> 85 %). Filtres facultatifs : query (nom ou code), park, minWear. " +
        "À utiliser pour « quels manèges sont les plus usés à Vertigo Bayern ? » ou pour retrouver le code exact d'une attraction avant open_ride_3d. Lecture seule, sans widget.",
      inputSchema: input,
      annotations: READ_ANNOTATIONS,
    },
    async (args: z.infer<typeof input>) =>
      safely(async () => {
        const park = args.park ? await ctx.repo.resolvePark(args.park) : undefined;
        const { rides, total } = await ctx.repo.searchRides({ query: args.query, parkId: park?.id, minWear: args.minWear, limit: args.limit ?? 20 });
        if (!rides.length) return ok("Aucune attraction ne correspond à ces critères.", { kind: "rides", rides: [], total: 0 });
        return fitResponse(rides.length, (limit) => {
          const shown = rides.slice(0, limit);
          const lines = shown.map(
            (r) =>
              `- ${r.name} (${r.code}) · ${r.parkName}${r.zoneName ? ` / ${r.zoneName}` : ""} · ${r.typeName} · ${r.status} · ` +
              `usure max ${r.maxWear ?? "?"} %, ${r.criticalParts ?? 0} pièce(s) critique(s)`,
          );
          const more = total > shown.length ? `\n(${shown.length} attractions sur ${total} ; affinez avec query, park ou minWear.)` : "";
          return ok(`${total} attraction(s) :\n${lines.join("\n")}${more}`, { kind: "rides", rides: shown, total });
        });
      }),
  );
};
