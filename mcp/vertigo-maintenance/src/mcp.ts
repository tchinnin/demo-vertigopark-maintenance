import { McpServer } from "@modelcontextprotocol/server";
import type { ToolContext, ToolRegistrar } from "./tools/context.js";
import { registerWidgets } from "./widgets.js";
import { registrars } from "./tools/index.js";

export const SERVER_INFO = { name: "vertigo-maintenance", version: "0.1.0" };

export const INSTRUCTIONS = `Serveur VertigoPark Maintenance : parcs d'attractions du groupe Vertigo (12 parcs), attractions, pièces installées et leur usure, ordres de travail (OT), dans Dataverse, avec les droits de l'utilisateur connecté.
- Pour trouver une attraction ou les plus usées d'un parc : search_rides. Plusieurs parcs ont des attractions du même nom : utiliser le code (EQ-…) ou préciser park.
- Pour montrer une attraction et l'usure de ses pièces : open_ride_3d (widget 3D ; en plein écran, arbre des pièces et création d'OT).
- Pour créer un OT de remplacement : create_work_order avec les ids des pièces (donnés par open_ride_3d). Récapituler attraction, pièces, créneau et priorité, et obtenir un oui explicite avant d'appeler l'outil.
- Usure : vert < 50 %, jaune 50–70 %, orange 70–85 %, rouge (critique) > 85 %. Les OT sont placés par défaut hors des heures d'ouverture du parc.
- Les dates et heures sont en heure locale des parcs (Europe/Paris).`;

/** Construit un serveur MCP pour une requête, lié aux données de l'utilisateur. */
export function createMcpServer(ctx: ToolContext, extra: { registrars?: ToolRegistrar[] } = {}): McpServer {
  const server = new McpServer(SERVER_INFO, { instructions: INSTRUCTIONS });
  registerWidgets(server);
  for (const register of extra.registrars ?? registrars) register(server, ctx);
  return server;
}
