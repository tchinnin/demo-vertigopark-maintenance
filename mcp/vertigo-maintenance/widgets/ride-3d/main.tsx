import { createRoot } from "react-dom/client";
import "@shared/vertigo-tokens.css";
import "@shared/fonts.css";
import "./styles.css";
import { useHostBridge } from "@shared/bridge";
import type { RideView } from "../../src/contracts";
import { RideApp } from "./App";

function Root() {
  const bridge = useHostBridge<RideView>("ride-3d");
  return <RideApp bridge={bridge} />;
}

createRoot(document.getElementById("root")!).render(<Root />);
