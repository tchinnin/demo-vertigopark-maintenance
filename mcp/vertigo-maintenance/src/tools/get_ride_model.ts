import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import type { RideModelChunk } from "../contracts.js";
import { WIDGETS } from "../widgets.js";
import type { ToolRegistrar } from "./context.js";
import { fail, ok, READ_ANNOTATIONS, safely } from "./shared.js";

/**
 * Le widget ne peut pas télécharger le .glb lui-même (pas de jeton Dataverse, CSP de l'hôte) :
 * il le demande au serveur par morceaux base64, via cet outil réservé à l'app (visibility ["app"]).
 * Le serveur garde les modèles en mémoire (clé : type + date de modification) ; chaque appel relit
 * l'enregistrement du type avec le jeton de l'utilisateur, donc un utilisateur sans droit de lecture n'obtient rien.
 */
export const DEFAULT_CHUNK_BYTES = 256 * 1024;
const MAX_CACHED_MODELS = 30;
const cache = new Map<string, { modifiedOn: string; bytes: Uint8Array }>();

export function clearModelCache() {
  cache.clear();
}

const input = z.object({
  assetTypeId: z.string().uuid().describe("Id du type d'équipement (model.assetTypeId de open_ride_3d)"),
  chunk: z.number().int().min(0).describe("Index du morceau, à partir de 0"),
});

export function registerGetRideModel(chunkBytes = DEFAULT_CHUNK_BYTES): ToolRegistrar {
  return (server, ctx) => {
    registerAppTool(
      server,
      "get_ride_model",
      {
        title: "Modèle 3D d'un type d'attraction (widget)",
        description: "Réservé au widget 3D : renvoie un morceau (base64) du fichier .glb du type d'équipement.",
        inputSchema: input,
        annotations: READ_ANNOTATIONS,
        _meta: { ui: { resourceUri: WIDGETS.ride3d, visibility: ["app"] } },
      },
      async ({ assetTypeId, chunk }) =>
        safely(async () => {
          const type = await ctx.repo.assetType(assetTypeId);
          if (!type.modelFileName) return fail(`Le type ${type.name} n'a pas de modèle 3D.`);
          let hit = cache.get(type.id);
          if (!hit || hit.modifiedOn !== type.modifiedOn) {
            hit = { modifiedOn: type.modifiedOn, bytes: await ctx.repo.downloadModel(type.id) };
            cache.delete(type.id);
            cache.set(type.id, hit);
            while (cache.size > MAX_CACHED_MODELS) cache.delete(cache.keys().next().value!);
          }
          const chunks = Math.max(1, Math.ceil(hit.bytes.byteLength / chunkBytes));
          if (chunk >= chunks) return fail(`Morceau ${chunk} hors limites (${chunks} morceaux).`);
          const part = hit.bytes.subarray(chunk * chunkBytes, (chunk + 1) * chunkBytes);
          const result: RideModelChunk = {
            kind: "model-chunk",
            assetTypeId: type.id,
            fileName: type.modelFileName,
            totalBytes: hit.bytes.byteLength,
            chunk,
            chunks,
            data: Buffer.from(part).toString("base64"),
          };
          return ok(`Modèle ${type.modelFileName} : morceau ${chunk + 1}/${chunks}.`, result);
        }),
    );
  };
}
