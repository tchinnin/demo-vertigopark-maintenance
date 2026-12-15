import { createRoot } from "react-dom/client";
// Design system Vertigo Park : variables (thèmes clair et sombre), polices (inlinées dans le HTML), composants.
import "@tchinnin-demo-vertigo/tokens/tokens.css";
import "@tchinnin-demo-vertigo/ui/styles.css";
import "@shared/maintenance-tokens.css";
import "./styles.css";
import { useHostBridge } from "@shared/bridge";
import type { RideView } from "../../src/contracts";
import { RideApp } from "./App";

function Root() {
  const bridge = useHostBridge<RideView>("ride-3d");
  return <RideApp bridge={bridge} />;
}

createRoot(document.getElementById("root")!).render(<Root />);
