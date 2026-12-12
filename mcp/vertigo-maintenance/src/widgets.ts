/** Ressource UI du widget MCP App (HTML autonome produit par widgets/build.mjs). */
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { registerAppResource, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import type { McpServer } from "@modelcontextprotocol/server";

export const WIDGETS = {
  ride3d: "ui://vertigo/ride-3d.html",
} as const;
export type WidgetName = keyof typeof WIDGETS;

const FILES: Record<WidgetName, string> = { ride3d: "ride-3d.html" };

// dist/widgets à côté du module compilé (dist/server.mjs), ou ../dist/widgets quand le serveur tourne depuis src/ (tsx).
const distDir =
  [new URL("./widgets/", import.meta.url), new URL("../dist/widgets/", import.meta.url)]
    .map((u) => fileURLToPath(u))
    .find((d) => existsSync(d)) ?? fileURLToPath(new URL("./widgets/", import.meta.url));
const cache = new Map<string, string>();

async function load(file: string): Promise<string> {
  if (!cache.has(file)) {
    try {
      cache.set(file, await readFile(`${distDir}${file}`, "utf8"));
    } catch {
      return `<!doctype html><meta charset="utf-8"><p>Widget ${file} non compilé : lancez npm run build:widgets.</p>`;
    }
  }
  return cache.get(file)!;
}

export function registerWidgets(server: McpServer) {
  for (const [name, uri] of Object.entries(WIDGETS) as [WidgetName, string][]) {
    registerAppResource(
      server,
      `vertigo-${name}`,
      uri,
      { mimeType: RESOURCE_MIME_TYPE, description: `Widget VertigoPark Maintenance : ${name}` },
      async () => ({
        contents: [
          {
            uri,
            mimeType: RESOURCE_MIME_TYPE,
            text: await load(FILES[name]),
            // Aucun accès réseau : le modèle 3D arrive par l'outil get_ride_model.
            _meta: { ui: { prefersBorder: false, csp: { connectDomains: [] } } },
          },
        ],
      }),
    );
  }
}
