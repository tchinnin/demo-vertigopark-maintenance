import type { McpServer } from "@modelcontextprotocol/server";
import type { DataverseClient } from "../dataverse/client.js";
import type { Repository } from "../repository.js";

/** Dépendances d'un outil pour une requête MCP (donc pour un utilisateur). */
export interface ToolContext {
  dv: DataverseClient;
  repo: Repository;
  /** Date du jour (YYYY-MM-DD, heure des parcs), injectable pour les tests. */
  today: () => string;
}

/** Chaque fichier de src/tools exporte une fonction de ce type. */
export type ToolRegistrar = (server: McpServer, ctx: ToolContext) => void;
