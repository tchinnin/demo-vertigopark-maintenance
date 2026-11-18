/**
 * Lecture d'un modèle d'attraction généré (scripts/models) : pièces P_* (extras glTF → userData),
 * nœuds éclatables, préréglages caméra CAM_*. Partagé entre la page de prévisualisation et, plus tard, l'écran E3.
 */
import * as THREE from "three"
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib"

/** Famille de pièces (clé du générateur de données : wheels, harness, lift_chain…). */
export type Famille = string

export interface RidePart {
  name: string
  libelle: string
  famille: Famille
  object: THREE.Object3D
  /** Matériaux clonés de la pièce (recolorables indépendamment). */
  materials: THREE.MeshStandardMaterial[]
  baseColors: THREE.Color[]
  explode: THREE.Vector3
  focus: THREE.Vector3
  /** Diagonale de la boîte englobante (m), pour le cadrage caméra. */
  size: number
}

export interface Explodable {
  object: THREE.Object3D
  base: THREE.Vector3
  explode: THREE.Vector3
}

export interface CameraPreset {
  name: string
  position: THREE.Vector3
  target: THREE.Vector3
}

export interface RideModelIndex {
  parts: RidePart[]
  explodables: Explodable[]
  cameras: CameraPreset[]
}

const v3 = (a: unknown) => (Array.isArray(a) && a.length === 3 ? new THREE.Vector3(a[0], a[1], a[2]) : new THREE.Vector3())

const cache = new WeakMap<THREE.Object3D, RideModelIndex>()

/**
 * Indexe la scène et clone les matériaux de chaque pièce — une seule fois par scène
 * (idempotent : StrictMode rejoue useMemo, et la scène est partagée via le cache TanStack Query).
 */
export function indexRideModel(scene: THREE.Object3D): RideModelIndex {
  const hit = cache.get(scene)
  if (hit) return hit
  const index = buildIndex(scene)
  cache.set(scene, index)
  return index
}

function buildIndex(scene: THREE.Object3D): RideModelIndex {
  const parts: RidePart[] = []
  const explodables: Explodable[] = []
  const cameras: CameraPreset[] = []
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    const ud = o.userData as Record<string, unknown>
    if (ud.explode) explodables.push({ object: o, base: o.position.clone(), explode: v3(ud.explode) })
    if (o.name.startsWith("CAM_")) cameras.push({ name: o.name, position: o.getWorldPosition(new THREE.Vector3()), target: v3(ud.target) })
    if (ud.vtgPiece !== true) return
    const materials: THREE.MeshStandardMaterial[] = []
    o.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return
      const list = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]
      const clones = list.map((mat) => mat.clone())
      m.material = Array.isArray(m.material) ? clones : clones[0]!
      m.castShadow = true
      materials.push(...clones)
    })
    const box = new THREE.Box3().setFromObject(o)
    parts.push({
      name: o.name,
      libelle: String(ud.libelle ?? o.name),
      famille: String(ud.famille ?? ud.categorie ?? ""),
      object: o,
      materials,
      baseColors: materials.map((m) => m.color.clone()),
      explode: v3(ud.explode),
      focus: v3(ud.focus),
      size: box.getSize(new THREE.Vector3()).length(),
    })
  })
  parts.sort((a, b) => a.name.localeCompare(b.name))
  return { parts, explodables, cameras }
}

/** Remonte jusqu'au nœud de pièce (userData.vtgPiece) d'un objet touché par le rayon. */
export function findPartObject(o: THREE.Object3D | null): THREE.Object3D | null {
  for (let cur = o; cur; cur = cur.parent) if (cur.userData?.vtgPiece === true) return cur
  return null
}

/** Échelle d'usure (tokens wear-1…4, thème sombre). */
export const WEAR_SCALE = [
  { color: "#4CC98A", label: "< 50 %" },
  { color: "#F5D547", label: "50–70 %" },
  { color: "#FF9A3D", label: "70–85 %" },
  { color: "#FF5A5F", label: "> 85 %" },
] as const

/** Vert < 50 %, jaune 50–70 %, orange 70–85 %, rouge > 85 %. */
export const wearLevel = (pct: number) => (pct < 50 ? 0 : pct < 70 ? 1 : pct <= 85 ? 2 : 3)
export const wearColor = (pct: number) => WEAR_SCALE[wearLevel(pct)]!.color

export type CamGoal = { position: THREE.Vector3; target: THREE.Vector3 }

/** Camera goal framing one part: its focus point moved by the current explode factor, current view angle kept. */
export function partGoal(part: RidePart, controls: OrbitControlsImpl, factor: number): CamGoal {
  const target = part.focus.clone().addScaledVector(part.explode, factor)
  const dir = controls.object.position.clone().sub(controls.target).normalize()
  const dist = THREE.MathUtils.clamp(part.size * 2.6, 7, 40)
  return { position: target.clone().addScaledVector(dir, dist), target }
}


