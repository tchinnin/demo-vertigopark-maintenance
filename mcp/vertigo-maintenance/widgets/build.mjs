// Compile chaque widget en un fichier HTML autonome dans dist/widgets/<nom>.html (JS, CSS et polices inlinés).
// Repris de mcp/NovaezhOps/widgets/build.mjs (Novaezh/operations).
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
import { rename, mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const here = fileURLToPath(new URL(".", import.meta.url));
const outDir = resolve(here, "../dist/widgets");
const only = process.argv.slice(2);
const widgets = only.length ? only : ["ride-3d"];

await mkdir(outDir, { recursive: true });
for (const name of widgets) {
  const tmp = resolve(outDir, `.${name}`);
  await build({
    root: resolve(here, name),
    logLevel: "warn",
    plugins: [react(), viteSingleFile()],
    resolve: { alias: { "@shared": resolve(here, "shared") }, dedupe: ["react", "react-dom", "three"] },
    build: { outDir: tmp, emptyOutDir: true, assetsInlineLimit: 100_000_000, cssCodeSplit: false, chunkSizeWarningLimit: 4000 },
  });
  await rename(resolve(tmp, "index.html"), resolve(outDir, `${name}.html`));
  await rm(tmp, { recursive: true, force: true });
  console.log(`widget ${name} -> dist/widgets/${name}.html`);
}
