import { resolve } from "node:path"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"

// Page de prévisualisation : sert 3d-models/output/ à la racine (/<nom>.glb).
export default defineConfig({
  root: __dirname,
  publicDir: resolve(__dirname, "../output"),
  plugins: [react()],
  server: { port: 5180 },
})
