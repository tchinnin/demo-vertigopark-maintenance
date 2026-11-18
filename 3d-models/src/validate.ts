/**
 * Valide les modèles générés (output/) par rapport au contrat données ↔ 3D.
 *
 *   npm run validate -- TYP-01 [TYP-02 …] | --all
 *
 * Par type : gltf-validator sans erreur ; budgets (< 3 Mo, < 150 000 triangles ; LOD < 5 000 triangles sans pièce) ;
 * noms de nœuds uniques ; pièces sous PIECES, nommées ^P_[A-Z0-9_]+$ et préfixées P_<code famille>_ ;
 * extras complets (vtgPiece, famille, libelle, explode, focus) ; libellés uniques ; chaque famille du type
 * couverte et aucune famille étrangère ; manifeste identique aux extras ; CAM_GLOBAL présent avec extras.target.
 */
import { existsSync, readFileSync, statSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { NodeIO, type Document } from "@gltf-transform/core"
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions"
import { MeshoptDecoder } from "meshoptimizer"
// @ts-expect-error — gltf-validator n'a pas de types
import validator from "gltf-validator"
import { CATALOG, findType, type CatalogEntry } from "./catalog.ts"
import { FAMILIES, type Famille } from "./core/model.ts"

const here = dirname(fileURLToPath(import.meta.url))
const dir = resolve(here, "../output")
const PIECE_RE = /^P_[A-Z0-9_]+$/
const isVec3 = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number" && Number.isFinite(x))

async function load(file: string): Promise<Document> {
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.decoder": MeshoptDecoder })
  return io.read(file)
}

function triangles(doc: Document): number {
  let n = 0
  const nodes = doc.getRoot().listNodes()
  for (const mesh of doc.getRoot().listMeshes()) {
    const users = nodes.filter((nd) => nd.getMesh() === mesh).length
    for (const p of mesh.listPrimitives()) n += ((p.getIndices()?.getCount() ?? p.getAttribute("POSITION")!.getCount()) / 3) * users
  }
  return n
}

async function gltfErrors(file: string): Promise<string[]> {
  const report = await validator.validateBytes(new Uint8Array(readFileSync(file)), { maxIssues: 50 })
  return report.issues.messages.filter((m: { severity: number }) => m.severity === 0).map((m: { code: string; pointer?: string; message: string }) => `[gltf-validator] ${m.code} ${m.pointer ?? ""} ${m.message}`)
}

interface Manifest { code: string; pieces: { nomMesh: string; famille: string; libelle: string; explode: number[]; focus: number[] }[] }

async function validateType(e: CatalogEntry): Promise<string[]> {
  const errors: string[] = []
  const fail = (m: string) => errors.push(m)
  const glb = resolve(dir, `${e.slug}.glb`), lodFile = resolve(dir, `${e.slug}-lod.glb`), manFile = resolve(dir, `${e.slug}.pieces.json`)
  for (const f of [glb, lodFile, manFile]) if (!existsSync(f)) fail(`fichier absent : output/${f.split("/").pop()}`)
  if (errors.length) return errors

  errors.push(...(await gltfErrors(glb)))
  const size = statSync(glb).size
  if (size >= 3 * 1024 * 1024) fail(`taille ${Math.round(size / 1024)} Ko ≥ 3 Mo`)
  const doc = await load(glb)
  const nodes = doc.getRoot().listNodes()
  const tri = triangles(doc)
  if (tri >= 150_000) fail(`${tri} triangles ≥ 150 000`)

  const seen = new Map<string, number>()
  for (const n of nodes) seen.set(n.getName(), (seen.get(n.getName()) ?? 0) + 1)
  for (const [name, c] of seen) if (c > 1) fail(`nom de nœud dupliqué : ${name} (×${c})`)

  const piecesNode = nodes.find((n) => n.getName() === "PIECES")
  if (!piecesNode) fail("nœud PIECES absent")
  const pieceNodes = piecesNode?.listChildren() ?? []
  if (pieceNodes.length < 8) fail(`${pieceNodes.length} pièces seulement (≥ 8 attendues)`)
  const covered = new Set<string>()
  const libelles = new Map<string, string>()
  for (const n of pieceNodes) {
    const name = n.getName()
    const x = n.getExtras() as Record<string, unknown>
    if (!PIECE_RE.test(name)) fail(`nom de pièce non conforme : ${name}`)
    if (x.vtgPiece !== true) fail(`${name} : extras.vtgPiece ≠ true`)
    const fam = x.famille as Famille
    if (typeof fam !== "string" || !(fam in FAMILIES)) fail(`${name} : extras.famille invalide (${String(fam)})`)
    else {
      covered.add(fam)
      if (!e.familles.includes(fam)) fail(`${name} : famille « ${fam} » absente des familles du type`)
      if (!name.startsWith(`P_${FAMILIES[fam].code}_`)) fail(`${name} : doit commencer par P_${FAMILIES[fam].code}_ (famille ${fam})`)
    }
    if (typeof x.libelle !== "string" || !x.libelle) fail(`${name} : extras.libelle manquant`)
    else if (libelles.has(x.libelle)) fail(`${name} : libellé « ${x.libelle} » déjà utilisé par ${libelles.get(x.libelle)}`)
    else libelles.set(x.libelle, name)
    if (!isVec3(x.explode)) fail(`${name} : extras.explode invalide`)
    if (!isVec3(x.focus)) fail(`${name} : extras.focus invalide`)
    if (n.listChildren().length === 0) fail(`${name} : aucun mesh enfant`)
  }
  for (const f of e.familles) if (!covered.has(f)) fail(`famille « ${f} » (${FAMILIES[f].libelle}) sans aucune pièce`)
  for (const n of nodes) if (n.getName().startsWith("P_") && !pieceNodes.includes(n)) fail(`${n.getName()} hors du nœud PIECES`)

  const manifest = JSON.parse(readFileSync(manFile, "utf8")) as Manifest
  if (manifest.code !== e.code) fail(`manifeste : code ${manifest.code} ≠ ${e.code}`)
  const glbNames = new Set(pieceNodes.map((n) => n.getName()))
  const manNames = new Set(manifest.pieces.map((p) => p.nomMesh))
  for (const p of manifest.pieces) {
    const node = pieceNodes.find((n) => n.getName() === p.nomMesh)
    if (!node) fail(`manifeste : ${p.nomMesh} absent du glb`)
    else {
      const x = node.getExtras() as Record<string, unknown>
      if (x.famille !== p.famille || x.libelle !== p.libelle) fail(`manifeste : ${p.nomMesh} diffère des extras du glb`)
    }
  }
  for (const name of glbNames) if (!manNames.has(name)) fail(`glb : ${name} absent du manifeste`)

  const cams = nodes.filter((n) => n.getName().startsWith("CAM_"))
  if (!cams.some((c) => c.getName() === "CAM_GLOBAL")) fail("préréglage caméra CAM_GLOBAL absent")
  for (const c of cams) if (!isVec3((c.getExtras() as Record<string, unknown>).target)) fail(`${c.getName()} : extras.target invalide`)

  errors.push(...(await gltfErrors(lodFile)).map((m) => `LOD ${m}`))
  const lod = await load(lodFile)
  const lodTri = triangles(lod)
  if (lodTri >= 5000) fail(`LOD : ${lodTri} triangles ≥ 5 000`)
  if (lod.getRoot().listNodes().some((n) => n.getName().startsWith("P_"))) fail("LOD : ne doit contenir aucune pièce P_*")

  console.log(
    `${errors.length ? "✗" : "✓"} ${e.code} ${e.nom.padEnd(24)} ${String(pieceNodes.length).padStart(3)} pièces, ${covered.size}/${e.familles.length} familles, ${tri} tri, ${Math.round(size / 1024)} Ko | LOD ${lodTri} tri, ${cams.length} caméras`,
  )
  return errors
}

async function main() {
  const args = process.argv.slice(2)
  const entries = args.includes("--all") || !args.length ? CATALOG.filter((e) => existsSync(resolve(dir, `${e.slug}.glb`))) : args.map(findType)
  let total = 0
  for (const e of entries) {
    const errs = await validateType(e)
    for (const m of errs) console.error(`    - ${m}`)
    total += errs.length
  }
  if (total) {
    console.error(`\n✗ ${total} problème(s)`)
    process.exit(1)
  }
  console.log(`\n✓ ${entries.length} modèle(s) valide(s)`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
