import type { PartFamilyWear } from "@/services/kpi.service"
import { FAMILIES, pieceWear } from "@/services/parts.fixtures"
import type { RideModelIndex } from "./ride-model"

/** One modelled part of the attraction (glTF node `P_*`) with its wear and reference data. */
export type Piece = {
  /** glTF node name = InstalledPart.MeshName. */
  name: string
  libelle: string
  family: string
  familyLabel: string
  group: string
  wear: number
  ref: string
  life: number
  last: string
  stock: string
}

/** Model parts × wear per family (fixtures): the first part of each family carries the family wear. */
export function toPieces(assetCode: string, index: RideModelIndex, families: ReadonlyArray<PartFamilyWear>): Piece[] {
  const byFamily = new Map(families.map((f) => [f.family, f]))
  const seen = new Set<string>()
  return index.parts.map((p) => {
    const f = byFamily.get(p.famille)
    const def = FAMILIES[p.famille]
    const first = !seen.has(p.famille)
    seen.add(p.famille)
    const familyWear = f?.wear ?? 20
    return {
      name: p.name,
      libelle: p.libelle,
      family: p.famille,
      familyLabel: def?.label ?? p.famille,
      group: def?.group ?? "Autres",
      wear: pieceWear(assetCode, p.name, familyWear, first),
      ref: f?.ref ?? "—",
      life: f?.life ?? 0,
      last: f?.last ?? "—",
      stock: f?.stock ?? "—",
    }
  })
}

export type TreeNode = { key: string; level: number; label: string; piece?: Piece; children: TreeNode[] }

/** Technical composition: attraction › family group › part family › parts. */
export function toTree(assetName: string, pieces: ReadonlyArray<Piece>): TreeNode {
  const root: TreeNode = { key: "root", level: 0, label: assetName, children: [] }
  for (const p of pieces) {
    let g = root.children.find((n) => n.label === p.group)
    if (!g) root.children.push((g = { key: `g:${p.group}`, level: 1, label: p.group, children: [] }))
    let f = g.children.find((n) => n.key === `f:${p.family}`)
    if (!f) g.children.push((f = { key: `f:${p.family}`, level: 2, label: p.familyLabel, children: [] }))
    f.children.push({ key: p.name, level: 3, label: p.libelle, piece: p, children: [] })
  }
  return root
}
