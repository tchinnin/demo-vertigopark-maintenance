/**
 * TYP-15 « Kamikaze ».
 * Double portique en A (≈ 18 m) portant un moyeu horizontal (axe z) ; deux bras contrarotatifs de ≈ 20 m,
 * un de chaque côté du portique, chacun avec une nacelle-cage de 10 places (2 rangées, harnais + barres)
 * à un bout et un contrepoids à l'autre. Pose : bras avant incliné vers le bas à gauche, bras arrière
 * en haut à droite. Quais d'embarquement relevables (vérins), escaliers, garde-corps, cabine de pilotage.
 */
import * as THREE from "three"
import { box, cylBetween, cylSide, cylUp, local, place } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import type { MatKey } from "../core/materials.ts"
import { pieceName, r3, type ModelDefinition, type PieceSpec, type Vec3 } from "../core/model.ts"
import { gearbox, hydraulicCylinder, levelMatrix, motor, sensorBox } from "../kit/mechanical.ts"
import { lapBars, restraintJacks, seats, shoulderHarness } from "../kit/vehicle.ts"
import { operatorCabin } from "../kit/site.ts"

const DEG = Math.PI / 180
const HUB = new THREE.Vector3(0, 17, 0)
const SLAB_Y = 0.3
const A_Z_TOP = 1.3 // plan des portiques au sommet
const A_Z_FOOT = 1.6 // et au pied
const FOOT_X = 7
const APEX_Y = 15.9
const APEX_X = 0.9
const ARM_Z = 2.6 // plan des bras
const ARM_REACH = 13 // moyeu → point d'attache de la nacelle
const CW_REACH = 6.2 // moyeu → contrepoids
const CAGE_H = 2.6
const CAGE_D = 2.4 // profondeur (sens de la marche, vers l'extérieur)
const CAGE_W = 3.9
const GZ = ARM_Z + 0.75 + CAGE_D / 2 // z du centre des nacelles
const DECK_Y = 2.55
const ROWS: { x: number; floorY: number }[] = [
  { x: 0.35, floorY: 0.16 },
  { x: -0.65, floorY: 0.66 },
]
const SEATS_Z = [-1.4, -0.7, 0, 0.7, 1.4]

/** Bras 1 (avant, z +) et bras 2 (arrière, z −) : angle de la nacelle autour du moyeu (0 = +x). */
const ARMS = [
  { n: 1, side: 1, theta: 215 },
  { n: 2, side: -1, theta: 50 },
] as const

const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)
const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const radDir = (deg: number) => V(Math.cos(deg * DEG), Math.sin(deg * DEG), 0)
const basis = (t: THREE.Vector3, u: THREE.Vector3, p: THREE.Vector3) => new THREE.Matrix4().makeBasis(t, u, new THREE.Vector3().crossVectors(t, u)).setPosition(p)

/** Repère du bras : avant = vers la nacelle, haut = perpendiculaire dans le plan, côté = +z ; origine au moyeu. */
const armFrame = (theta: number, side: number) => basis(radDir(theta), radDir(theta + 90), HUB.clone().setZ(side * ARM_Z))
/** Repère de la nacelle : avant = vers l'extérieur (±z), haut = vers le moyeu ; origine au centre du plancher. */
function cageFrame(theta: number, side: number): THREE.Matrix4 {
  const d = radDir(theta)
  const p = HUB.clone().addScaledVector(d, ARM_REACH + CAGE_H / 2).setZ(side * GZ)
  return basis(V(0, 0, side), d.clone().negate(), p)
}
/** Point d'un pied de portique à la hauteur y (sx, sz = ±1). */
function legAt(sx: number, sz: number, y: number): THREE.Vector3 {
  const k = (y - SLAB_Y) / (APEX_Y - SLAB_Y)
  return V(sx * (FOOT_X + (APEX_X - FOOT_X) * k), y, sz * (A_Z_FOOT + (A_Z_TOP - A_Z_FOOT) * k))
}
const add = (...vs: THREE.Vector3[]) => vs.reduce((a, v) => a.add(v), V(0, 0, 0))

/* ── Structure ─────────────────────────────────────────────────────── */

function frames(): Item[] {
  const it: Item[] = []
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      it.push({ geo: cylBetween(legAt(sx, sz, SLAB_Y), legAt(sx, sz, APEX_Y + 0.1), 0.38, 16), mat: "ACIER" })
      const f = legAt(sx, sz, SLAB_Y)
      it.push({ geo: place(box(1.6, 0.6, 1.6, 0.06), T(f.x, SLAB_Y + 0.3, f.z)), mat: "BETON" })
    }
    // traverse et selle du sommet
    it.push({ geo: cylBetween(legAt(-1, sz, 6.5), legAt(1, sz, 6.5), 0.22, 12), mat: "SUPPORT" })
    it.push({ geo: place(box(2.4, 0.6, 0.9, 0.06), T(0, APEX_Y + 0.1, sz * A_Z_TOP)), mat: "ANTHRACITE" })
  }
  // contreventement entre les deux portiques
  for (const sx of [-1, 1])
    for (const [y0, y1] of [[1.2, 8], [8, 14]] as const) {
      it.push({ geo: cylBetween(legAt(sx, 1, y0), legAt(sx, -1, y1), 0.12, 8), mat: "SUPPORT" })
      it.push({ geo: cylBetween(legAt(sx, -1, y0), legAt(sx, 1, y1), 0.12, 8), mat: "SUPPORT" })
    }
  // axe du moyeu
  it.push({ geo: place(cylSide(0.34, 2 * ARM_Z + 0.7, 20), T(HUB.x, HUB.y, 0)), mat: "ACIER" })
  // consoles des groupes d'entraînement
  for (const sz of [-1, 1]) {
    const p = V(-1.95, 14.85, sz * 1.8)
    it.push({ geo: place(box(1.8, 0.12, 1.2, 0.03), T(p.x, p.y - 0.06, p.z)), mat: "ANTHRACITE" })
    it.push({ geo: cylBetween(V(-2.7, p.y - 0.1, p.z), legAt(-1, sz, 10.5), 0.08, 8), mat: "SUPPORT" })
  }
  return it
}

function arm(theta: number, side: number): Item[] {
  const m = armFrame(theta, side)
  const P = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z).applyMatrix4(m)
  const it: Item[] = [
    { geo: place(cylSide(1.35, 0.32, 36), m), mat: "ANTHRACITE" },
    { geo: place(cylSide(0.55, 0.5, 20), at(m, local(0, 0, side * 0.3))), mat: "ACIER" },
  ]
  // treillis : 2 membrures + diagonales, côté nacelle ; poutre pleine côté contrepoids
  const L = ARM_REACH - 0.6
  const hw = (x: number) => 1.05 + (0.38 - 1.05) * (x / L)
  for (const s of [-1, 1]) it.push({ geo: cylBetween(P(0.6, s * 1.05), P(L, s * 0.38), 0.15, 10), mat: "RAIL" })
  const N = 8
  for (let i = 0; i < N; i++) {
    const x0 = 0.6 + ((L - 0.6) * i) / N, x1 = 0.6 + ((L - 0.6) * (i + 1)) / N
    const s = i % 2 ? 1 : -1
    it.push({ geo: cylBetween(P(x0, s * hw(x0)), P(x1, -s * hw(x1)), 0.07, 8), mat: "SUPPORT" })
  }
  it.push({ geo: place(box(1.2, 1.0, 0.5, 0.06), at(m, local(L + 0.3))), mat: "ANTHRACITE" })
  it.push({ geo: place(box(CW_REACH - 0.6, 1.0, 0.5, 0.06), at(m, local(-(CW_REACH - 0.6) / 2 - 0.5))), mat: "RAIL" })
  // contrepoids
  it.push({ geo: place(box(2.0, 2.4, 1.1, 0.2), at(m, local(-CW_REACH))), mat: "ANTHRACITE" })
  it.push({ geo: place(box(1.6, 2.0, 1.2, 0.15), at(m, local(-CW_REACH - 0.15))), mat: "TOIT" })
  return it
}

function cage(theta: number, side: number): Item[] {
  const m = cageFrame(theta, side)
  const B = (lx: number, ly: number, lz: number, x: number, y: number, z: number, mat: MatKey, r = 0.04): Item => ({ geo: place(box(lx, ly, lz, r), at(m, local(x, y, z))), mat })
  const it: Item[] = [
    B(CAGE_D + 0.1, 0.18, CAGE_W, 0, 0.09, 0, "CAISSE", 0.06),
    B(CAGE_D + 0.1, 0.22, CAGE_W, 0, CAGE_H, 0, "CAISSE", 0.08),
    B(0.14, CAGE_H, CAGE_W, -CAGE_D / 2, CAGE_H / 2, 0, "CAISSE"),
    B(1.0, 0.5, CAGE_W - 0.3, -0.65, 0.42, 0, "ANTHRACITE"),
  ]
  for (const s of [-1, 1]) {
    it.push(B(CAGE_D, 1.1, 0.1, 0, 0.6, s * (CAGE_W / 2), "CAISSE"))
    it.push(B(0.12, CAGE_H, 0.12, CAGE_D / 2, CAGE_H / 2, s * (CAGE_W / 2), "CAISSE"))
    it.push(B(CAGE_D, 0.1, 0.1, 0, 1.9, s * (CAGE_W / 2), "CAISSE"))
  }
  // grille avant
  for (let i = 0; i < 9; i++) it.push({ geo: place(cylUp(0.035, CAGE_H, 6), at(m, local(CAGE_D / 2, CAGE_H / 2, -1.8 + i * 0.45))), mat: "ACIER" })
  for (const y of [1.15, 1.95]) it.push({ geo: place(cylSide(0.04, CAGE_W, 6), at(m, local(CAGE_D / 2, y))), mat: "ACIER" })
  for (const r of ROWS) it.push(...seats(m, [r.x], SEATS_Z, { floorY: r.floorY }))
  // ferrure d'attache au bras
  it.push(B(0.12, 1.3, 1.3, -CAGE_D / 2 - 0.13, CAGE_H / 2, 0, "ANTHRACITE"))
  return it
}

function railing(a: THREE.Vector3, b: THREE.Vector3, h = 1.05, step = 1.5): Item[] {
  const it: Item[] = []
  const n = Math.max(1, Math.round(a.distanceTo(b) / step))
  for (let i = 0; i <= n; i++) {
    const p = a.clone().lerp(b, i / n)
    it.push({ geo: place(cylUp(0.045, h, 6), T(p.x, p.y + h / 2, p.z)), mat: "SUPPORT" })
  }
  it.push({ geo: cylBetween(a.clone().setY(a.y + h), b.clone().setY(b.y + h), 0.045, 6), mat: "SUPPORT" })
  it.push({ geo: cylBetween(a.clone().setY(a.y + h * 0.5), b.clone().setY(b.y + h * 0.5), 0.03, 6), mat: "SUPPORT" })
  return it
}

const DECK_X = 2.7
const DECK_Z0 = 2.95
const DECK_Z1 = 6.7

function site(): Item[] {
  const it: Item[] = [{ geo: place(box(23, SLAB_Y, 21, 0.1), T(0, SLAB_Y / 2, 0)), mat: "BETON" }]
  for (const s of [-1, 1]) {
    const zc = s * (DECK_Z0 + DECK_Z1) / 2
    it.push({ geo: place(box(2 * DECK_X, 0.25, DECK_Z1 - DECK_Z0, 0.05), T(0, DECK_Y - 0.125, zc)), mat: "BETON" })
    // poteaux de guidage
    for (const x of [-DECK_X + 0.4, DECK_X - 0.4]) it.push({ geo: place(box(0.3, DECK_Y - SLAB_Y - 0.25, 0.3, 0.03), T(x, (DECK_Y + SLAB_Y - 0.25) / 2, zc)), mat: "SUPPORT" })
    // garde-corps du quai (côté extérieur + côté opposé à l'escalier)
    it.push(...railing(V(-DECK_X + 0.1, DECK_Y, s * (DECK_Z1 - 0.1)), V(DECK_X - 0.1, DECK_Y, s * (DECK_Z1 - 0.1))))
    it.push(...railing(V(s * (DECK_X - 0.1), DECK_Y, s * (DECK_Z0 + 0.3)), V(s * (DECK_X - 0.1), DECK_Y, s * (DECK_Z1 - 0.1))))
    // escalier (vers −x pour le quai avant, +x pour le quai arrière)
    const steps = 7
    for (let i = 0; i < steps; i++) {
      const h = (DECK_Y - SLAB_Y) * (1 - (i + 1) / (steps + 1))
      const x = -s * (DECK_X + 0.2 + i * 0.32)
      it.push({ geo: place(box(0.32, h, 1.6, 0.02), T(x, SLAB_Y + h / 2, s * (DECK_Z0 + DECK_Z1) / 2 + s * 0.6)), mat: "BETON" })
    }
  }
  // clôture périphérique (ouverture côté +z, à gauche)
  const X = 11, Z = 10
  const fence: [THREE.Vector3, THREE.Vector3][] = [
    [V(-X, SLAB_Y, -Z), V(X, SLAB_Y, -Z)],
    [V(X, SLAB_Y, -Z), V(X, SLAB_Y, Z)],
    [V(X, SLAB_Y, Z), V(-4, SLAB_Y, Z)],
    [V(-7.5, SLAB_Y, Z), V(-X, SLAB_Y, Z)],
    [V(-X, SLAB_Y, Z), V(-X, SLAB_Y, -Z)],
  ]
  for (const [a, b] of fence) it.push(...railing(a, b, 1.1, 1.8))
  it.push(...operatorCabin(-8.3, 6.6, { rotY: 0.6 }).map((i) => ({ ...i, geo: i.geo.translate(0, SLAB_Y, 0) })))
  const cm = new THREE.Matrix4().makeRotationY(0.6).setPosition(-8.3, SLAB_Y, 6.6)
  it.push({ geo: place(box(2.0, 0.9, 0.06, 0.02), at(cm, T(0, 1.75, 1.02))), mat: "RAIL" })
  return it
}

/* ── Pièces ────────────────────────────────────────────────────────── */

function hubBearing(sz: number): Item[] {
  const m = T(HUB.x, HUB.y, sz * A_Z_TOP)
  const it: Item[] = [
    { geo: place(cylSide(0.78, 0.7, 32), m), mat: "PIECE_CLAIR" },
    { geo: place(box(1.9, 0.5, 0.8, 0.05), at(m, local(0, -0.55))), mat: "PIECE_ACIER" },
  ]
  for (const z of [-0.38, 0.38]) it.push({ geo: place(cylSide(0.9, 0.08, 32), at(m, local(0, 0, z))), mat: "PIECE_ACIER" })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    it.push({ geo: place(cylSide(0.07, 0.86, 8), at(m, local(0.7 * Math.cos(a), 0.7 * Math.sin(a)))), mat: "PIECE_ACIER" })
  }
  return it
}

function hubBrake(sz: number): Item[] {
  const m = T(HUB.x, HUB.y, sz * 1.98)
  const it: Item[] = [{ geo: place(cylSide(1.2, 0.07, 48), m), mat: "PIECE_CLAIR" }, { geo: place(cylSide(0.5, 0.16, 20), m), mat: "PIECE_ACIER" }]
  for (const a of [-55, -125]) {
    const c = at(m, local(1.02 * Math.cos(a * DEG), 1.02 * Math.sin(a * DEG), 0, 0, 0, (a + 90) * DEG))
    it.push({ geo: place(box(0.42, 0.34, 0.34, 0.04), c), mat: "PIECE_ACIER" })
    for (const s of [-1, 1]) it.push({ geo: place(cylSide(0.09, 0.12, 12), at(c, local(0, 0, s * 0.22))), mat: "PIECE_SOMBRE" })
  }
  return it
}

export const model: ModelDefinition = {
  code: "TYP-15",
  build() {
    const pieces: PieceSpec[] = []
    const structure: GroupSpec[] = [{ name: "S_PORTIQUE", items: frames() }, { name: "S_QUAIS", items: site() }]
    const p = (famille: PieceSpec["famille"], suffix: string, libelle: string, explode: Vec3, items: Item[]) => pieces.push({ name: pieceName(famille, suffix), famille, libelle, explode, items })

    for (const { n, side, theta } of ARMS) {
      const N = `N${n}`
      const gm = cageFrame(theta, side)
      const d = radDir(theta)
      const t = V(0, 0, side)
      structure.push({ name: `S_BRAS_${n}`, items: arm(theta, side) }, { name: `S_NACELLE_${n}`, items: cage(theta, side) })
      const lbl = n === 1 ? "nacelle 1 (avant)" : "nacelle 2 (arrière)"

      // retenues : harnais, barres, vérins de verrouillage (+ joints)
      const harness: Item[] = [], bars: Item[] = [], jacks: Item[] = [], seals: Item[] = []
      for (const r of ROWS) {
        harness.push(...shoulderHarness(gm, [r.x], SEATS_Z, { floorY: r.floorY }))
        bars.push(...lapBars(gm, [r.x], 3.3, { floorY: r.floorY }))
        const j = restraintJacks(gm, [r.x], CAGE_W / 2 + 0.13, { floorY: r.floorY })
        jacks.push(...j.body)
        seals.push(...j.seals)
      }
      p("harness", N, `Harnais d'épaules – ${lbl}`, r3(add(t.clone().multiplyScalar(3.4), V(0, 1.2, 0))), harness)
      p("lap_bar", N, `Barres ventrales – ${lbl}`, r3(add(t.clone().multiplyScalar(5.2), V(0, -0.6, 0))), bars)
      p("hydraulic_cylinder", `VERROU_${N}`, `Vérins de verrouillage des retenues – ${lbl}`, r3(add(d.clone().multiplyScalar(2.2), t.clone().multiplyScalar(1.2))), jacks)
      p("seals", `VERROU_${N}`, `Joints des vérins de verrouillage – ${lbl}`, r3(add(d.clone().multiplyScalar(3.6), t.clone().multiplyScalar(2.4))), seals)
      // capteurs de nacelle (verrouillage des retenues)
      const sens: Item[] = []
      for (const z of [-1, 1]) sens.push(...sensorBox(at(gm, local(0.75, 2.05, z * (CAGE_W / 2 + 0.16))), { size: 0.3 }))
      sens.push(...sensorBox(at(gm, local(0.4, CAGE_H + 0.27, 0)), { size: 0.32 }))
      p("sensors", N, `Capteurs de verrouillage – ${lbl}`, r3(add(d.clone().multiplyScalar(-2.2), t.clone().multiplyScalar(1.6))), sens)
      // pivot nacelle / bras
      const pv = HUB.clone().addScaledVector(d, ARM_REACH).setZ(side * (ARM_Z + 0.45))
      const pm = basis(d, radDir(theta + 90), pv)
      const pivot: Item[] = [
        { geo: place(cylSide(0.7, 0.42, 32), pm), mat: "PIECE_CLAIR" },
        { geo: place(cylSide(0.84, 0.08, 32), at(pm, local(0, 0, -side * 0.2))), mat: "PIECE_ACIER" },
      ]
      for (let i = 0; i < 6; i++) pivot.push({ geo: place(cylSide(0.06, 0.5, 8), at(pm, local(0.56 * Math.cos(i * 1.047), 0.56 * Math.sin(i * 1.047)))), mat: "PIECE_ACIER" })
      p("bearings", `PIVOT_${N}`, `Roulement de pivot – ${lbl}`, r3(add(d.clone().multiplyScalar(-1.2), V(0, 1.6, side * 1.2))), pivot)
      // moyeu : roulement principal, frein, entraînement
      p("bearings", `MOYEU_${N}`, `Roulement principal du moyeu – bras ${n}`, [side * -0.6, 3.2, side * 0.4], hubBearing(side))
      p("friction_brakes", N, `Frein à disque du moyeu – bras ${n}`, [-side * 2.6, 0.8, side * 1.4], hubBrake(side))
      const lm = levelMatrix(V(0, 14.85, side * 1.85))
      p("motor", `BRAS_${n}`, `Moteur d'entraînement – bras ${n}`, [-2.4, -0.4, side * 1.6], motor(at(lm, local(-2.45)), { radius: 0.32, length: 0.8 }))
      p("gearbox", `BRAS_${n}`, `Réducteur d'entraînement – bras ${n}`, [-1.2, -1.8, side * 2.2], gearbox(at(lm, local(-1.5)), { size: 0.72 }))
      // quai relevable : vérins + joints
      const qj: Item[] = [], qs: Item[] = []
      const zc = side * (DECK_Z0 + DECK_Z1) / 2
      for (const x of [-1.5, 1.5])
        for (const dz of [-1.1, 1.1]) {
          const c = hydraulicCylinder(V(x, SLAB_Y, zc + dz), V(x, DECK_Y - 0.25, zc + dz), { radius: 0.17, bodyRatio: 0.5 })
          qj.push(...c.body)
          qs.push(...c.seals)
        }
      const q = n === 1 ? "quai avant" : "quai arrière"
      p("hydraulic_cylinder", `QUAI_${N}`, `Vérins de levage – ${q}`, [0, -0.2, side * 4.6], qj)
      p("seals", `QUAI_${N}`, `Joints des vérins de levage – ${q}`, [side * 1.2, 0.6, side * 6.4], qs)
    }

    // capteurs du moyeu (codeurs) et joints de l'axe
    const sm: Item[] = []
    for (const sz of [-1, 1]) sm.push(...sensorBox(T(0.95, HUB.y + 0.55, sz * A_Z_TOP).multiply(local(0, 0, 0, 0, 0, -0.6)), { size: 0.3 }))
    p("sensors", "MOYEU", "Codeurs de position du moyeu", [1.4, 2.8, 0], sm)
    const hs: Item[] = []
    for (const z of [-1.72, -0.88, 0.88, 1.72]) hs.push({ geo: place(new THREE.TorusGeometry(0.42, 0.075, 8, 28), T(HUB.x, HUB.y, z)), mat: "PIECE_SOMBRE" })
    p("seals", "MOYEU", "Joints de l'axe du moyeu", [0, 4.6, 0], hs)

    const lod: Item[] = [{ geo: place(new THREE.BoxGeometry(23, SLAB_Y, 21), T(0, SLAB_Y / 2, 0)), mat: "BETON" }]
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) lod.push({ geo: cylBetween(legAt(sx, sz, SLAB_Y), legAt(sx, sz, APEX_Y), 0.38, 5), mat: "ACIER" })
    for (const { side, theta } of ARMS) {
      const m = armFrame(theta, side)
      lod.push({ geo: place(new THREE.BoxGeometry(ARM_REACH + CW_REACH, 1.2, 0.5), at(m, local((ARM_REACH - CW_REACH) / 2))), mat: "RAIL" })
      lod.push({ geo: place(new THREE.BoxGeometry(2, 2.4, 1.1), at(m, local(-CW_REACH))), mat: "ANTHRACITE" })
      lod.push({ geo: place(new THREE.BoxGeometry(CAGE_D, CAGE_H, CAGE_W), at(cageFrame(theta, side), local(0, CAGE_H / 2))), mat: "CAISSE" })
      lod.push({ geo: place(new THREE.BoxGeometry(2 * DECK_X, DECK_Y, DECK_Z1 - DECK_Z0), T(0, DECK_Y / 2, side * (DECK_Z0 + DECK_Z1) / 2)), mat: "BETON" })
    }

    const g1 = HUB.clone().addScaledVector(radDir(ARMS[0].theta), ARM_REACH).setZ(GZ)
    const g2 = HUB.clone().addScaledVector(radDir(ARMS[1].theta), ARM_REACH).setZ(-GZ)
    return {
      structure,
      pieces,
      cameras: [
        { name: "CAM_GLOBAL", position: [-39, 29, 51], target: [-0.5, 14.5, 0] },
        { name: "CAM_MOYEU", position: [-8, 20.5, 9], target: [-0.6, 16.2, 1.2] },
        { name: "CAM_NACELLE", position: r3(g1.clone().add(V(-2.5, 3, 10))), target: r3(g1) },
        { name: "CAM_PIVOT", position: r3(g1.clone().add(V(-3.6, 3.2, -8.5))), target: r3(g1.clone().setZ(ARM_Z + 0.45)) },
        { name: "CAM_NACELLE_AR", position: r3(g2.clone().add(V(1.5, 1.5, -10.5))), target: r3(g2) },
      ],
      lod,
    }
  },
}
