/**
 * TYP-07 « Bateau pirate » — galion stylisé de ≈ 16,6 m suspendu à un axe à 14 m par un cadre de bras rigide,
 * porté par deux portiques en A sur semelles béton. Pose dynamique : bateau balancé à 22°.
 * Station d'entraînement sous le bateau (pneus pressant la quille, vérins de pression, freins de quille),
 * quai d'embarquement côté +z avec escalier, garde-corps et cabine de pilotage.
 *
 * Repère du bateau : origine sur l'axe de pivot, +x = proue, +y = vers l'axe, +z = tribord.
 */
import * as THREE from "three"
import { box, cylBetween, cylSide, cylUp, local, place, tubeThrough } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import { pieceName, type ModelDefinition, type PieceSpec } from "../core/model.ts"
import { discBrake, frictionBrake, gearbox, hydraulicCylinder, levelMatrix, motor, pillowBearing, sensorBox, wheel } from "../kit/mechanical.ts"
import { operatorCabin } from "../kit/site.ts"
import { loft, rectSection } from "../core/loft.ts"

const PIVOT_Y = 14
const SWING = (22 * Math.PI) / 180
/** Rayon extérieur de la coque au droit de la quille, rayon sous la poutre de quille, bas de l'aileron. */
const R_HULL = 12.75
const R_KEEL = 13.0
const R_FIN = 13.35
const HALF_L = 8.3
const KEEL_HALF = 8.1
const T_WALL = 0.12
/** Demi-écartement des portiques au sommet et au pied. */
const TOWER_Z_TOP = 3.55
const TOWER_Z_BASE = 4.6
const TOWER_X_BASE = 6.3
const PLATFORM_Y = 2.3

const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Matrice du bateau (repère local → monde). */
const SHIP = new THREE.Matrix4().makeRotationZ(SWING).setPosition(0, PIVOT_Y, 0)
const S = (l: THREE.Matrix4) => at(SHIP, l)
const sv = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(SHIP)

/* ── Formes de coque (repère bateau) ───────────────────────────────── */

const yKeel = (x: number) => -Math.sqrt(R_HULL * R_HULL - x * x)
const yGun = (x: number) => -10.6 + 0.06 * x * x
const yFloor = (x: number) => -11.9 + 0.05 * x * x
const wGun = (x: number) => 2.3 * Math.sqrt(Math.max(0, 1 - (x / 8.6) ** 2))
const wKeel = (x: number) => 0.7 * Math.max(0, 1 - (x / 8.8) ** 2) ** 0.3
/** Demi-largeur extérieure de la coque à la hauteur y. */
function hullHW(x: number, y: number): number {
  const yk = yKeel(x), yg = yGun(x), b = wKeel(x), w = wGun(x)
  const u = THREE.MathUtils.clamp((y - yk) / (yg - yk), 0, 1)
  return b + (w - b) * Math.sqrt(u)
}

function hullSection(x: number): THREE.Vector3[] {
  const yk = yKeel(x), yg = yGun(x), yf = yFloor(x)
  const w = wGun(x)
  const outer: [number, number][] = []
  const K = 7
  for (let i = 0; i <= K; i++) {
    const y = yg + (yk - yg) * (i / K)
    outer.push([hullHW(x, y), y])
  }
  const wf = hullHW(x, yf) - T_WALL
  const pts: THREE.Vector3[] = []
  const push = (z: number, y: number, dup = false) => {
    pts.push(V(x, y, z))
    if (dup) pts.push(V(x, y, z))
  }
  // bâbord extérieur (haut → quille), tribord extérieur (quille → haut), intérieur tribord, plancher, intérieur bâbord
  outer.forEach(([z, y], i) => push(-z, y, i === 0 || i === K))
  for (let i = K; i >= 0; i--) push(outer[i]![0], outer[i]![1], i === 0 || i === K)
  push(w - T_WALL, yg, true)
  push(wf, yf, true)
  push(-wf, yf, true)
  push(-(w - T_WALL), yg, true)
  return pts
}

function hullItems(): Item[] {
  const it: Item[] = []
  const N = 44
  const secs = Array.from({ length: N + 1 }, (_, i) => hullSection(-HALF_L + (2 * HALF_L * i) / N))
  it.push({ geo: place(loft(secs), SHIP), mat: "CAISSE" })
  // lisses de plat-bord + préceinte + boucliers décoratifs
  for (const s of [-1, 1]) {
    const gun: THREE.Vector3[] = [], wale: THREE.Vector3[] = []
    for (let x = -HALF_L + 0.05; x <= HALF_L - 0.05 + 1e-6; x += (2 * HALF_L - 0.1) / 24) {
      gun.push(sv(x, yGun(x) + 0.04, s * (wGun(x) - T_WALL / 2)))
      const ym = yGun(x) - 0.75
      wale.push(sv(x, ym, s * (hullHW(x, ym) + 0.02)))
    }
    it.push({ geo: tubeThrough(gun, 0.1, 64, 8), mat: "ANTHRACITE" })
    it.push({ geo: tubeThrough(wale, 0.07, 64, 6), mat: "ANTHRACITE" })
    for (const x of [-4.2, -2.1, 2.1, 4.2]) {
      const y = yGun(x) - 0.42
      const z = hullHW(x, y)
      it.push({ geo: place(cylSide(0.3, 0.08, 18), S(local(x, y, s * (z + 0.1)))), mat: "ANTHRACITE" })
    }
  }
  // poutre de quille (roulement des pneus) + aileron de freinage, en arc centré sur le pivot
  const keel: THREE.Vector3[][] = [], fin: THREE.Vector3[][] = []
  const a0 = Math.asin(KEEL_HALF / R_KEEL)
  for (let i = 0; i <= 40; i++) {
    const a = -a0 + (2 * a0 * i) / 40
    const dir = V(Math.sin(a), -Math.cos(a), 0)
    keel.push(rectSection(dir.clone().multiplyScalar((R_HULL + R_KEEL) / 2 - 0.05), V(0, 0, 1), dir, 0.5, (R_KEEL - R_HULL) / 2 + 0.05))
    fin.push(rectSection(dir.clone().multiplyScalar((R_KEEL + R_FIN) / 2 - 0.02), V(0, 0, 1), dir, 0.08, (R_FIN - R_KEEL) / 2 + 0.02))
  }
  it.push({ geo: place(loft(keel), SHIP), mat: "ANTHRACITE" })
  it.push({ geo: place(loft(fin), SHIP), mat: "ACIER" })
  // proue : beaupré ; poupe : tableau arrière
  const bx = HALF_L - 0.2
  it.push({ geo: cylBetween(sv(bx, yGun(bx) - 0.3, 0), sv(bx + 2.4, yGun(bx) + 0.9, 0), 0.13, 10), mat: "ANTHRACITE" })
  const sx = -HALF_L + 0.1
  it.push({ geo: place(box(0.22, 1.5, wGun(sx) * 2 + 0.5, 0.06), S(local(sx - 0.05, yGun(sx) + 0.3, 0, 0, 0, 0.12))), mat: "ANTHRACITE" })
  return it
}

/* ── Bancs et barres (repère bateau) ───────────────────────────────── */

const ROWS = [-5.0, -3.7, -2.4, -1.1, 1.1, 2.4, 3.7, 5.0]
const AISLE = 0.22

function benchesAndBars(): { benches: Item[]; bars: Map<string, Item[]> } {
  const benches: Item[] = []
  const bars = new Map<string, Item[]>()
  for (const xr of ROWS) {
    const sgn = Math.sign(xr) // les rangées regardent vers le milieu du bateau
    const ys = yFloor(xr) + 0.45
    const zIn = hullHW(xr, ys) - T_WALL - 0.08
    const len = zIn - AISLE
    for (const s of [-1, 1]) {
      const zc = s * (AISLE + len / 2)
      // socle : posé sur le plancher, limité à la largeur intérieure au niveau du plancher
      const zf = hullHW(xr + sgn * 0.25, yFloor(xr + sgn * 0.25)) - T_WALL - 0.05
      const lf = zf - AISLE
      const yb = yFloor(xr) - 0.12
      benches.push({ geo: place(box(0.5, ys - yb, lf, 0.04), S(local(xr, (ys + yb) / 2, s * (AISLE + lf / 2)))), mat: "ANTHRACITE" })
      benches.push({ geo: place(box(0.56, 0.1, len, 0.04), S(local(xr, ys + 0.03, zc))), mat: "SIEGE" })
      benches.push({ geo: place(box(0.1, 0.62, len, 0.04), S(local(xr + sgn * 0.26, ys + 0.34, zc, 0, 0, sgn * 0.12))), mat: "SIEGE" })
      const key = `${sgn > 0 ? "AV" : "AR"}_${s < 0 ? "BABORD" : "TRIBORD"}`
      const b = bars.get(key) ?? []
      const xb = xr - sgn * 0.34
      b.push({ geo: place(cylSide(0.055, len - 0.05, 12), S(local(xb, ys + 0.3, zc))), mat: "PIECE_ACIER" })
      b.push({ geo: place(box(0.12, 0.12, len * 0.75, 0.04), S(local(xb, ys + 0.3, zc))), mat: "PIECE_SOMBRE" })
      for (const e of [-1, 1]) b.push({ geo: cylBetween(sv(xb, ys + 0.3, zc + (e * (len - 0.15)) / 2), sv(xr - sgn * 0.2, ys + 0.02, zc + (e * (len - 0.15)) / 2), 0.04, 8), mat: "PIECE_ACIER" })
      bars.set(key, b)
    }
  }
  // cloison d'allée centrale
  for (const sgn of [-1, 1]) {
    const pts = []
    for (let x = 0.5; x <= 5.5; x += 0.5) pts.push(sv(sgn * x, yFloor(x) + 0.35, 0))
    benches.push({ geo: tubeThrough(pts, 0.06, 20, 6), mat: "ANTHRACITE" })
  }
  return { benches, bars }
}

/* ── Mât et voiles (repère bateau) ─────────────────────────────────── */

function mastItems(): Item[] {
  const it: Item[] = []
  const yb = yFloor(0)
  it.push({ geo: cylBetween(sv(0, yb, 0), sv(0, -3.6, 0), 0.17, 12), mat: "ANTHRACITE" })
  for (const [y, half, r] of [[-7.9, 1.95, 0.36], [-5.8, 1.45, 0.28]] as const) {
    it.push({ geo: place(cylSide(0.07, half * 2 + 0.3, 8), S(local(0, y, 0))), mat: "ANTHRACITE" })
    it.push({ geo: place(new THREE.CapsuleGeometry(r, half * 2 - 2 * r, 6, 14).rotateX(Math.PI / 2), S(local(0.05, y - r * 0.75, 0))), mat: "BETON" })
  }
  it.push({ geo: place(new THREE.CylinderGeometry(0.5, 0.38, 0.45, 16), S(local(0, -4.6, 0))), mat: "ANTHRACITE" })
  // haubans
  for (const s of [-1, 1]) {
    for (const x of [-1.2, 1.2]) it.push({ geo: cylBetween(sv(x, yGun(x) + 0.05, s * (wGun(x) - 0.08)), sv(0, -5.0, s * 0.12), 0.025, 5), mat: "SUPPORT" })
  }
  return it
}

/* ── Cadre de bras (repère bateau) ─────────────────────────────────── */

const ARM_X = [-5.2, 0, 5.2]
const HUB_Z = 2.75
const armFoot = (x: number, s: number) => V(x, yGun(x) + 0.05, s * (wGun(x) + 0.2))

function armItems(): Item[] {
  const it: Item[] = []
  it.push({ geo: place(cylSide(0.5, HUB_Z * 2 + 0.4, 24), SHIP), mat: "ACIER" })
  for (const s of [-1, 1]) {
    const hub = V(0, 0, s * HUB_Z)
    for (const x of ARM_X) it.push({ geo: cylBetween(sv(hub.x, hub.y, hub.z), armFoot(x, s).applyMatrix4(SHIP), x === 0 ? 0.24 : 0.2, 12), mat: "RAIL" })
    // longeron le long du plat-bord + entretoises
    const rail: THREE.Vector3[] = []
    for (let x = -5.2; x <= 5.2001; x += 0.65) rail.push(sv(x, yGun(x) + 0.05, s * (wGun(x) + 0.2)))
    it.push({ geo: tubeThrough(rail, 0.16, 40, 8), mat: "RAIL" })
    const tie = (k: number) => {
      const a = hub.clone().lerp(armFoot(-5.2, s), k), b = hub.clone().lerp(armFoot(5.2, s), k), c = hub.clone().lerp(armFoot(0, s), k)
      it.push({ geo: cylBetween(a.applyMatrix4(SHIP), c.clone().applyMatrix4(SHIP), 0.12, 8), mat: "RAIL" })
      it.push({ geo: cylBetween(c.applyMatrix4(SHIP), b.applyMatrix4(SHIP), 0.12, 8), mat: "RAIL" })
    }
    tie(0.62)
    // pattes de fixation sur la coque
    for (const x of ARM_X) {
      const f = armFoot(x, s)
      it.push({ geo: place(box(0.7, 0.5, 0.36, 0.05), S(local(f.x, f.y - 0.25, s * (wGun(x) + 0.06)))), mat: "ACIER" })
    }
  }
  return it
}

function armJoints(s: number): Item[] {
  const it: Item[] = []
  for (const x of ARM_X) {
    const f = armFoot(x, s)
    it.push({ geo: place(new THREE.SphereGeometry(0.27, 16, 10), S(local(f.x, f.y + 0.06, f.z))), mat: "PIECE_CLAIR" })
    it.push({ geo: place(cylSide(0.13, 0.62, 12), S(local(f.x, f.y + 0.06, f.z))), mat: "PIECE_ACIER" })
  }
  return it
}

/* ── Portiques, axe ────────────────────────────────────────────────── */

function towerItems(): Item[] {
  const it: Item[] = []
  for (const s of [-1, 1]) {
    const top = (sx: number) => V(sx * 0.55, PIVOT_Y - 0.95, s * TOWER_Z_TOP)
    const foot = (sx: number) => V(sx * TOWER_X_BASE, 0.5, s * TOWER_Z_BASE)
    const lerp = (sx: number, y: number) => foot(sx).lerp(top(sx), (y - 0.5) / (PIVOT_Y - 0.95 - 0.5))
    for (const sx of [-1, 1]) {
      it.push({ geo: cylBetween(foot(sx), top(sx), 0.36, 16), mat: "SUPPORT" })
      it.push({ geo: place(box(1.8, 0.6, 1.8, 0.08), T(sx * TOWER_X_BASE, 0.3, s * TOWER_Z_BASE)), mat: "BETON" })
      it.push({ geo: place(cylUp(0.55, 0.25, 16), T(sx * TOWER_X_BASE, 0.7, s * TOWER_Z_BASE)), mat: "ACIER" })
    }
    // traverse haute
    it.push({ geo: cylBetween(lerp(-1, 9.6), lerp(1, 9.6), 0.2, 12), mat: "SUPPORT" })
    // tête de portique (plaque d'appui des paliers)
    it.push({ geo: place(box(1.9, 0.4, 1.3, 0.06), T(0, PIVOT_Y - 0.92, s * TOWER_Z_TOP)), mat: "ACIER" })
  }
  // axe fixe traversant
  it.push({ geo: place(cylSide(0.26, TOWER_Z_TOP * 2 + 1.7, 16), T(0, PIVOT_Y, 0.25)), mat: "RAIL" })
  return it
}

/* ── Station d'entraînement (monde, sous le bateau au repos) ───────── */

const UNITS = [-1.3, 1.3]
const BRAKES = [-3.05, 3.05]
const TYRE_R = 0.42
const TYRE_Z = 0.36
const GB_OFFSET = 0.62

/** Repère tangent à l'arc de quille, à l'angle monde a (0 = verticale sous le pivot), rayon r. */
function arcFrame(a: number, r: number): THREE.Matrix4 {
  const t = V(Math.cos(a), Math.sin(a), 0), u = V(-Math.sin(a), Math.cos(a), 0), rr = V(0, 0, 1)
  return new THREE.Matrix4().makeBasis(t, u, rr).setPosition(r * Math.sin(a), PIVOT_Y - r * Math.cos(a), 0)
}
const angleAtX = (x: number, r: number) => Math.asin(x / r)

function driveStructure(): Item[] {
  const it: Item[] = []
  it.push({ geo: place(box(8.4, 0.16, 2.2, 0.04), T(0, 0.08, 0.45)), mat: "BETON" })
  for (const x0 of UNITS) {
    const m = arcFrame(angleAtX(x0, R_KEEL + TYRE_R), R_KEEL + TYRE_R)
    const c = V(0, 0, 0).applyMatrix4(m)
    // berceau des pneus
    for (const s of [-1, 1]) it.push({ geo: place(box(1.25, 0.12, 0.08, 0.02), T(c.x, c.y - 0.1, s * (TYRE_Z + 0.22))), mat: "ANTHRACITE" })
    it.push({ geo: place(box(1.3, 0.16, 1.15, 0.03), T(c.x, 0.24, 0)), mat: "ANTHRACITE" })
    for (const s of [-1, 1]) it.push({ geo: place(box(0.16, c.y - 0.3, 0.12, 0.02), T(c.x, (c.y - 0.3) / 2 + 0.25, s * (TYRE_Z + 0.22))), mat: "ANTHRACITE" })
    // socles moteur / réducteur
    const gx = x0 - Math.sign(x0) * GB_OFFSET
    it.push({ geo: place(box(0.75, 0.32, 0.6, 0.03), T(gx, 0.32, 1.05)), mat: "ANTHRACITE" })
    it.push({ geo: place(box(0.75, 0.2, 0.85, 0.03), T(gx, 0.26, 1.75)), mat: "ANTHRACITE" })
  }
  for (const xb of BRAKES) {
    const a = angleAtX(xb, (R_KEEL + R_FIN) / 2)
    const m = arcFrame(a, (R_KEEL + R_FIN) / 2)
    const c = V(0, -0.42, 0).applyMatrix4(m)
    it.push({ geo: place(box(0.5, c.y - 0.1, 0.5, 0.03), T(c.x, (c.y - 0.1) / 2 + 0.12, 0)), mat: "ANTHRACITE" })
  }
  // poteaux des capteurs de quille
  for (const x of [-0.35, 0.35]) it.push({ geo: place(box(0.12, 0.7, 0.12, 0.02), T(x, 0.5, 0.82)), mat: "ANTHRACITE" })
  return it
}

function tyres(x0: number): Item[] {
  const m = arcFrame(angleAtX(x0, R_KEEL + TYRE_R), R_KEEL + TYRE_R)
  const it: Item[] = []
  for (const s of [-1, 1]) {
    it.push(...wheel(at(m, local(0, 0, s * TYRE_Z)), { radius: TYRE_R, width: 0.26, mat: "PIECE_SOMBRE" }))
    it.push({ geo: place(cylSide(0.07, 0.3, 10), at(m, local(0, 0, s * (TYRE_Z + 0.2)))), mat: "PIECE_ACIER" })
  }
  return it
}

function driveUnit(x0: number) {
  const m = arcFrame(angleAtX(x0, R_KEEL + TYRE_R), R_KEEL + TYRE_R)
  const c = V(0, 0, 0).applyMatrix4(m)
  const sx = Math.sign(x0)
  const gx = x0 - sx * GB_OFFSET // réducteur décalé vers le milieu : les pneus restent visibles
  const gb = gearbox(levelMatrix(V(gx, 0.48, 1.05)), { size: 0.5 })
  gb.push({ geo: cylBetween(V(c.x, c.y, TYRE_Z + 0.2), V(gx, 0.72, 0.85), 0.06, 10), mat: "PIECE_ACIER" })
  gb.push({ geo: place(new THREE.SphereGeometry(0.09, 10, 8), T(c.x, c.y, TYRE_Z + 0.25)), mat: "PIECE_ACIER" })
  const mo = motor(levelMatrix(V(gx, 0.36, 1.85)), { radius: 0.27, length: 0.7 })
  const cyl = hydraulicCylinder(V(x0 + sx * 1.05, 0.2, 0.62), V(x0 + sx * 0.4, c.y - 0.12, 0.62), { radius: 0.085 })
  return { gearbox: gb, motor: mo, cylinder: [...cyl.body, ...cyl.seals] }
}

function keelBrake(xb: number): Item[] {
  const a = angleAtX(xb, (R_KEEL + R_FIN) / 2)
  return frictionBrake(arcFrame(a, (R_KEEL + R_FIN) / 2), { length: 0.9, y: 0, gap: 0.11, calipers: 2 })
}

/* ── Quai d'embarquement (monde, côté +z) ──────────────────────────── */

function platformItems(): Item[] {
  const it: Item[] = []
  // quai côté −z (côté +z laissé dégagé pour voir la station d'entraînement)
  const z0 = -2.95, z1 = -6.6, x0 = -4.6, x1 = 4.6
  const zc = (z0 + z1) / 2, dz = Math.abs(z1 - z0)
  it.push({ geo: place(box(x1 - x0, 0.28, dz, 0.04), T(0, PLATFORM_Y - 0.14, zc)), mat: "BETON" })
  it.push({ geo: place(box(x1 - x0 + 0.1, 0.05, dz + 0.1, 0.02), T(0, PLATFORM_Y + 0.02, zc)), mat: "ANTHRACITE" })
  for (const x of [x0 + 0.3, -1.5, 1.5, x1 - 0.3]) for (const z of [z0 - 0.3, z1 + 0.3]) it.push({ geo: place(box(0.22, PLATFORM_Y - 0.28, 0.22, 0.03), T(x, (PLATFORM_Y - 0.28) / 2, z)), mat: "SUPPORT" })
  for (const z of [z0 - 0.3, z1 + 0.3]) it.push({ geo: place(box(x1 - x0 - 0.4, 0.3, 0.18, 0.03), T(0, PLATFORM_Y - 0.43, z)), mat: "SUPPORT" })
  // escalier vers −z
  const steps = 12
  for (let i = 0; i < steps; i++) {
    const h = PLATFORM_Y * (1 - (i + 1) / (steps + 1))
    it.push({ geo: place(box(1.6, h, 0.32, 0.02), T(-2.6, h / 2, z1 - 0.16 - i * 0.32)), mat: "BETON" })
  }
  // garde-corps
  const post = (x: number, y: number, z: number) => it.push({ geo: place(cylUp(0.04, 1.05, 6), T(x, y + 0.52, z)), mat: "SUPPORT" })
  const rail = (a: THREE.Vector3, b: THREE.Vector3) => it.push({ geo: cylBetween(a, b, 0.035, 6), mat: "SUPPORT" })
  const fence = (a: THREE.Vector3, b: THREE.Vector3) => {
    const n = Math.max(1, Math.round(a.distanceTo(b) / 1.2))
    for (let i = 0; i <= n; i++) post(a.x + ((b.x - a.x) * i) / n, a.y, a.z + ((b.z - a.z) * i) / n)
    rail(a.clone().add(V(0, 1.05, 0)), b.clone().add(V(0, 1.05, 0)))
    rail(a.clone().add(V(0, 0.55, 0)), b.clone().add(V(0, 0.55, 0)))
  }
  const y = PLATFORM_Y
  // côté bateau : portillons ouverts au droit des rangées
  for (const [a, b] of [[-4.5, -3.0], [-1.6, -1.2], [1.2, 1.6], [3.0, 4.5]] as const) fence(V(a, y, z0 - 0.1), V(b, y, z0 - 0.1))
  fence(V(x0 + 0.1, y, z0 - 0.1), V(x0 + 0.1, y, z1 + 0.1))
  fence(V(x1 - 0.1, y, z0 - 0.1), V(x1 - 0.1, y, z1 + 0.1))
  fence(V(-1.7, y, z1 + 0.1), V(x1 - 0.1, y, z1 + 0.1))
  for (const xs of [-3.4, -1.8]) rail(V(xs, PLATFORM_Y + 1.0, z1), V(xs, 1.0, z1 - steps * 0.32 - 0.3))
  it.push({ geo: place(box(1.0, 1.0, 0.45, 0.04), T(-0.2, PLATFORM_Y + 0.55, z1 + 0.5)), mat: "ANTHRACITE" })
  // cabine de pilotage au sol, en bout de quai côté proue, vitrage tourné vers le bateau
  it.push(...operatorCabin(6.4, -4.6, { w: 2.0, d: 2.2, h: 2.6 }))
  it.push({ geo: place(box(0.06, 1.0, 1.6, 0.02), T(5.37, 1.75, -4.6)), mat: "SUPPORT" })
  return it
}

/* ── Définition ─────────────────────────────────────────────────────── */

export const model: ModelDefinition = {
  code: "TYP-07",
  build() {
    const { benches, bars } = benchesAndBars()
    const pieces: PieceSpec[] = []

    // Bateau : barres de sécurité
    const barLib: Record<string, [string, [number, number, number]]> = {
      AV_BABORD: ["Barres de sécurité – proue, bâbord", [1.2, 3.2, -2.6]],
      AV_TRIBORD: ["Barres de sécurité – proue, tribord", [1.2, 3.2, 2.6]],
      AR_BABORD: ["Barres de sécurité – poupe, bâbord", [-1.2, 3.2, -2.6]],
      AR_TRIBORD: ["Barres de sécurité – poupe, tribord", [-1.2, 3.2, 2.6]],
    }
    for (const [k, [libelle, explode]] of Object.entries(barLib)) pieces.push({ name: pieceName("lap_bar", k), famille: "lap_bar", libelle, explode, items: bars.get(k)! })

    // Roulements : pivot (paliers sur portiques) + articulations bras / coque
    for (const s of [-1, 1]) {
      const m = levelMatrix(V(0, PIVOT_Y - 0.72, s * TOWER_Z_TOP))
      const items = pillowBearing(m, { h: 0.72, r: 0.42 })
      items.push({ geo: place(cylSide(0.36, 0.5, 20), T(0, PIVOT_Y, s * (TOWER_Z_TOP - 0.42))), mat: "PIECE_ACIER" })
      const side = s < 0 ? "BABORD" : "TRIBORD"
      pieces.push({ name: pieceName("bearings", `PIVOT_${side}`), famille: "bearings", libelle: `Palier de pivot principal – ${s < 0 ? "bâbord" : "tribord"}`, explode: [0, 1.0, s * 2.6], items })
      pieces.push({ name: pieceName("bearings", `BRAS_${side}`), famille: "bearings", libelle: `Articulations bras / coque – ${s < 0 ? "bâbord" : "tribord"}`, explode: [0, -0.6, s * 2.6], items: armJoints(s) })
    }

    // Frein de pivot (disque sur l'axe, côté tribord) + capteur d'angle
    const dz = TOWER_Z_TOP + 0.8
    const brakeM = T(0, PIVOT_Y, dz).multiply(new THREE.Matrix4().makeRotationZ(Math.PI))
    pieces.push({ name: pieceName("friction_brakes", "PIVOT"), famille: "friction_brakes", libelle: "Frein à disque du pivot", explode: [0, 0.4, 2.6], items: discBrake(brakeM, { radius: 0.95 }) })
    pieces.push({
      name: pieceName("sensors", "PIVOT"),
      famille: "sensors",
      libelle: "Codeur d'angle du pivot",
      explode: [0, 0.3, 4.6],
      items: [...sensorBox(T(0, PIVOT_Y, dz + 0.55), { size: 0.36 }), { geo: place(cylSide(0.12, 0.3, 12), T(0, PIVOT_Y, dz + 0.3)), mat: "PIECE_ACIER" }],
    })

    // Freins de quille
    BRAKES.forEach((xb, i) =>
      pieces.push({ name: pieceName("friction_brakes", `QUILLE_${i + 1}`), famille: "friction_brakes", libelle: `Freins de quille – ${xb < 0 ? "côté poupe" : "côté proue"}`, explode: [Math.sign(xb) * 1.4, -0.2, 2.6], items: keelBrake(xb) }),
    )

    // Unités d'entraînement : pneus, réducteurs, moteurs, vérins de pression
    UNITS.forEach((x0, i) => {
      const n = i + 1
      const u = driveUnit(x0)
      const lieu = x0 < 0 ? "côté poupe" : "côté proue"
      const sx = Math.sign(x0)
      pieces.push({ name: pieceName("wheels", `ENTR_${n}`), famille: "wheels", libelle: `Pneus d'entraînement de quille – ${lieu}`, explode: [sx * 0.6, -0.4, -2.4], items: tyres(x0) })
      pieces.push({ name: pieceName("gearbox", `ENTR_${n}`), famille: "gearbox", libelle: `Réducteur d'entraînement – ${lieu}`, explode: [sx * 0.4, 1.0, 2.4], items: u.gearbox })
      pieces.push({ name: pieceName("motor", `ENTR_${n}`), famille: "motor", libelle: `Moteur d'entraînement – ${lieu}`, explode: [sx * 0.4, 0.6, 3.8], items: u.motor })
      pieces.push({ name: pieceName("hydraulic_cylinder", `ENTR_${n}`), famille: "hydraulic_cylinder", libelle: `Vérin de pression des pneus – ${lieu}`, explode: [sx * 1.8, 0.4, 1.4], items: u.cylinder })
    })

    // Capteurs de position de quille
    pieces.push({
      name: pieceName("sensors", "QUILLE"),
      famille: "sensors",
      libelle: "Capteurs de position de quille",
      explode: [0, 0.4, 2.4],
      items: [-0.35, 0.35].flatMap((x) => sensorBox(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x, 0.92, 0.82), { size: 0.26 })),
    })

    const structure: GroupSpec[] = [
      { name: "S_COQUE", items: [...hullItems(), ...benches, ...mastItems()] },
      { name: "S_BRAS", items: armItems() },
      { name: "S_PORTIQUES", items: towerItems() },
      { name: "S_ENTRAINEMENT", items: driveStructure() },
      { name: "S_QUAI", items: platformItems() },
      { name: "S_SOL", items: [{ geo: place(box(16.5, 0.06, 19.5, 0.02), T(0, 0.03, -1.6)), mat: "BETON" }] },
    ]

    // LOD : coque simplifiée, portiques, axe, quai
    const lodHull = (() => {
      const secs = Array.from({ length: 9 }, (_, i) => {
        const x = -HALF_L + (2 * HALF_L * i) / 8
        const w = Math.max(0.5, wGun(x)), yk = yKeel(x), yg = yGun(x)
        return [V(x, yg, -w), V(x, yk, -wKeel(x)), V(x, yk, wKeel(x)), V(x, yg, w)]
      })
      return place(loft(secs), SHIP)
    })()
    const lod: Item[] = [
      { geo: lodHull, mat: "CAISSE" },
      { geo: cylBetween(sv(0, -11.5, 0), sv(0, -3.6, 0), 0.2, 5), mat: "ANTHRACITE" },
      { geo: place(cylSide(0.3, TOWER_Z_TOP * 2 + 1, 6), T(0, PIVOT_Y, 0)), mat: "RAIL" },
      { geo: place(box(9.2, PLATFORM_Y, 3.6, 0), T(0, PLATFORM_Y / 2, -4.8)), mat: "BETON" },
    ]
    for (const s of [-1, 1]) {
      for (const sx of [-1, 1]) lod.push({ geo: cylBetween(V(sx * TOWER_X_BASE, 0, s * TOWER_Z_BASE), V(sx * 0.55, PIVOT_Y - 0.9, s * TOWER_Z_TOP), 0.36, 5), mat: "SUPPORT" })
      for (const x of [-5.2, 0, 5.2]) lod.push({ geo: cylBetween(sv(0, 0, s * HUB_Z), armFoot(x, s).applyMatrix4(SHIP), 0.2, 5), mat: "RAIL" })
    }

    return {
      structure,
      pieces,
      cameras: [
        { name: "CAM_GLOBAL", position: [-14, 10.5, 29], target: [2, 6.8, 0] },
        { name: "CAM_PIVOT", position: [-4.5, 17.5, 10.5], target: [0, 13.6, 3] },
        { name: "CAM_ENTRAINEMENT", position: [-4.6, 3.0, 7.6], target: [0.3, 0.7, 0.4] },
      ],
      lod,
    }
  },
}
