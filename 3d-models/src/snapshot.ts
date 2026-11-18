/**
 * Captures PNG des modèles générés, rendues par la page de prévisualisation dans Edge sans fenêtre
 * (playwright-core, canal « msedge » — aucun navigateur téléchargé).
 *
 *   npm run snapshot -- TYP-05 [TYP-06 …] | --all
 *
 * Par modèle, dans snapshots/<slug>/ : une vue par préréglage caméra (usure déterministe colorée),
 * plus CAM_GLOBAL éclatée. Les agents et la revue utilisent ces images pour contrôler le rendu.
 */
import { existsSync, mkdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { NodeIO } from "@gltf-transform/core"
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions"
import { MeshoptDecoder } from "meshoptimizer"
import { chromium } from "playwright-core"
import { createServer } from "vite"
import { CATALOG, findType } from "./catalog.ts"

const here = dirname(fileURLToPath(import.meta.url))
const OUTPUT = resolve(here, "../output")
const SNAP = resolve(here, "../snapshots")

async function cameraNames(file: string): Promise<string[]> {
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.decoder": MeshoptDecoder })
  const doc = await io.read(file)
  return doc.getRoot().listNodes().map((n) => n.getName()).filter((n) => n.startsWith("CAM_"))
}

async function main() {
  const args = process.argv.slice(2)
  const entries = args.includes("--all") || !args.length ? CATALOG.filter((e) => existsSync(resolve(OUTPUT, `${e.slug}.glb`))) : args.map(findType)
  const server = await createServer({ configFile: resolve(here, "../preview/vite.config.ts"), server: { port: 0, strictPort: false }, logLevel: "error" })
  await server.listen()
  const base = server.resolvedUrls?.local[0]
  if (!base) throw new Error("serveur de prévisualisation indisponible")
  const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=metal", "--ignore-gpu-blocklist"] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  try {
    for (const e of entries) {
      const glb = resolve(OUTPUT, `${e.slug}.glb`)
      if (!existsSync(glb)) {
        console.error(`${e.code} : output/${e.slug}.glb absent — lancer d'abord npm run build -- ${e.code}`)
        continue
      }
      const dir = resolve(SNAP, e.slug)
      mkdirSync(dir, { recursive: true })
      const cams = await cameraNames(glb)
      const shots = [...cams.map((c) => ({ file: c.toLowerCase(), cam: c, explode: 0 })), { file: "cam_global_eclate", cam: "CAM_GLOBAL", explode: 1 }]
      for (const s of shots) {
        errors.length = 0
        await page.goto(`${base}?model=${e.slug}&cam=${s.cam}&explode=${s.explode}&wear=1&ui=0&snapshot=1`)
        await page.waitForFunction(() => window.__modelReady === true, null, { timeout: 60_000 })
        const out = resolve(dir, `${s.file}.png`)
        await page.screenshot({ path: out })
        console.log(`${e.code} → snapshots/${e.slug}/${s.file}.png${errors.length ? `  ⚠ ${errors.join(" | ")}` : ""}`)
      }
    }
  } finally {
    await browser.close()
    await server.close()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
