/**
 * Kit voie : rails tubulaires + épine, traverses, pylônes jusqu'au sol, chaîne de lift, crémaillère anti-recul,
 * silhouette LOD. Paramétré par un TrackStyle (écartement, rayons) pour servir aux grands huit, trains, etc.
 */
import * as THREE from "three"
import type { Track } from "../core/track.ts"
import { box, circleProfile, cylBetween, cylUp, frameMatrix, local, place, sweep } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"

export interface TrackStyle {
  /** Demi-écartement des rails (m). */
  gauge: number
  railR: number
  /** Position verticale (repère voie) et rayon de l'épine centrale. */
  spineY: number
  spineR: number
  tieSpacing: number
  /** Espacement minimal des pylônes (m) ; ×1,7 pour les pylônes de plus de 12 m. */
  supportSpacing: number
}

export const DEFAULT_TRACK: TrackStyle = { gauge: 0.55, railR: 0.08, spineY: -0.5, spineR: 0.2, tieSpacing: 1.3, supportSpacing: 5 }

export function buildRails(track: Track, st: TrackStyle = DEFAULT_TRACK): GroupSpec[] {
  const { gauge: GAUGE, railR: RAIL_R, spineY: SPINE_Y, spineR: SPINE_R } = st
  const L = track.length
  const rails: Item[] = [
    { geo: sweep(track, 0, L, circleProfile(-GAUGE, 0, RAIL_R, 8), 0.7, true), mat: "RAIL" },
    { geo: sweep(track, 0, L, circleProfile(GAUGE, 0, RAIL_R, 8), 0.7, true), mat: "RAIL" },
    { geo: sweep(track, 0, L, circleProfile(0, SPINE_Y, SPINE_R, 6), 0.9, true), mat: "ACIER" },
  ]
  // Traverses en V : rail gauche → épine → rail droit, tous les 1,3 m.
  const ties: Item[] = []
  for (let s = 0; s < L; s += st.tieSpacing) {
    const f = track.at(s)
    const m = frameMatrix(f)
    const a = new THREE.Vector3(0, SPINE_Y + 0.05, 0)
    for (const side of [-1, 1]) {
      const b = new THREE.Vector3(0, -0.06, side * (GAUGE - 0.02))
      const mid = a.clone().add(b).multiplyScalar(0.5)
      const len = a.distanceTo(b)
      const ang = Math.atan2(b.y - a.y, b.z - a.z)
      ties.push({ geo: place(box(0.12, 0.09, len, 0), m.clone().multiply(local(mid.x, mid.y, mid.z, -ang))), mat: "ACIER" })
    }
  }
  return [
    { name: "S_RAILS", items: rails },
    { name: "S_TRAVERSES", items: ties },
  ]
}

/** Pylônes jusqu'au sol, en évitant le looping, la gare et les voies situées dessous. */
export function buildSupports(track: Track, st: TrackStyle = DEFAULT_TRACK): GroupSpec {
  const { spineY: SPINE_Y, spineR: SPINE_R } = st
  const items: Item[] = []
  const placed: THREE.Vector3[] = []
  const SPACING = st.supportSpacing
  for (let s = 2; s < track.length; s += 0.5) {
    const f = track.at(s)
    if (f.loop) continue
    // attache sous l'épine
    const attach = f.p.clone().addScaledVector(f.u, SPINE_Y - SPINE_R)
    if (attach.y < 1.4) continue // voie au ras du sol (gare, retour) : posée sur plots
    if (f.u.y < 0.35) continue // voie trop inclinée ou à l'envers
    const foot = new THREE.Vector3(attach.x, 0, attach.z)
    // grands pylônes plus espacés (lift, sommet) pour garder une silhouette lisible
    const spacing = attach.y > 12 ? SPACING * 1.7 : SPACING
    if (placed.some((q) => q.distanceTo(foot) < spacing)) continue
    // collision : une autre portion de voie passe sous le pylône ?
    const blocked = track.samples.some((o) => {
      const ds = Math.abs(o.s - s)
      if (Math.min(ds, track.length - ds) < 4) return false
      if (o.p.y > attach.y - 0.5) return false
      return Math.hypot(o.p.x - foot.x, o.p.z - foot.z) < 1.9
    })
    if (blocked) continue
    placed.push(foot)
    const h = attach.y
    const r = h > 14 ? 0.32 : 0.24
    const colTop = new THREE.Vector3(attach.x, attach.y - 0.25, attach.z)
    if (h > 12) {
      // portique en A le long du côté de la voie
      const side = new THREE.Vector3(f.r.x, 0, f.r.z).normalize().multiplyScalar(h * 0.08)
      for (const sg of [-1, 1]) {
        const ft = foot.clone().addScaledVector(side, sg)
        items.push({ geo: cylBetween(ft, colTop, r * 0.85, 10), mat: "SUPPORT" })
        items.push({ geo: place(cylUp(r * 1.6, 0.3, 10), new THREE.Matrix4().makeTranslation(ft.x, 0.15, ft.z)), mat: "BETON" })
      }
      // entretoise
      const yb = h * 0.45
      const k = yb / colTop.y
      const pa = foot.clone().addScaledVector(side, -1).lerp(colTop, k)
      const pb = foot.clone().addScaledVector(side, 1).lerp(colTop, k)
      items.push({ geo: cylBetween(pa, pb, r * 0.45, 8), mat: "SUPPORT" })
    } else {
      items.push({ geo: cylBetween(foot, colTop, r, 10), mat: "SUPPORT" })
      items.push({ geo: place(cylUp(r * 1.8, 0.3, 10), new THREE.Matrix4().makeTranslation(foot.x, 0.15, foot.z)), mat: "BETON" })
    }
    // tête de pylône (selle) orientée sur la voie
    items.push({ geo: place(box(0.5, 0.3, 0.6, 0.05), frameMatrix(f).multiply(local(0, SPINE_Y - SPINE_R - 0.1, 0))), mat: "SUPPORT" })
  }
  // Plots bas sous la voie au ras du sol
  for (let s = 0; s < track.length; s += 3) {
    const f = track.at(s)
    if (f.loop) {
      // pieds du looping uniquement en bas
      if (f.p.y > 2.2) continue
    }
    const attach = f.p.clone().addScaledVector(f.u, SPINE_Y - SPINE_R)
    if (attach.y >= 1.4 || attach.y < 0.1 || f.u.y < 0.6) continue
    items.push({ geo: place(box(0.5, attach.y + 0.05, 0.9, 0.05), new THREE.Matrix4().makeTranslation(attach.x, attach.y / 2, attach.z)), mat: "BETON" })
  }
  return { name: "S_SUPPORTS", items }
}

/** Chaîne de lift : maillons alternés (surdimensionnés pour la lisibilité) entre s0 et s1, entre les rails. */
export function liftChain(track: Track, s0: number, s1: number, { y = -0.1, pitch = 0.2 } = {}): Item[] {
  const items: Item[] = []
  let k = 0
  for (let s = s0; s <= s1; s += pitch, k++) {
    const m = frameMatrix(track.at(s))
    items.push({ geo: place(k % 2 ? box(0.24, 0.08, 0.34, 0) : box(0.24, 0.2, 0.12, 0), m.clone().multiply(local(0, y))), mat: "PIECE_ACIER" })
  }
  return items
}

/** Crémaillère anti-recul (cliquets) le long de la voie, côté `side` (−1 gauche, +1 droite). */
export function antiRollback(track: Track, s0: number, s1: number, { side = -1 } = {}): Item[] {
  const z0 = side * 0.3, z1 = side * 0.4
  const prof: [number, number][] = side < 0 ? [[z1, -0.2], [z0, -0.2], [z0, -0.12], [z1, -0.12]] : [[z0, -0.2], [z1, -0.2], [z1, -0.12], [z0, -0.12]]
  const items: Item[] = [{ geo: sweep(track, s0, s1, prof, 1.2), mat: "PIECE_ACIER" }]
  for (let s = s0 + 0.3; s <= s1; s += 0.5) {
    items.push({ geo: place(box(0.3, 0.05, 0.12, 0), frameMatrix(track.at(s)).multiply(local(0, -0.07, side * 0.35, 0, 0, 0.45))), mat: "PIECE_CLAIR" })
  }
  return items
}

/** Silhouette LOD d'une voie : tube unique basse résolution + quelques colonnes. */
export function lodTrack(track: Track, { radius = 0.45, step = 2.2, columnSpacing = 9 } = {}): Item[] {
  const items: Item[] = [{ geo: sweep(track, 0, track.length, circleProfile(0, -0.2, radius, 5), step, true), mat: "RAIL" }]
  const placed: THREE.Vector3[] = []
  for (let s = 0; s < track.length; s += 1) {
    const f = track.at(s)
    if (f.loop || f.p.y < 2.5 || f.u.y < 0.5) continue
    const foot = new THREE.Vector3(f.p.x, 0, f.p.z)
    if (placed.some((q) => q.distanceTo(foot) < columnSpacing)) continue
    placed.push(foot)
    items.push({ geo: cylBetween(foot, f.p.clone().addScaledVector(f.u, -0.6), 0.3, 4), mat: "SUPPORT" })
  }
  return items
}
