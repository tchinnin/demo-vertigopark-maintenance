/**
 * Génère les modèles 3D des types d'équipement.
 *
 *   npm run build -- TYP-01 [TYP-02 …]   (ou un slug : grand-huit-looping)
 *   npm run build -- --all              (tous les types qui ont une définition src/types/<slug>.ts)
 *
 * Sorties (output/) : <slug>.glb (modèle complet, pièces P_*), <slug>-lod.glb (vue parc), <slug>.pieces.json (manifeste).
 */
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { NodeIO } from "@gltf-transform/core"
import { KHRMeshQuantization } from "@gltf-transform/extensions"
import { dedup, prune, quantize, weld } from "@gltf-transform/functions"
import { CATALOG, findType, type CatalogEntry } from "./catalog.ts"
import { bboxCenter, GltfBuilder, vec } from "./core/gltf.ts"
import type { ModelDefinition } from "./core/model.ts"

const here = dirname(fileURLToPath(import.meta.url))
export const OUTPUT_DIR = resolve(here, "../output")
const typePath = (slug: string) => resolve(here, "types", `${slug}.ts`)

async function write(builder: GltfBuilder, file: string): Promise<number> {
  const io = new NodeIO().registerExtensions([KHRMeshQuantization])
  // Pas de join/flatten : ils fusionneraient les nœuds et casseraient le contrat de nommage.
  await builder.doc.transform(dedup(), weld(), prune({ keepLeaves: true, keepExtras: true, keepAttributes: true }), quantize())
  // Pas d'EXT_meshopt_compression : son décodeur est en WebAssembly, interdit par la CSP du runtime
  // Power Apps (script-src sans 'wasm-unsafe-eval'). La quantification (KHR_mesh_quantization) est lue nativement.
  await io.write(file, builder.doc)
  return statSync(file).size
}

const rootName = (slug: string) => slug.toUpperCase().replace(/[^A-Z0-9]+/g, "_")

async function buildType(entry: CatalogEntry): Promise<void> {
  const { model } = (await import(typePath(entry.slug))) as { model: ModelDefinition }
  if (model.code !== entry.code) throw new Error(`${entry.slug}.ts déclare ${model.code}, attendu ${entry.code}`)
  const t0 = performance.now()
  const out = model.build()

  const b = new GltfBuilder(rootName(entry.slug))
  const root = b.group(rootName(entry.slug))
  const structure = b.group("STRUCTURE", root)
  const pieces = b.group("PIECES", root)
  const cameras = b.group("CAMERAS", root)

  let tris = 0
  for (const g of out.structure) tris += b.add(g, structure).triangles
  const manifest = []
  for (const p of out.pieces) {
    const focus = p.focus ?? vec(bboxCenter(p.items))
    tris += b.add({ name: p.name, items: p.items, extras: { vtgPiece: true, famille: p.famille, libelle: p.libelle, explode: p.explode, focus } }, pieces).triangles
    manifest.push({ nomMesh: p.name, famille: p.famille, libelle: p.libelle, explode: p.explode, focus })
  }
  for (const c of out.cameras) b.camera(c, cameras)
  const size = await write(b, resolve(OUTPUT_DIR, `${entry.slug}.glb`))
  writeFileSync(
    resolve(OUTPUT_DIR, `${entry.slug}.pieces.json`),
    JSON.stringify({ code: entry.code, typeEquipement: entry.nom, modele: `${entry.slug}.glb`, pieces: manifest }, null, 2) + "\n",
  )

  const lb = new GltfBuilder(`${rootName(entry.slug)}_LOD`)
  const lodRoot = lb.group(`${rootName(entry.slug)}_LOD`)
  const lodTris = lb.add({ name: "S_LOD", items: out.lod }, lodRoot).triangles
  const lodSize = await write(lb, resolve(OUTPUT_DIR, `${entry.slug}-lod.glb`))

  const ms = Math.round(performance.now() - t0)
  console.log(
    `${entry.code} ${entry.nom.padEnd(24)} ${String(out.pieces.length).padStart(3)} pièces  ${String(Math.round(tris)).padStart(7)} tri  ${String(Math.round(size / 1024)).padStart(5)} Ko` +
      `  | LOD ${String(Math.round(lodTris)).padStart(5)} tri ${String(Math.round(lodSize / 1024)).padStart(3)} Ko  (${ms} ms)`,
  )
}

async function main() {
  const args = process.argv.slice(2)
  if (!args.length) {
    console.error("Usage : npm run build -- <TYP-xx|slug> … | --all")
    process.exit(2)
  }
  mkdirSync(OUTPUT_DIR, { recursive: true })
  const entries = args.includes("--all") ? CATALOG.filter((e) => existsSync(typePath(e.slug))) : args.map(findType)
  let failed = 0
  for (const e of entries) {
    if (!existsSync(typePath(e.slug))) {
      console.error(`${e.code} : pas de définition src/types/${e.slug}.ts`)
      failed++
      continue
    }
    try {
      await buildType(e)
    } catch (err) {
      failed++
      console.error(`${e.code} ${e.nom} : ÉCHEC`, err)
    }
  }
  if (failed) process.exit(1)
}

main()
