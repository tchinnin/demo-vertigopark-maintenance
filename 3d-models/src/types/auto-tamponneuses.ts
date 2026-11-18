/**
 * TYP-12 « Auto-tamponneuses ».
 * Pavillon ≈ 26 × 16 m : socle béton, plancher en tôle d'acier, muret pare-chocs en caoutchouc, poteaux fins
 * portant la grille électrifiée du plafond (treillis de barres), charpente haute avec toiture sur le seul versant
 * arrière (le plancher reste visible en vue 3/4). Armoire électrique (avant gauche) et caisse (avant droite) sur le parvis, 12 voitures
 * dispersées sur la piste, chacune avec son mât et son frotteur à ressort contre la grille.
 */
import * as THREE from "three"
import { box, cylBetween, cylSide, cylUp, local, place, tubeThrough } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import { pieceName, type ModelDefinition, type PieceSpec } from "../core/model.ts"
import { motor, sensorBox } from "../kit/mechanical.ts"

const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)
const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const two = (n: number) => String(n).padStart(2, "0")

/* ── Dimensions ─────────────────────────────────────────────────────── */

const PLINTH_Y = 0.35
const FLOOR_Y = PLINTH_Y + 0.06
/** Piste (intérieur du muret). */
const FX0 = -12, FX1 = 12, FZ0 = -7.2, FZ1 = 5.4
const GRID_Y = 4.4
const EAVE_Y = 5.4
const RIDGE_Y = 7.3
const COL_XS = [-12.6, -8.4, -4.2, 0, 4.2, 8.4, 12.6]
const COL_Z0 = -7.7, COL_Z1 = 5.9
const RIDGE_Z = (COL_Z0 + COL_Z1) / 2
/** Ouvertures du muret côté parvis. */
const GATES = [-6.5, 6.5]
const GATE_W = 1.5
/** Armoire électrique (parvis avant gauche). */
const CAB_X = -10.6

/* ── Pavillon ───────────────────────────────────────────────────────── */

function pavilion(): GroupSpec[] {
  const base: Item[] = [], wall: Item[] = [], frame: Item[] = [], grid: Item[] = [], roof: Item[] = [], booth: Item[] = []
  // socle, marche, plancher
  base.push({ geo: place(box(26.4, PLINTH_Y, 16.2, 0.06), T(0, PLINTH_Y / 2, -0.1)), mat: "BETON" })
  base.push({ geo: place(box(26.8, 0.17, 0.5, 0.03), T(0, 0.085, 8.2)), mat: "BETON" })
  base.push({ geo: place(box(FX1 - FX0 + 0.5, 0.06, FZ1 - FZ0 + 0.5, 0.02), T(0, PLINTH_Y + 0.03, (FZ0 + FZ1) / 2)), mat: "ACIER" })
  // joints de tôle (lignes du plancher)
  for (let x = FX0 + 3; x < FX1; x += 3) base.push({ geo: place(box(0.04, 0.01, FZ1 - FZ0, 0), T(x, FLOOR_Y + 0.005, (FZ0 + FZ1) / 2)), mat: "SUPPORT" })

  // muret pare-chocs : âme + boudin caoutchouc côté piste
  const seg = (x0: number, z0: number, x1: number, z1: number, inward: THREE.Vector3) => {
    const a = V(x0, 0, z0), b = V(x1, 0, z1)
    const len = a.distanceTo(b)
    const mid = a.clone().add(b).multiplyScalar(0.5)
    const ang = Math.atan2(-(z1 - z0), x1 - x0)
    const m = new THREE.Matrix4().makeRotationY(ang).setPosition(mid.x, FLOOR_Y, mid.z)
    wall.push({ geo: place(box(len, 0.62, 0.22, 0.04), at(m, local(0, 0.31))), mat: "ANTHRACITE" })
    const roll = new THREE.Matrix4().makeRotationY(ang).setPosition(mid.x + inward.x * 0.2, FLOOR_Y + 0.36, mid.z + inward.z * 0.2)
    wall.push({ geo: place(new THREE.CylinderGeometry(0.17, 0.17, len, 12).rotateZ(Math.PI / 2), roll), mat: "SIEGE" })
  }
  const H = 0.11
  seg(FX0 - H, FZ0 - H, FX1 + H, FZ0 - H, V(0, 0, 1))
  seg(FX0 - H, FZ0 - H, FX0 - H, FZ1 + H, V(1, 0, 0))
  seg(FX1 + H, FZ0 - H, FX1 + H, FZ1 + H, V(-1, 0, 0))
  const fr = [FX0 - H, ...GATES.flatMap((g) => [g - GATE_W / 2, g + GATE_W / 2]), FX1 + H]
  for (let i = 0; i < fr.length; i += 2) seg(fr[i]!, FZ1 + H, fr[i + 1]!, FZ1 + H, V(0, 0, -1))

  // poteaux, poutres de rive
  for (const x of COL_XS)
    for (const z of [COL_Z0, COL_Z1]) {
      frame.push({ geo: place(cylUp(0.13, EAVE_Y - PLINTH_Y, 12), T(x, (EAVE_Y + PLINTH_Y) / 2, z)), mat: "SUPPORT" })
      frame.push({ geo: place(box(0.45, 0.1, 0.45, 0.02), T(x, PLINTH_Y + 0.05, z)), mat: "SUPPORT" })
    }
  for (const z of [COL_Z0, COL_Z1]) frame.push({ geo: place(box(25.5, 0.28, 0.2, 0.03), T(0, EAVE_Y, z)), mat: "SUPPORT" })
  // fermes (arbalétriers + entrait + poinçon) à chaque file de poteaux
  for (const x of COL_XS) {
    const e0 = V(x, EAVE_Y, COL_Z0), e1 = V(x, EAVE_Y, COL_Z1), top = V(x, RIDGE_Y, RIDGE_Z)
    frame.push({ geo: cylBetween(e0, top, 0.09, 8), mat: "SUPPORT" })
    frame.push({ geo: cylBetween(e1, top, 0.09, 8), mat: "SUPPORT" })
    frame.push({ geo: cylBetween(e0, e1, 0.07, 8), mat: "SUPPORT" })
    frame.push({ geo: cylBetween(V(x, EAVE_Y, RIDGE_Z), top, 0.06, 8), mat: "SUPPORT" })
    for (const k of [0.5]) {
      frame.push({ geo: cylBetween(e0.clone().lerp(top, k), V(x, EAVE_Y, RIDGE_Z), 0.045, 6), mat: "SUPPORT" })
      frame.push({ geo: cylBetween(e1.clone().lerp(top, k), V(x, EAVE_Y, RIDGE_Z), 0.045, 6), mat: "SUPPORT" })
    }
  }
  // pannes (faîtage + versant avant ajouré) et couverture du versant arrière
  for (const k of [1, 0.66, 0.33]) {
    const z = COL_Z1 + (RIDGE_Z - COL_Z1) * k, y = EAVE_Y + (RIDGE_Y - EAVE_Y) * k
    frame.push({ geo: place(box(25.6, 0.14, 0.14, 0.02), T(0, y + 0.08, z)), mat: "SUPPORT" })
  }
  const slope = Math.atan2(RIDGE_Y - EAVE_Y, RIDGE_Z - COL_Z0)
  const backLen = Math.hypot(RIDGE_Y - EAVE_Y, RIDGE_Z - COL_Z0) + 0.6
  roof.push({ geo: place(box(26.6, 0.14, backLen, 0.04), new THREE.Matrix4().makeRotationX(-slope).setPosition(0, (EAVE_Y + RIDGE_Y) / 2 + 0.17, (COL_Z0 + RIDGE_Z) / 2 - 0.25)), mat: "TOIT" })
  // bandeau d'avant-toit (versant avant) : simple rive pour garder le plancher visible
  roof.push({ geo: place(box(26.6, 0.4, 0.16, 0.03), T(0, EAVE_Y + 0.3, COL_Z1 + 0.15)), mat: "TOIT" })

  // grille électrifiée : cadre + treillis + suspentes
  const gx = FX1 - FX0, gz = FZ1 - FZ0, gcz = (FZ0 + FZ1) / 2
  grid.push({ geo: place(box(gx + 0.2, 0.1, 0.1, 0), T(0, GRID_Y, FZ0)), mat: "ACIER" })
  grid.push({ geo: place(box(gx + 0.2, 0.1, 0.1, 0), T(0, GRID_Y, FZ1)), mat: "ACIER" })
  grid.push({ geo: place(box(0.1, 0.1, gz, 0), T(FX0, GRID_Y, gcz)), mat: "ACIER" })
  grid.push({ geo: place(box(0.1, 0.1, gz, 0), T(FX1, GRID_Y, gcz)), mat: "ACIER" })
  for (let z = FZ0 + 0.8; z < FZ1 - 0.1; z += 0.8) grid.push({ geo: place(box(gx, 0.035, 0.035, 0), T(0, GRID_Y, z)), mat: "RAIL" })
  for (let x = FX0 + 0.8; x < FX1 - 0.1; x += 0.8) grid.push({ geo: place(box(0.035, 0.035, gz, 0), T(x, GRID_Y - 0.03, gcz)), mat: "RAIL" })
  for (const x of COL_XS.slice(1, -1))
    for (const z of [FZ0, gcz, FZ1]) {
      grid.push({ geo: cylBetween(V(x, GRID_Y, z), V(x, EAVE_Y, z), 0.025, 6), mat: "ACIER" })
      grid.push({ geo: place(cylUp(0.06, 0.16, 10), T(x, GRID_Y + 0.12, z)), mat: "ANTHRACITE" }) // isolateur
    }
  for (const z of [COL_Z0, COL_Z1]) for (const x of [FX0, FX1]) grid.push({ geo: cylBetween(V(x, GRID_Y, z === COL_Z0 ? FZ0 : FZ1), V(x + Math.sign(x) * 0.6, EAVE_Y, z), 0.03, 6), mat: "ACIER" })

  // caisse (avant droite) + armoire électrique (avant gauche) sur le parvis
  const bx = 10.4, bz = 6.9
  booth.push({ geo: place(box(2.4, 2.3, 1.7, 0.1), T(bx, PLINTH_Y + 1.15, bz)), mat: "ANTHRACITE" })
  booth.push({ geo: place(box(2.0, 0.8, 0.06, 0.02), T(bx, PLINTH_Y + 1.55, bz + 0.86)), mat: "RAIL" })
  booth.push({ geo: place(box(0.06, 0.8, 1.2, 0.02), T(bx - 1.21, PLINTH_Y + 1.55, bz)), mat: "RAIL" })
  booth.push({ geo: place(box(2.3, 0.08, 0.4, 0.02), T(bx, PLINTH_Y + 1.1, bz + 1.0)), mat: "ACIER" })
  booth.push({ geo: place(box(2.9, 0.16, 2.2, 0.05), T(bx, PLINTH_Y + 2.38, bz + 0.1)), mat: "TOIT" })
  booth.push({ geo: place(box(1.4, 1.7, 0.55, 0.05), T(CAB_X, PLINTH_Y + 0.85, 7.1)), mat: "ANTHRACITE" })
  // garde-corps du parvis entre les accès
  for (const [x0, x1] of [[-9.4, GATES[0]! - GATE_W / 2 - 0.2], [GATES[0]! + GATE_W / 2 + 0.2, GATES[1]! - GATE_W / 2 - 0.2], [GATES[1]! + GATE_W / 2 + 0.2, 8.8]] as [number, number][]) {
    booth.push({ geo: place(box(x1 - x0, 0.06, 0.06, 0), T((x0 + x1) / 2, PLINTH_Y + 1.0, 7.9)), mat: "SUPPORT" })
    for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 1.6))) booth.push({ geo: place(cylUp(0.035, 1.0, 6), T(x, PLINTH_Y + 0.5, 7.9)), mat: "SUPPORT" })
  }
  return [
    { name: "S_SOCLE", items: base },
    { name: "S_MURET", items: wall },
    { name: "S_CHARPENTE", items: frame },
    { name: "S_TOITURE", items: roof },
    { name: "S_GRILLE", items: grid },
    { name: "S_CAISSE", items: booth },
  ]
}

/* ── Voiture ────────────────────────────────────────────────────────── */

/** Boudin pare-chocs : tube le long d'une super-ellipse (demi-axes a × b), dans le plan du repère. */
function bumperRing(a: number, b: number, tube: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = []
  const n = 28
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2
    const c = Math.cos(t), s = Math.sin(t)
    pts.push(V(a * Math.sign(c) * Math.abs(c) ** 0.6, 0, b * Math.sign(s) * Math.abs(s) ** 0.6))
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, "centripetal"), 56, tube, 10, true)
}

const POLE = { x: -0.88, z: 0.28 }

interface CarParts {
  body: Item[]
  pole: Item[]
  wheels: Item[]
  motor: Item[]
  bearings: Item[]
  seals: Item[]
  collector: Item[]
}

/** Voiture dans le repère `m` (origine au sol du plancher, +x avant). */
function car(m: THREE.Matrix4): CarParts {
  const P = (g: THREE.BufferGeometry, l: THREE.Matrix4) => place(g, at(m, l))
  const body: Item[] = [], pole: Item[] = [], wheels: Item[] = [], bearings: Item[] = [], seals: Item[] = [], collector: Item[] = []
  body.push({ geo: P(box(2.3, 0.14, 1.0, 0.05), local(0, 0.39)), mat: "ANTHRACITE" })
  body.push({ geo: P(bumperRing(1.42, 0.92, 0.21), local(0, 0.46)), mat: "SIEGE" })
  for (const [x, z, lx, lz] of [[1.2, 0, 0.3, 0.2], [-1.2, 0, 0.3, 0.2], [0, 0.62, 0.2, 0.3], [0, -0.62, 0.2, 0.3]] as const) body.push({ geo: P(box(lx, 0.1, lz, 0), local(x, 0.43, z)), mat: "ANTHRACITE" })
  // caisse : baquet bas, capot avant galbé, dossier enveloppant
  body.push({ geo: P(box(1.75, 0.34, 1.12, 0.14), local(0.05, 0.62)), mat: "CAISSE" })
  body.push({ geo: P(box(0.72, 0.46, 1.1, 0.2), local(0.62, 0.86, 0, 0, 0, -0.25)), mat: "CAISSE" })
  body.push({ geo: P(box(0.22, 0.78, 1.14, 0.1), local(-0.62, 1.05, 0, 0, 0, 0.12)), mat: "CAISSE" })
  body.push({ geo: P(box(0.6, 0.12, 0.84, 0.05), local(-0.25, 0.84)), mat: "SIEGE" })
  body.push({ geo: P(box(0.12, 0.6, 0.84, 0.05), local(-0.5, 1.12, 0, 0, 0, 0.12)), mat: "SIEGE" })
  // volant
  body.push({ geo: P(cylBetween(V(0.45, 0.98, 0), V(0.18, 1.18, 0), 0.03, 6), new THREE.Matrix4()), mat: "ACIER" })
  body.push({ geo: P(new THREE.TorusGeometry(0.19, 0.035, 6, 18).rotateY(Math.PI / 2).rotateZ(-0.7), local(0.17, 1.19)), mat: "ANTHRACITE" })
  // roues (4 galets aux coins, entre caisse et boudin)
  for (const x of [-0.72, 0.72]) for (const z of [-0.64, 0.64]) {
    wheels.push({ geo: P(cylSide(0.17, 0.14, 16), local(x, 0.17, z)), mat: "PIECE_CLAIR" })
    wheels.push({ geo: P(cylSide(0.07, 0.18, 10), local(x, 0.17, z)), mat: "PIECE_ACIER" })
  }
  // moteur derrière le dossier
  const mot = motor(at(m, local(-0.98, 0.46, -0.18)), { radius: 0.15, length: 0.46 })
  // roulement de colonne de direction (sur le capot) + pivot du mât
  bearings.push({ geo: P(cylBetween(V(0.5, 0.93, 0), V(0.42, 1.02, 0), 0.12, 16), new THREE.Matrix4()), mat: "PIECE_CLAIR" })
  bearings.push({ geo: P(cylUp(0.13, 0.12, 16), local(POLE.x, 0.56, POLE.z)), mat: "PIECE_CLAIR" })
  // mât + joint de passage + frotteur à ressort contre la grille
  pole.push({ geo: P(cylUp(0.045, GRID_Y - 0.2 - 0.62, 8), local(POLE.x, (GRID_Y - 0.2 + 0.62) / 2, POLE.z)), mat: "RAIL" })
  pole.push({ geo: P(box(0.3, 0.12, 0.3, 0.03), local(POLE.x, 0.5, POLE.z)), mat: "ACIER" })
  seals.push({ geo: P(new THREE.TorusGeometry(0.1, 0.04, 8, 18).rotateX(Math.PI / 2), local(POLE.x, 0.7, POLE.z)), mat: "PIECE_SOMBRE" })
  const top = GRID_Y - FLOOR_Y
  const spring: THREE.Vector3[] = []
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    spring.push(V(POLE.x + 0.08 * Math.cos(t * Math.PI * 12), top - 0.75 + t * 0.5, POLE.z + 0.08 * Math.sin(t * Math.PI * 12)))
  }
  collector.push({ geo: place(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spring), 80, 0.02, 5, false), at(m, new THREE.Matrix4())), mat: "PIECE_SOMBRE" })
  collector.push({ geo: P(cylUp(0.025, 0.3, 6), local(POLE.x, top - 0.12, POLE.z)), mat: "PIECE_ACIER" })
  collector.push({ geo: P(box(0.5, 0.05, 0.14, 0.02), local(POLE.x, top - 0.04, POLE.z)), mat: "PIECE_ACIER" })
  collector.push({ geo: P(box(0.4, 0.035, 0.08, 0), local(POLE.x, top - 0.005, POLE.z)), mat: "PIECE_CLAIR" })
  return { body, pole, wheels, motor: mot, bearings, seals, collector }
}

/** Positions (x, z, cap en rad) des 12 voitures. */
const CARS: [number, number, number][] = [
  [-9.4, -4.7, 0.4],
  [-4.6, -4.4, 2.6],
  [0.4, -4.9, -0.3],
  [5.2, -4.3, 1.9],
  [9.5, -4.8, 3.6],
  [-7.2, -0.6, -1.2],
  [-2.2, -0.3, 0.9],
  [2.8, -0.8, 3.0],
  [7.8, -0.4, -2.4],
  [-9.6, 3.3, -2.9],
  [-0.4, 3.0, 0.2],
  [4.8, 3.4, -0.8],
]
const GROUPS = 4

function buildCars(): { structure: GroupSpec[]; pieces: PieceSpec[] } {
  const structure: GroupSpec[] = []
  const pieces: PieceSpec[] = []
  const poles: Item[] = []
  const per = CARS.length / GROUPS
  const groups = Array.from({ length: GROUPS }, () => ({ wheels: [] as Item[], motor: [] as Item[], bearings: [] as Item[], seals: [] as Item[], collector: [] as Item[] }))
  CARS.forEach(([x, z, h], i) => {
    const m = new THREE.Matrix4().makeRotationY(h).setPosition(x, FLOOR_Y, z)
    const c = car(m)
    structure.push({ name: `S_VOITURE_${two(i + 1)}`, items: c.body, extras: { explode: [0, 1.6, 0] } })
    poles.push(...c.pole)
    const g = groups[Math.floor(i / per)]!
    g.wheels.push(...c.wheels)
    g.motor.push(...c.motor)
    g.bearings.push(...c.bearings)
    g.seals.push(...c.seals)
    g.collector.push(...c.collector)
  })
  structure.push({ name: "S_MATS", items: poles })
  groups.forEach((g, k) => {
    const a = k * per + 1, b = (k + 1) * per
    const sfx = `G${k + 1}`
    const lbl = `voitures ${a} à ${b}`
    pieces.push({ name: pieceName("wheels", sfx), famille: "wheels", libelle: `Galets de roulement – ${lbl}`, explode: [0, 0.6, 0], items: g.wheels })
    pieces.push({ name: pieceName("motor", sfx), famille: "motor", libelle: `Moteurs de traction – ${lbl}`, explode: [0, 0.9, 0], items: g.motor })
    pieces.push({ name: pieceName("bearings", sfx), famille: "bearings", libelle: `Roulements de direction et de mât – ${lbl}`, explode: [0, 3.0, 0], items: g.bearings })
    pieces.push({ name: pieceName("seals", sfx), famille: "seals", libelle: `Joints de passage de mât – ${lbl}`, explode: [0, 1.2, 0], items: g.seals })
    pieces.push({ name: pieceName("cables", `FROTTEURS_${sfx}`), famille: "cables", libelle: `Frotteurs et tresses de prise de courant – ${lbl}`, explode: [0, -1.0, 0], items: g.collector })
  })
  return { structure, pieces }
}

/** Alimentation : câble de la grille depuis l'armoire, retour de masse au plancher, capteurs. */
function buildPower(): PieceSpec[] {
  const pieces: PieceSpec[] = []
  const cab = V(CAB_X, PLINTH_Y, 7.1)
  const colX = -12.6
  const feed = [
    V(cab.x - 0.5, PLINTH_Y + 1.6, cab.z - 0.1),
    V(cab.x - 1.2, PLINTH_Y + 2.0, cab.z - 0.6),
    V(colX + 0.2, PLINTH_Y + 2.4, COL_Z1 + 0.2),
    V(colX + 0.2, EAVE_Y - 0.6, COL_Z1 + 0.2),
    V(colX + 0.35, GRID_Y + 0.4, COL_Z1 - 0.1),
    V(FX0 + 0.1, GRID_Y + 0.08, FZ1 - 0.1),
  ]
  pieces.push({ name: pieceName("cables", "ALIMENTATION"), famille: "cables", libelle: "Câble d'alimentation de la grille", explode: [-2.0, 0.8, 2.0], items: [{ geo: tubeThrough(feed, 0.07, 48, 8), mat: "PIECE_SOMBRE" }, { geo: place(box(0.3, 0.2, 0.3, 0.03), T(FX0 + 0.1, GRID_Y + 0.12, FZ1 - 0.1)), mat: "PIECE_ACIER" }] })
  const ret: Item[] = []
  const g = GATES[0]!
  const clampAt = V(g - 0.45, FLOOR_Y, FZ1 - 0.3)
  ret.push({ geo: tubeThrough([V(cab.x + 0.6, PLINTH_Y + 0.25, cab.z - 0.2), V(cab.x + 1.8, PLINTH_Y + 0.06, cab.z - 0.5), V(g - 1.4, PLINTH_Y + 0.06, FZ1 + 0.7), V(g - 0.5, FLOOR_Y + 0.05, FZ1 + 0.3), clampAt], 0.06, 40, 8), mat: "PIECE_SOMBRE" })
  ret.push({ geo: place(box(0.3, 0.1, 0.24, 0.03), T(clampAt.x, FLOOR_Y + 0.05, clampAt.z)), mat: "PIECE_ACIER" })
  pieces.push({ name: pieceName("cables", "MASSE"), famille: "cables", libelle: "Tresse de retour de masse du plancher", explode: [-1.5, 0.6, 2.4], items: ret })

  // capteurs : cellules photoélectriques aux accès (sur poteaux) + capteur de tension de la grille
  const cells: Item[] = []
  for (const gx of GATES)
    for (const s of [-1, 1]) {
      const x = gx + s * (GATE_W / 2 + 0.12)
      cells.push({ geo: place(cylUp(0.05, 1.1, 8), T(x, PLINTH_Y + 0.55, FZ1 + 0.45)), mat: "SUPPORT" })
      cells.push(...sensorBox(T(x, PLINTH_Y + 1.2, FZ1 + 0.45), { size: 0.22 }))
    }
  pieces.push({ name: pieceName("sensors", "ACCES"), famille: "sensors", libelle: "Cellules photoélectriques des accès", explode: [0, 1.4, 2.0], items: cells })
  pieces.push({ name: pieceName("sensors", "GRILLE"), famille: "sensors", libelle: "Capteur de tension de la grille", explode: [-1.6, 1.4, 1.6], items: sensorBox(T(colX + 0.4, EAVE_Y - 1.2, COL_Z1), { size: 0.32 }) })
  return pieces
}

/* ── Définition ─────────────────────────────────────────────────────── */

export const model: ModelDefinition = {
  code: "TYP-12",
  build() {
    const cars = buildCars()
    return {
      structure: [...pavilion(), ...cars.structure],
      pieces: [...cars.pieces, ...buildPower()],
      cameras: [
        { name: "CAM_GLOBAL", position: [-21, 19, 27], target: [0, 1.4, -0.6] },
        { name: "CAM_VOITURES", position: [-1.5, 5.2, 11.5], target: [-3, 0.8, -1] },
        { name: "CAM_PLAFOND", position: [-17, 9, 11], target: [-8.5, 4.2, 1.5] },
      ],
      lod: [
        { geo: place(box(26.4, PLINTH_Y + 0.6, 16.2, 0), T(0, (PLINTH_Y + 0.6) / 2, -0.1)), mat: "BETON" },
        ...COL_XS.flatMap((x) => [COL_Z0, COL_Z1].map((z) => ({ geo: place(cylUp(0.15, EAVE_Y, 4), T(x, EAVE_Y / 2, z)), mat: "SUPPORT" as const }))),
        { geo: place(box(26.6, 0.2, Math.hypot(RIDGE_Y - EAVE_Y, RIDGE_Z - COL_Z0), 0), new THREE.Matrix4().makeRotationX(-Math.atan2(RIDGE_Y - EAVE_Y, RIDGE_Z - COL_Z0)).setPosition(0, (EAVE_Y + RIDGE_Y) / 2, (COL_Z0 + RIDGE_Z) / 2)), mat: "TOIT" },
        { geo: place(box(24, 0.1, 12.6, 0), T(0, GRID_Y, (FZ0 + FZ1) / 2)), mat: "RAIL" },
        ...CARS.map(([x, z, h]) => ({ geo: place(box(2.6, 0.9, 1.8, 0), new THREE.Matrix4().makeRotationY(h).setPosition(x, FLOOR_Y + 0.45, z)), mat: "CAISSE" as const })),
      ],
    }
  },
}
