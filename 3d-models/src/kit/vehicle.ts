/**
 * Kit véhicule : bogies (roues porteuses / anti-soulèvement, roues de guidage), sièges, harnais,
 * barres ventrales, vérins de harnais, attelage. Repère `m` = repère du véhicule
 * (+x avant, +y haut, +z droite), origine au centre des rails (hauteur de la ligne médiane).
 */
import * as THREE from "three"
import { box, cylFwd, cylSide, cylUp, frameMatrix, local, place, type Frame } from "../core/geom.ts"
import type { Item } from "../core/gltf.ts"
import { hydraulicCylinder } from "./mechanical.ts"

const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)

export interface BogieOptions {
  /** Positions longitudinales des essieux. */
  axles: number[]
  /** Demi-écartement des rails. */
  gauge?: number
  /** Rayon des roues porteuses. */
  radius?: number
}

/** Roues porteuses + anti-soulèvement + flasques + essieux (famille wheels). */
export function bogieWheels(m: THREE.Matrix4, { axles, gauge = 0.55, radius = 0.17 }: BogieOptions): Item[] {
  const it: Item[] = []
  for (const fx of axles) {
    it.push({ geo: place(cylSide(0.06, gauge * 2 + 0.65, 10), at(m, local(fx, radius + 0.25))), mat: "PIECE_ACIER" })
    for (const s of [-1, 1]) {
      it.push({ geo: place(cylSide(radius, 0.14, 20), at(m, local(fx, 0.08 + radius, s * gauge))), mat: "PIECE_CLAIR" })
      it.push({ geo: place(cylSide(0.1, 0.1, 16), at(m, local(fx, -0.2, s * gauge))), mat: "PIECE_CLAIR" })
      it.push({ geo: place(box(0.46, 0.7, 0.07, 0.03), at(m, local(fx, 0.06, s * (gauge + 0.36)))), mat: "PIECE_ACIER" })
    }
  }
  return it
}

/** Roues de guidage latérales (axe vertical), à l'extérieur des rails (famille guide_wheels). */
export function guideWheels(m: THREE.Matrix4, { axles, gauge = 0.55 }: BogieOptions): Item[] {
  const it: Item[] = []
  for (const fx of axles)
    for (const s of [-1, 1]) {
      it.push({ geo: place(cylUp(0.12, 0.11, 18), at(m, local(fx, 0.02, s * (gauge + 0.2)))), mat: "PIECE_CLAIR" })
      it.push({ geo: place(cylUp(0.05, 0.22, 10), at(m, local(fx, 0.02, s * (gauge + 0.2)))), mat: "PIECE_ACIER" })
    }
  return it
}

/** Sièges baquets : assise + dossier (structure). */
export function seats(m: THREE.Matrix4, rows: number[], seatsZ: number[], { floorY = 1.0 } = {}): Item[] {
  const it: Item[] = []
  for (const x of rows)
    for (const z of seatsZ) {
      it.push({ geo: place(box(0.5, 0.12, 0.6, 0.05), at(m, local(x, floorY + 0.04, z))), mat: "SIEGE" })
      it.push({ geo: place(box(0.14, 0.82, 0.6, 0.06), at(m, local(x - 0.27, floorY + 0.45, z, 0, 0, 0.1))), mat: "SIEGE" })
    }
  return it
}

/** Harnais d'épaules (« over-the-shoulder ») : deux coussins tubulaires par siège + articulation (famille harness). */
export function shoulderHarness(m: THREE.Matrix4, rows: number[], seatsZ: number[], { floorY = 1.0 } = {}): Item[] {
  const it: Item[] = []
  const y = (v: number) => floorY + v
  for (const x of rows)
    for (const z of seatsZ) {
      for (const dz of [-0.16, 0.16]) {
        const pts = [
          [x - 0.26, y(0.86)],
          [x - 0.04, y(0.86)],
          [x + 0.2, y(0.62)],
          [x + 0.26, y(0.3)],
        ].map(([a, b]) => new THREE.Vector3(a, b, z + dz))
        it.push({ geo: place(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.075, 8, false), m), mat: "PIECE_SOMBRE" })
      }
      it.push({ geo: place(cylSide(0.07, 0.5, 12), at(m, local(x - 0.3, y(0.86), z))), mat: "PIECE_ACIER" })
    }
  return it
}

/** Barre ventrale par rangée (famille lap_bar) : barre transversale + bras. */
export function lapBars(m: THREE.Matrix4, rows: number[], width: number, { floorY = 1.0 } = {}): Item[] {
  const it: Item[] = []
  for (const x of rows) {
    it.push({ geo: place(cylSide(0.07, width, 14), at(m, local(x + 0.26, floorY + 0.2))), mat: "PIECE_ACIER" })
    for (const s of [-1, 1]) it.push({ geo: place(box(0.32, 0.08, 0.08, 0.02), at(m, local(x + 0.38, floorY + 0.14, (s * width) / 2, 0, 0, -0.5))), mat: "PIECE_ACIER" })
    it.push({ geo: place(box(0.16, 0.14, width * 0.7, 0.05), at(m, local(x + 0.26, floorY + 0.2))), mat: "PIECE_SOMBRE" })
  }
  return it
}

/** Vérins de harnais/barres, à l'extérieur de la caisse : corps et tiges + bagues de joint séparées. */
export function restraintJacks(m: THREE.Matrix4, rows: number[], halfWidth: number, { floorY = 1.0 } = {}): { body: Item[]; seals: Item[] } {
  const body: Item[] = [], seals: Item[] = []
  for (const x of rows)
    for (const s of [-1, 1]) {
      const a = new THREE.Vector3(x - 0.25, floorY + 0.02, s * halfWidth).applyMatrix4(m)
      const b = new THREE.Vector3(x - 0.45, floorY + 0.62, s * halfWidth).applyMatrix4(m)
      const c = hydraulicCylinder(a, b, { radius: 0.065 })
      body.push(...c.body)
      seals.push(...c.seals)
    }
  return { body, seals }
}

/** Attelage entre deux véhicules (rotules) : barre + rotules + chapes. `fa` = véhicule avant. */
export function coupling(fa: Frame, fb: Frame, halfLength: number, { y = 0.45 } = {}): Item[] {
  const a = fa.p.clone().addScaledVector(fa.t, -halfLength + 0.15).addScaledVector(fa.u, y)
  const b = fb.p.clone().addScaledVector(fb.t, halfLength - 0.15).addScaledVector(fb.u, y)
  const mid = a.clone().add(b).multiplyScalar(0.5)
  const m = frameMatrix({ ...fa, p: mid })
  const half = a.distanceTo(b) / 2
  return [
    { geo: place(cylFwd(0.055, half * 2, 10), m), mat: "PIECE_ACIER" },
    { geo: place(new THREE.SphereGeometry(0.13, 14, 10), at(m, local(half))), mat: "PIECE_CLAIR" },
    { geo: place(new THREE.SphereGeometry(0.13, 14, 10), at(m, local(-half))), mat: "PIECE_CLAIR" },
    { geo: place(box(0.22, 0.2, 0.34, 0.04), at(m, local(half - 0.05))), mat: "PIECE_ACIER" },
    { geo: place(box(0.22, 0.2, 0.34, 0.04), at(m, local(-half + 0.05))), mat: "PIECE_ACIER" },
  ]
}
