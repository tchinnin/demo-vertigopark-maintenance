/**
 * PNG captures of the park map prototype, rendered by preview/park.html in headless Edge.
 *
 *   npm run park:snapshot -- PARC-01 [PARC-02 …] | --all
 *
 * Per park, in snapshots/parks/: <code>.png (wear layer, review panel hidden) and
 * <code>-statut-q1.png (status layer, view turned a quarter).
 */
import { mkdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright-core"
import { createServer } from "vite"

const here = dirname(fileURLToPath(import.meta.url))
const OUT = resolve(here, "../../snapshots/parks")
const ALL = Array.from({ length: 12 }, (_, i) => `PARC-${String(i + 1).padStart(2, "0")}`)

async function main() {
  const args = process.argv.slice(2)
  const codes = args.includes("--all") ? ALL : args.filter((a) => !a.startsWith("--")).map((a) => a.toUpperCase())
  mkdirSync(OUT, { recursive: true })
  const server = await createServer({ configFile: resolve(here, "../../preview/vite.config.ts"), server: { port: 0, strictPort: false }, logLevel: "error" })
  await server.listen()
  const base = server.resolvedUrls?.local[0]
  if (!base) throw new Error("preview server unavailable")
  const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=metal", "--ignore-gpu-blocklist"] })
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()) })
  try {
    for (const code of codes.length ? codes : ["PARC-01"]) {
      for (const shot of [{ file: code, q: "layer=usure" }, { file: `${code}-statut-q1`, q: "layer=statut&view=1" }]) {
        errors.length = 0
        await page.goto(`${base}park.html?park=${code}&${shot.q}&ui=0&snapshot=1`)
        await page.waitForFunction(() => window.__parkReady === true, null, { timeout: 60_000 })
        await page.screenshot({ path: resolve(OUT, `${shot.file}.png`) })
        console.log(`${code} → snapshots/parks/${shot.file}.png${errors.length ? `  ⚠ ${errors.join(" | ")}` : ""}`)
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
