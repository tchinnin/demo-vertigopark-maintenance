/**
 * Kit « site » : éléments de décor non interactifs communs (structure S_*) — quai de gare le long
 * d'une voie droite, cabine de pilotage, plateforme circulaire de manège avec garde-corps.
 */
import * as THREE from "three"
import { box, cylUp, place } from "../core/geom.ts"
import type { Item } from "../core/gltf.ts"

const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)

export interface StationOptions {
  /** Étendue du quai le long de x. */
  x0: number
  x1: number
  /** Voie droite le long de x, en (trackZ, trackY = hauteur de la ligne médiane). */
  trackZ: number
  trackY: number
  /** Côté du quai par rapport à la voie : −1 (−z, défaut) ou +1. */
  side?: -1 | 1
  depth?: number
  roofHeight?: number
}

/** Quai + dalle sous voie + auvent + muret + cabine + escalier. */
export function stationPlatform({ x0, x1, trackZ, trackY, side = -1, depth = 4.5, roofHeight = 4.1 }: StationOptions): Item[] {
  const items: Item[] = []
  const cx = (x0 + x1) / 2, w = x1 - x0
  const platY = trackY - 0.15
  const zEdge = trackZ + side * 0.95
  const zBack = zEdge + side * depth
  const zMid = (zEdge + zBack) / 2
  items.push({ geo: place(box(w, platY, depth, 0.06), T(cx, platY / 2, zMid)), mat: "BETON" })
  items.push({ geo: place(box(w, 0.35, 1.9, 0.05), T(cx, 0.175, trackZ)), mat: "BETON" })
  for (let x = x0 + 1; x <= x1 - 1; x += 6) items.push({ geo: place(cylUp(0.14, roofHeight - 0.1, 10), T(x, platY + (roofHeight - 0.1) / 2, zBack - side * 0.5)), mat: "ANTHRACITE" })
  items.push({ geo: place(box(w + 0.6, 0.22, depth + 0.6, 0.08), T(cx, platY + roofHeight, zMid)), mat: "TOIT" })
  items.push({ geo: place(box(w, 1.1, 0.25, 0.04), T(cx, platY + 0.55, zBack - side * 0.15)), mat: "BETON" })
  items.push({ geo: place(box(3, 2.6, 2.4, 0.12), T(x1 - 2.2, platY + 1.3, zBack - side * 1.6)), mat: "ANTHRACITE" })
  for (let i = 0; i < 4; i++) {
    const h = platY * (1 - i / 4)
    items.push({ geo: place(box(1.6, h, 0.35, 0.02), T(x0 - 0.8, h / 2, zBack - side * (0.6 + i * 0.35))), mat: "BETON" })
  }
  return items
}

/** Cabine de pilotage isolée (posée au sol). */
export function operatorCabin(x: number, z: number, { w = 2.4, d = 2, h = 2.6, rotY = 0 } = {}): Item[] {
  const m = new THREE.Matrix4().makeRotationY(rotY).setPosition(x, 0, z)
  return [
    { geo: place(box(w, h, d, 0.12), m.clone().multiply(T(0, h / 2, 0))), mat: "ANTHRACITE" },
    { geo: place(box(w + 0.3, 0.15, d + 0.3, 0.05), m.clone().multiply(T(0, h + 0.07, 0))), mat: "TOIT" },
  ]
}

/** Plateforme circulaire de manège (dalle + marche) et garde-corps à poteaux, avec une ouverture d'accès. */
export interface RoundPlatformOptions {
  radius?: number
  height?: number
  /** Rayon du garde-corps (défaut : radius + 2). */
  fenceRadius?: number
  /** Direction (rad, autour de y, 0 = +x) et largeur angulaire de l'ouverture d'accès. */
  openingAngle?: number
  openingWidth?: number
}

export function roundPlatform(opts: RoundPlatformOptions = {}): Item[] {
  const { radius = 8, height = 0.4, openingAngle = Math.PI / 2, openingWidth = 0.5 } = opts
  const fenceRadius = opts.fenceRadius ?? radius + 2
  const items: Item[] = [
    { geo: place(new THREE.CylinderGeometry(radius, radius + 0.15, height, 64), T(0, height / 2, 0)), mat: "BETON" },
    { geo: place(new THREE.CylinderGeometry(radius + 0.6, radius + 0.7, height * 0.5, 64), T(0, height * 0.25, 0)), mat: "BETON" },
  ]
  const n = Math.round((2 * Math.PI * fenceRadius) / 1.6)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const da = Math.atan2(Math.sin(a - openingAngle), Math.cos(a - openingAngle))
    if (Math.abs(da) < openingWidth / 2) continue
    items.push({ geo: place(cylUp(0.05, 1.05, 8), T(fenceRadius * Math.cos(a), 0.52, fenceRadius * Math.sin(a))), mat: "SUPPORT" })
    const a2 = ((i + 1) / n) * Math.PI * 2
    const da2 = Math.atan2(Math.sin(a2 - openingAngle), Math.cos(a2 - openingAngle))
    if (Math.abs(da2) < openingWidth / 2) continue
    const p1 = new THREE.Vector3(fenceRadius * Math.cos(a), 1.0, fenceRadius * Math.sin(a))
    const p2 = new THREE.Vector3(fenceRadius * Math.cos(a2), 1.0, fenceRadius * Math.sin(a2))
    const mid = p1.clone().add(p2).multiplyScalar(0.5)
    const len = p1.distanceTo(p2)
    const ang = Math.atan2(p2.z - p1.z, p2.x - p1.x)
    items.push({ geo: place(box(len, 0.06, 0.06, 0), new THREE.Matrix4().makeRotationY(-ang).setPosition(mid)), mat: "SUPPORT" })
  }
  return items
}
