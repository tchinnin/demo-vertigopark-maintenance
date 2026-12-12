/** Utilitaires communs aux outils : résultats, erreurs en français, budget de réponse. */
import type { CallToolResult } from "@modelcontextprotocol/server";
import { MAX_RESPONSE_BYTES } from "../contracts.js";
import { DataverseError } from "../dataverse/client.js";
import { AmbiguousError, NotFoundError } from "../repository.js";

export const READ_ANNOTATIONS = { readOnlyHint: true, openWorldHint: false } as const;
export const WRITE_ANNOTATIONS = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;

export function ok(text: string, structuredContent?: object): CallToolResult {
  return {
    content: [{ type: "text", text }],
    ...(structuredContent ? { structuredContent: structuredContent as Record<string, unknown> } : {}),
  };
}

export function fail(text: string): CallToolResult {
  return { content: [{ type: "text", text }], isError: true };
}

/** Message d'erreur français à partir d'une exception du repository ou de Dataverse. */
export function errorResult(e: unknown): CallToolResult {
  if (e instanceof AmbiguousError) {
    return fail(`${e.message}. Précisez le code ou le parc parmi : ${e.candidates.join(" ; ")}.`);
  }
  if (e instanceof NotFoundError) {
    return fail(`${e.message}. Utilisez search_rides pour retrouver l'attraction (nom, code EQ-…, parc).`);
  }
  if (e instanceof DataverseError) {
    if (e.status === 401 || e.status === 403) {
      return fail(`Accès Dataverse refusé (${e.status}) : l'utilisateur n'a pas les droits nécessaires ou sa session a expiré. Détail : ${e.message}`);
    }
    if (e.status === 429 || e.status === 503) {
      return fail(`Dataverse est momentanément surchargé (${e.status}). Réessayez dans quelques instants.`);
    }
    return fail(`Erreur Dataverse (${e.status}${e.code ? `, ${e.code}` : ""}) : ${e.message}`);
  }
  return fail(`Erreur inattendue : ${e instanceof Error ? e.message : String(e)}`);
}

/** Exécute le corps d'un outil et transforme toute exception en résultat isError. */
export async function safely(run: () => Promise<CallToolResult>): Promise<CallToolResult> {
  try {
    return await run();
  } catch (e) {
    return errorResult(e);
  }
}

export const responseBytes = (r: CallToolResult) => Buffer.byteLength(JSON.stringify(r), "utf8");

/** Réduit `limit` jusqu'à ce que la réponse tienne dans MAX_RESPONSE_BYTES. */
export function fitResponse(total: number, build: (limit: number) => CallToolResult, maxBytes = MAX_RESPONSE_BYTES): CallToolResult {
  let limit = total;
  let result = build(limit);
  while (responseBytes(result) > maxBytes && limit > 0) {
    limit = Math.floor(limit * 0.8);
    result = build(limit);
  }
  return result;
}

const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
export const fmt = (n: number) => nf.format(n).replace(/ | /g, " ");
export const euros = (n: number) => `${fmt(n)} €`;

/** « 2026-12-14T05:00:00Z » → « 14/12/2026 06:00 » (heure des parcs). */
export function frDateTime(iso: string | null): string {
  if (!iso) return "non planifié";
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
}
