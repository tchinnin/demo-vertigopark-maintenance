import express, { type Express, type RequestHandler } from "express";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { requireBearerAuth } from "@modelcontextprotocol/express";
import type { Config } from "./config.js";
import { createEntraTokenVerifier } from "./auth/tokenVerifier.js";
import type { DataverseTokenProvider } from "./auth/dataverseToken.js";
import { createDataverseClient } from "./dataverse/client.js";
import { createRepository } from "./repository.js";
import { createMcpServer, SERVER_INFO } from "./mcp.js";
import { parkToday } from "./domain.js";

/** Origines autorisées : correspondance exacte ou joker "https://*.domaine". */
export function originAllowed(origin: string | undefined, patterns: string[]): boolean {
  if (!origin) return false;
  return patterns.some((p) => {
    if (!p.includes("*")) return p === origin;
    const re = new RegExp(`^${p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^./]+")}$`);
    return re.test(origin);
  });
}

function cors(patterns: string[]): RequestHandler {
  return (req, res, next) => {
    const origin = req.headers.origin;
    if (originAllowed(origin, patterns)) {
      res.setHeader("Access-Control-Allow-Origin", origin!);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
      res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id, WWW-Authenticate");
    }
    if (req.method === "OPTIONS") return void res.sendStatus(204);
    next();
  };
}

export function createApp(config: Config, getDataverseToken: DataverseTokenProvider): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(cors(config.corsOrigins));
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => void res.json({ status: "ok", version: SERVER_INFO.version }));

  const auth: RequestHandler =
    config.AUTH_MODE === "obo"
      ? requireBearerAuth({ verifier: createEntraTokenVerifier(config), requiredScopes: [config.REQUIRED_SCOPE] })
      : (_req, _res, next) => next();

  const handler = createMcpHandler(({ authInfo }) => {
    const dv = createDataverseClient({
      baseUrl: config.DATAVERSE_URL,
      getToken: () => getDataverseToken(authInfo?.token),
    });
    return createMcpServer({ dv, repo: createRepository(dv), today: () => parkToday() });
  });
  const node = toNodeHandler(handler, { onerror: (e) => console.error("[mcp]", e.message) });

  app.all("/mcp", auth, (req, res) => void node(req, res, req.body));
  return app;
}
