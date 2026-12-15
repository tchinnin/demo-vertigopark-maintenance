/**
 * Pont entre le widget et l'hôte MCP App : données de l'outil (structuredContent), appel d'outils
 * serveur, plein écran, thème. Le composant App ne dépend que de l'interface Bridge, ce qui permet
 * de le prévisualiser hors hôte (dev.html) avec un faux pont.
 */
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@modelcontextprotocol/ext-apps/react";
import type { WidgetData } from "../../src/contracts";

export type DisplayMode = "inline" | "fullscreen" | "pip";
export type ToolCall<R> = { ok: true; data: R; text: string } | { ok: false; error: string };

export interface Bridge<T> {
  connected: boolean;
  data: T | null;
  setData: (d: T) => void;
  displayMode: DisplayMode;
  canFullscreen: boolean;
  requestDisplayMode: (mode: DisplayMode) => Promise<void>;
  callTool: <R = unknown>(name: string, args: Record<string, unknown>) => Promise<ToolCall<R>>;
  /** Prévient le modèle de ce que l'utilisateur a fait dans le widget, sans déclencher de réponse. */
  tellModel: (text: string) => Promise<void>;
}

export const applyTheme = (theme: string | undefined) => {
  if (theme) document.documentElement.dataset.theme = theme === "light" ? "light" : "dark";
};

export function useHostBridge<T extends WidgetData>(name: string): Bridge<T> {
  const [data, setData] = useState<T | null>(null);
  const [displayMode, setDisplayMode] = useState<DisplayMode>("inline");
  const [modes, setModes] = useState<DisplayMode[] | undefined>(undefined);

  const { app, isConnected } = useApp({
    appInfo: { name: `vertigo-${name}`, version: "0.1.0" },
    capabilities: {},
    onAppCreated: (a) => {
      a.ontoolresult = (params) => {
        const sc = params.structuredContent as T | undefined;
        if (sc) setData(sc);
      };
      a.onhostcontextchanged = (ctx) => {
        applyTheme(ctx.theme);
        if (ctx.displayMode) setDisplayMode(ctx.displayMode as DisplayMode);
        if (ctx.availableDisplayModes) setModes(ctx.availableDisplayModes as DisplayMode[]);
      };
    },
  });

  useEffect(() => {
    const ctx = app?.getHostContext();
    applyTheme(ctx?.theme);
    if (ctx?.displayMode) setDisplayMode(ctx.displayMode as DisplayMode);
    if (ctx?.availableDisplayModes) setModes(ctx.availableDisplayModes as DisplayMode[]);
  }, [app, isConnected]);

  const callTool = useCallback(
    async <R,>(toolName: string, args: Record<string, unknown>): Promise<ToolCall<R>> => {
      if (!app) return { ok: false, error: "Widget non connecté à l'hôte." };
      try {
        const res = await app.callServerTool({ name: toolName, arguments: args });
        const text = res.content?.find((c) => c.type === "text")?.text ?? "";
        if (res.isError) return { ok: false, error: text || "Erreur" };
        return { ok: true, data: res.structuredContent as R, text };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    },
    [app],
  );

  const requestDisplayMode = useCallback(
    async (mode: DisplayMode) => {
      const res = await app?.requestDisplayMode({ mode });
      if (res?.mode) setDisplayMode(res.mode as DisplayMode);
    },
    [app],
  );

  const tellModel = useCallback(
    async (text: string) => {
      await app?.updateModelContext({ content: [{ type: "text", text }] });
    },
    [app],
  );

  return {
    connected: isConnected,
    data,
    setData,
    displayMode,
    canFullscreen: modes ? modes.includes("fullscreen") : true,
    requestDisplayMode,
    callTool,
    tellModel,
  };
}
