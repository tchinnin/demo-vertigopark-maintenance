/**
 * Kit mécanique : pièces paramétriques réutilisables par tous les types d'équipement.
 *
 * Convention : chaque fonction reçoit une matrice de repère `m` (monde) dont le +x local est
 * « l'avant », +y « le haut », +z « la droite » (cf. frameMatrix / levelMatrix), et renvoie des Items
 * en coordonnées monde. Les matériaux PIECE_* sont recolorés à l'exécution selon l'usure.
 */
import * as THREE from "three"
import { box, cylBetween, cylFwd, cylSide, cylUp, local, place, tubeThrough } from "../core/geom.ts"
import type { Item } from "../core/gltf.ts"
import type { MatKey } from "../core/materials.ts"

const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)

/** Matrice de repère à niveau en p, avant = direction horizontale `fwd` (défaut +x). */
export function levelMatrix(p: THREE.Vector3, fwd = new THREE.Vector3(1, 0, 0)): THREE.Matrix4 {
  const t = new THREE.Vector3(fwd.x, 0, fwd.z).normalize()
  const u = new THREE.Vector3(0, 1, 0)
  const r = new THREE.Vector3().crossVectors(t, u)
  return new THREE.Matrix4().makeBasis(t, u, r).setPosition(p)
}

/** Moteur électrique : carcasse ailetée d'axe « côté » (+z), boîte à bornes. Centre de la carcasse en (0, radius, 0). */
export function motor(m: THREE.Matrix4, { radius = 0.35, length = 0.9, mat = "PIECE_SOMBRE" as MatKey } = {}): Item[] {
  const it: Item[] = [
    { geo: place(cylSide(radius, length, 24), at(m, local(0, radius, 0))), mat },
    { geo: place(box(radius * 0.9, radius * 0.6, radius * 0.9, 0.03), at(m, local(0, radius * 2.05, -length * 0.15))), mat: "PIECE_ACIER" },
    { geo: place(cylSide(radius * 0.18, length * 0.35, 12), at(m, local(0, radius, length / 2 + length * 0.15))), mat: "PIECE_ACIER" },
  ]
  const fins = Math.max(3, Math.round(length / 0.14))
  for (let i = 0; i < fins; i++) it.push({ geo: place(cylSide(radius * 1.07, 0.03, 24), at(m, local(0, radius, -length / 2 + (i + 0.5) * (length / fins)))), mat })
  return it
}

/** Réducteur : carter biseauté + arbres d'entrée / sortie. Base posée en y = 0. */
export function gearbox(m: THREE.Matrix4, { size = 0.7, mat = "PIECE_ACIER" as MatKey } = {}): Item[] {
  return [
    { geo: place(box(size, size * 0.9, size * 0.75, 0.06), at(m, local(0, size * 0.45, 0))), mat },
    { geo: place(box(size * 1.15, size * 0.12, size * 0.9, 0.02), at(m, local(0, size * 0.06, 0))), mat },
    { geo: place(cylSide(size * 0.12, size * 0.5, 12), at(m, local(0, size * 0.55, size * 0.55))), mat: "PIECE_SOMBRE" },
    { geo: place(cylSide(size * 0.09, size * 0.4, 12), at(m, local(size * 0.2, size * 0.3, -size * 0.5))), mat: "PIECE_SOMBRE" },
  ]
}

/** Palier à roulement (« pillow block ») d'axe côté (+z). Axe à la hauteur `h`. */
export function pillowBearing(m: THREE.Matrix4, { h = 0.2, r = 0.12 } = {}): Item[] {
  return [
    { geo: place(box(r * 2.8, h * 1.05, r * 1.4, 0.03), at(m, local(0, h * 0.5, 0))), mat: "PIECE_CLAIR" },
    { geo: place(cylSide(r, r * 1.6, 16), at(m, local(0, h, 0))), mat: "PIECE_CLAIR" },
  ]
}

/** Couronne d'orientation (gros roulement des manèges rotatifs) : anneau horizontal centré en (0, 0, 0). */
export function slewingRing(m: THREE.Matrix4, { radius = 1.5, height = 0.25, mat = "PIECE_CLAIR" as MatKey } = {}): Item[] {
  const ring = new THREE.TorusGeometry(radius, height * 0.55, 10, 48).rotateX(Math.PI / 2)
  const it: Item[] = [{ geo: place(ring, m), mat }]
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    it.push({ geo: place(cylUp(0.04, height * 1.4, 8), at(m, local(radius * Math.cos(a), 0, radius * Math.sin(a)))), mat: "PIECE_ACIER" })
  }
  return it
}

/** Frein magnétique : deux ailettes parallèles le long de +x, sur une semelle. Hauteur centrée sur `y`. */
export function magneticBrake(m: THREE.Matrix4, { length = 2.6, y = -0.1, gap = 0.13 } = {}): Item[] {
  const it: Item[] = [{ geo: place(box(length + 0.1, 0.07, 0.5, 0.02), at(m, local(0, y - 0.22))), mat: "PIECE_ACIER" }]
  for (const z of [-gap, gap]) it.push({ geo: place(box(length, 0.42, 0.07, 0.025), at(m, local(0, y, z))), mat: "PIECE_CLAIR" })
  for (const x of [-length * 0.42, 0, length * 0.42]) it.push({ geo: place(box(0.12, 0.3, 0.42, 0.02), at(m, local(x, y - 0.34))), mat: "PIECE_ACIER" })
  return it
}

/** Frein à friction : étriers à patins de part et d'autre d'une lame (ou d'un disque), le long de +x. */
export function frictionBrake(m: THREE.Matrix4, { length = 1.6, y = -0.15, gap = 0.12, calipers = 2 } = {}): Item[] {
  const it: Item[] = [{ geo: place(box(length, 0.06, 0.55, 0.02), at(m, local(0, y - 0.25))), mat: "PIECE_ACIER" }]
  for (let i = 0; i < calipers; i++) {
    const x = calipers === 1 ? 0 : -length / 2 + 0.3 + (i * (length - 0.6)) / (calipers - 1)
    for (const s of [-1, 1]) {
      it.push({ geo: place(box(0.45, 0.32, 0.12, 0.03), at(m, local(x, y, s * (gap + 0.1)))), mat: "PIECE_ACIER" })
      it.push({ geo: place(box(0.38, 0.24, 0.05, 0.015), at(m, local(x, y, s * gap))), mat: "PIECE_CLAIR" })
      it.push({ geo: place(cylSide(0.07, 0.12, 12), at(m, local(x, y, s * (gap + 0.22)))), mat: "PIECE_SOMBRE" })
    }
  }
  return it
}

/** Frein à disque (rotation autour de +z) : disque + étrier. Centre du disque en (0, 0, 0). */
export function discBrake(m: THREE.Matrix4, { radius = 0.45 } = {}): Item[] {
  return [
    { geo: place(cylSide(radius, 0.05, 32), m), mat: "PIECE_CLAIR" },
    { geo: place(box(0.3, 0.28, 0.2, 0.04), at(m, local(0, radius * 0.85, 0))), mat: "PIECE_ACIER" },
    { geo: place(cylSide(radius * 0.25, 0.12, 16), m), mat: "PIECE_ACIER" },
  ]
}

/** Vérin hydraulique entre deux points monde : corps (côté a), tige (côté b), chapes, bagues de joint optionnelles. */
export function hydraulicCylinder(a: THREE.Vector3, b: THREE.Vector3, { radius = 0.08, bodyRatio = 0.55, seals = true } = {}): { body: Item[]; seals: Item[] } {
  const mid = a.clone().lerp(b, bodyRatio)
  const body: Item[] = [
    { geo: cylBetween(a, mid, radius, 14), mat: "PIECE_ACIER" },
    { geo: cylBetween(mid, b, radius * 0.45, 10), mat: "PIECE_CLAIR" },
    { geo: place(new THREE.SphereGeometry(radius * 1.1, 12, 8), new THREE.Matrix4().makeTranslation(a.x, a.y, a.z)), mat: "PIECE_ACIER" },
    { geo: place(new THREE.SphereGeometry(radius * 0.8, 12, 8), new THREE.Matrix4().makeTranslation(b.x, b.y, b.z)), mat: "PIECE_ACIER" },
  ]
  const sealItems: Item[] = []
  if (seals) {
    const dir = b.clone().sub(a).normalize()
    for (const p of [mid, a.clone().addScaledVector(dir, radius * 1.5)]) {
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
      sealItems.push({ geo: place(new THREE.CylinderGeometry(radius * 1.25, radius * 1.25, radius * 0.6, 16), new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1))), mat: "PIECE_SOMBRE" })
    }
  }
  return { body, seals: sealItems }
}

/** Capteur (inductif / optique) : petit boîtier + presse-étoupe. */
export function sensorBox(m: THREE.Matrix4, { size = 0.22 } = {}): Item[] {
  return [
    { geo: place(box(size, size, size * 0.8, 0.04), m), mat: "PIECE_CLAIR" },
    { geo: place(cylUp(size * 0.18, size * 0.4, 10), at(m, local(0, -size * 0.6, 0))), mat: "PIECE_SOMBRE" },
  ]
}

/** Câble (acier ou électrique) le long d'une polyligne monde. Rayon visible (surdimensionné). */
export function cable(points: THREE.Vector3[], { radius = 0.06, mat = "PIECE_SOMBRE" as MatKey, segments = 0 } = {}): Item[] {
  const len = points.reduce((acc, p, i) => (i ? acc + p.distanceTo(points[i - 1]!) : 0), 0)
  return [{ geo: tubeThrough(points, radius, segments || Math.max(16, Math.round(len * 2)), 8), mat }]
}

/** Joint torique visible (anneau) d'axe côté (+z) en (0, 0, 0). */
export function sealRing(m: THREE.Matrix4, { radius = 0.12, tube = 0.025 } = {}): Item[] {
  return [{ geo: place(new THREE.TorusGeometry(radius, tube, 8, 24), m), mat: "PIECE_SOMBRE" }]
}

/** Pignon denté d'axe côté (+z), centre en (0, 0, 0). */
export function sprocket(m: THREE.Matrix4, { radius = 0.42, teeth = 18 } = {}): Item[] {
  const it: Item[] = [
    { geo: place(cylSide(radius, 0.1, 28), m), mat: "PIECE_ACIER" },
    { geo: place(cylSide(0.07, 1.1, 12), m), mat: "PIECE_ACIER" },
  ]
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2
    it.push({ geo: place(box(0.09, 0.1, 0.1, 0), at(m, local((radius + 0.04) * Math.cos(a), (radius + 0.04) * Math.sin(a), 0, 0, 0, a))), mat: "PIECE_ACIER" })
  }
  return it
}

/** Roue / galet (pneu) d'axe côté (+z), centre en (0, 0, 0). */
export function wheel(m: THREE.Matrix4, { radius = 0.17, width = 0.14, mat = "PIECE_CLAIR" as MatKey } = {}): Item[] {
  return [
    { geo: place(cylSide(radius, width, 20), m), mat },
    { geo: place(cylSide(radius * 0.42, width * 1.3, 12), m), mat: "PIECE_ACIER" },
  ]
}

export { cylFwd, cylSide, cylUp, box, place, local, cylBetween }
