// Serveur de prévisualisation du widget hors hôte : http://localhost:5173/dev.html (?mode=fullscreen, ?theme=light).
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const here = fileURLToPath(new URL(".", import.meta.url));
export default {
  plugins: [react()],
  resolve: { alias: { "@shared": resolve(here, "shared") }, dedupe: ["react", "react-dom", "three"] },
  // Le modèle .glb de démonstration est lu depuis 3d-models/output (racine du dépôt).
  server: { fs: { allow: [resolve(here, "../../..")] } },
};
