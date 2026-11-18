/**
 * Writes the generated layout of one or more parks (prototype) to output/parks/<code>.layout.json.
 *
 *   npm run park:layout -- PARC-01 [PARC-02 …] | --all   [--variant=N]
 *
 * The JSON is what the generator would feed into Dataverse (zone outlines, asset positions and
 * rotations, plus the site elements: boundary, entrance, car park, paths, lake).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { generateLayout, type ParkInput } from "./layout.ts"

const here = dirname(fileURLToPath(import.meta.url))
const parks: ParkInput[] = JSON.parse(readFileSync(resolve(here, "park-input.json"), "utf-8"))
const args = process.argv.slice(2)
const variant = Number(args.find((a) => a.startsWith("--variant="))?.split("=")[1] ?? 0)
const codes = args.includes("--all") ? parks.map((p) => p.code) : args.filter((a) => !a.startsWith("--"))
const out = resolve(here, "../../output/parks")
mkdirSync(out, { recursive: true })

for (const code of codes.length ? codes : ["PARC-01"]) {
  const park = parks.find((p) => p.code === code.toUpperCase())
  if (!park) throw new Error(`Unknown park: ${code}`)
  const t0 = performance.now()
  const layout = generateLayout(park, variant)
  const ms = Math.round(performance.now() - t0)
  const file = resolve(out, `${park.code}.layout.json`)
  writeFileSync(file, JSON.stringify(layout))
  const outlineChars = Math.max(...layout.zones.map((z) => JSON.stringify(z.outline).length))
  console.log(`${park.code} ${park.name}: ${layout.zones.length} zones, ${layout.assets.length} assets, lake ${layout.lake ? "yes" : "no"}, forced ${layout.forced}, longest outline ${outlineChars} chars, ${ms} ms → output/parks/${park.code}.layout.json`)
}
