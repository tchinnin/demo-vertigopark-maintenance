/**
 * Prévisualisation hors hôte (npm run dev:widget, puis /dev.html?mode=fullscreen&theme=light) :
 * faux pont MCP, données réelles de DEV figées (Hyperloop X, EQ-06-004, stock fictif) et modèle .glb
 * lu depuis 3d-models/output. create_work_order est simulé.
 */
import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "@tchinnin-demo-vertigo/tokens/tokens.css";
import "@tchinnin-demo-vertigo/ui/styles.css";
import "@shared/maintenance-tokens.css";
import "./styles.css";
import { applyTheme, type Bridge, type DisplayMode, type ToolCall } from "@shared/bridge";
import type { PartView, RideModelChunk, RideView } from "../../src/contracts";
import { addDays } from "../../src/domain";
import glbUrl from "../../../../3d-models/output/grand-huit-familial.glb?url";
import fixtureParts from "./fixture-parts.json";
import { RideApp } from "./App";

const params = new URLSearchParams(location.search);
applyTheme(params.get("theme") ?? "dark");
const today = "2026-12-11";

const VIEW: RideView = {
  kind: "ride",
  today,
  ride: {
    id: "bc4325d3-b7d6-f111-a05d-70a8a55b9936", code: "EQ-06-004", name: "Hyperloop X", parkId: "p6", parkName: "Vertigo Bayern",
    zoneName: "Cité du Futur", typeId: "t2", typeCode: "TYP-02", typeName: "Grand huit familial", status: "Ouvert", maxWear: 89, criticalParts: 2,
  },
  model: { assetTypeId: "00000000-0000-0000-0000-000000000002", fileName: "grand-huit-familial.glb" },
  parts: fixtureParts as PartView[],
  workOrders: [
    { id: "wo1", number: "OT-047912", title: "Visite mensuelle constructeur", type: "Préventif", status: "Créé", priority: "Normale", plannedStart: "2026-12-30T05:00:00Z", plannedEnd: "2026-12-30T09:00:00Z", partIds: [] },
  ],
  calendar: Array.from({ length: 14 }, (_, i) => ({ date: addDays(today, i + 1), isOpen: true, openingMinute: 660, closingMinute: 1140 })),
};

function Dev() {
  const [data, setData] = useState<RideView | null>(VIEW);
  const [mode, setMode] = useState<DisplayMode>((params.get("mode") as DisplayMode) ?? "inline");
  const bridge = useMemo<Bridge<RideView>>(
    () => ({
      connected: true,
      data,
      setData,
      displayMode: mode,
      canFullscreen: true,
      requestDisplayMode: async (m) => setMode(m),
      tellModel: async (t) => console.info("[updateModelContext]", t),
      callTool: async <R,>(name: string, args: Record<string, unknown>): Promise<ToolCall<R>> => {
        if (name === "get_ride_model") {
          const bytes = new Uint8Array(await (await fetch(glbUrl)).arrayBuffer());
          let bin = "";
          for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
          const chunk: RideModelChunk = { kind: "model-chunk", assetTypeId: String(args.assetTypeId), fileName: "grand-huit-familial.glb", totalBytes: bytes.length, chunk: 0, chunks: 1, data: btoa(bin) };
          return { ok: true, data: chunk as R, text: "" };
        }
        if (name === "create_work_order") {
          await new Promise((r) => setTimeout(r, 600));
          const ids = args.partIds as string[];
          const wo = { id: "wo-new", number: "OT-055001", title: String(args.title), type: "Préventif", status: "Créé", priority: "Haute", plannedStart: "2026-12-12T05:30:00Z", plannedEnd: "2026-12-12T10:00:00Z", partIds: ids };
          const next: RideView = {
            ...VIEW,
            created: wo,
            workOrders: [...VIEW.workOrders, wo],
            parts: VIEW.parts.map((p) => (ids.includes(p.id) ? { ...p, openWorkOrder: { id: wo.id, number: wo.number } } : p)),
          };
          return { ok: true, data: next as R, text: "" };
        }
        return { ok: false, error: `Outil ${name} non simulé` };
      },
    }),
    [data, mode],
  );
  return <RideApp bridge={bridge} />;
}

createRoot(document.getElementById("root")!).render(<Dev />);
