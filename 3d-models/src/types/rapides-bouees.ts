/**
 * TYP-09 « Rapides en bouées ».
 * Rivière ≈ 55 × 35 m : gare à plateau tournant (avant gauche), convoyeur de lift ≈ 8 m le long de l'avant,
 * bassin haut et demi-tour (droite), descente en méandres à l'arrière jusqu'à la gare. Six bouées rondes
 * de 6 places (dont une sur le convoyeur), local des pompes entre la gare et le lift.
 */
import * as THREE from "three"
import { buildTrack, cp, type ControlPoint, type Track } from "../core/track.ts"
import { box, cylBetween, cylSide, cylUp, frameMatrix, local, place, sweep, tubeThrough } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import { pieceName, r3, type ModelDefinition, type PieceSpec } from "../core/model.ts"
import { gearbox, levelMatrix, motor, pillowBearing, sealRing, sensorBox, slewingRing } from "../kit/mechanical.ts"
import { operatorCabin } from "../kit/site.ts"

const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)
const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const two = (n: number) => String(n).padStart(2, "0")

/* ── Parcours ───────────────────────────────────────────────────────── */

/** Ligne médiane = surface de l'eau. Gare : plateau tournant de centre ST, canal de rayon ST_R. */
const WATER_Y = 0.6
const ST = { x: -15, z: 6 }
const ST_R = 7.6
/** Demi-largeur intérieure du canal, épaisseur et hauteur des murs (au-dessus de l'eau), fond. */
const HW = 2.0
const WALL = 0.25
const WALL_TOP = 0.55
const FLOOR = -0.5
const SLAB = -0.65
const LIFT_Z = ST.z + ST_R
const BELT_Y = -0.32

function controlPoints(): ControlPoint[] {
  const pts: ControlPoint[] = []
  // Gare : arc autour du plateau tournant (sens horaire vu de dessus, de l'arrière gauche vers l'avant)
  for (const deg of [202.5, 180, 157.5, 135, 112.5, 90]) {
    const a = (deg * Math.PI) / 180
    pts.push(cp(ST.x + ST_R * Math.cos(a), WATER_Y, ST.z + ST_R * Math.sin(a)))
  }
  // Ligne droite puis convoyeur de lift (~25°, +7,9 m)
  pts.push(cp(-9, WATER_Y, LIFT_Z), cp(-3, WATER_Y, LIFT_Z), cp(1.5, 0.66, LIFT_Z), cp(5, 2.15, LIFT_Z), cp(9, 4.03, LIFT_Z), cp(13, 5.9, LIFT_Z), cp(16.5, 7.55, LIFT_Z), cp(19, 8.45, LIFT_Z))
  // Bassin haut et demi-tour (centre 21 / 9,1, r 4,5)
  const tc = { x: 21, z: LIFT_Z - 4.5 }
  for (const deg of [0, 60, 120, 180]) {
    const a = (deg * Math.PI) / 180
    pts.push(cp(tc.x + 4.5 * Math.sin(a) + (deg === 0 ? 1.2 : 0), 8.55 - deg * 0.0012, tc.z + 4.5 * Math.cos(a)))
  }
  // Descente en méandres vers l'arrière, puis retour en gare par la gauche
  pts.push(
    cp(15.5, 8.05, 3.9),
    cp(10.5, 7.4, 2.8),
    cp(7, 6.75, -0.5),
    cp(6.3, 6.15, -5.5),
    cp(9, 5.5, -10),
    cp(5, 4.85, -14),
    cp(-1, 4.2, -13.2),
    cp(-4, 3.6, -8.5),
    cp(-8.5, 3.0, -5.2),
    cp(-13.5, 2.35, -8.8),
    cp(-19, 1.7, -11),
    cp(-23.3, 1.15, -7.6),
    cp(-22.6, 0.75, -2.2),
  )
  return pts
}

/** Ajoute un doublon à chaque sommet : arêtes vives (normales par face) avec `sweep`. */
const crisp = (p: [number, number][]): [number, number][] => p.flatMap((v) => [v, [v[0], v[1]] as [number, number]])

/** Profil en U du canal (côté, haut), sens trigonométrique. */
const TROUGH: [number, number][] = crisp([
  [-HW - WALL, SLAB],
  [HW + WALL, SLAB],
  [HW + WALL, WALL_TOP],
  [HW, WALL_TOP],
  [HW, -0.18],
  [HW - 0.25, FLOOR + 0.06],
  [HW - 0.6, FLOOR],
  [-HW + 0.6, FLOOR],
  [-HW + 0.25, FLOOR + 0.06],
  [-HW, -0.18],
  [-HW, WALL_TOP],
  [-HW - WALL, WALL_TOP],
])
const WATER: [number, number][] = crisp([
  [-HW + 0.02, -0.06],
  [HW - 0.02, -0.06],
  [HW - 0.02, 0],
  [-HW + 0.02, 0],
])

/* ── Bouée ──────────────────────────────────────────────────────────── */

const SEATS = 6

/** Bouée ronde dans le repère `m` (origine = centre, au niveau de l'eau). */
function raft(m: THREE.Matrix4): { body: Item[]; harness: Item[]; bearing: Item[] } {
  const body: Item[] = [], harness: Item[] = [], bearing: Item[] = []
  body.push({ geo: place(new THREE.TorusGeometry(1.42, 0.32, 10, 40).rotateX(Math.PI / 2), at(m, local(0, 0.24))), mat: "CAISSE" })
  body.push({ geo: place(cylUp(1.3, 0.16, 36), at(m, local(0, 0.3))), mat: "ANTHRACITE" })
  body.push({ geo: place(cylUp(0.2, 0.62, 14), at(m, local(0, 0.68))), mat: "ANTHRACITE" })
  body.push({ geo: place(new THREE.TorusGeometry(0.34, 0.05, 6, 20).rotateX(Math.PI / 2), at(m, local(0, 0.98))), mat: "ACIER" })
  bearing.push({ geo: place(cylUp(0.46, 0.14, 24), at(m, local(0, 0.44))), mat: "PIECE_CLAIR" })
  bearing.push({ geo: place(new THREE.TorusGeometry(0.47, 0.06, 6, 24).rotateX(Math.PI / 2), at(m, local(0, 0.52))), mat: "PIECE_ACIER" })
  for (let i = 0; i < SEATS; i++) {
    const a = ((i + 0.5) / SEATS) * Math.PI * 2
    const s = at(m, local(0, 0, 0, 0, -a)) // +x local = vers l'extérieur du siège i
    body.push({ geo: place(box(0.5, 0.14, 0.56, 0.05), at(s, local(0.84, 0.5))), mat: "SIEGE" })
    body.push({ geo: place(box(0.13, 0.66, 0.6, 0.06), at(s, local(1.14, 0.75, 0, 0, 0, 0.12))), mat: "CAISSE" })
    // accoudoir / séparation entre deux sièges
    body.push({ geo: place(box(0.75, 0.32, 0.08, 0.03), at(m, local(0, 0, 0, 0, -a - Math.PI / SEATS).multiply(local(0.88, 0.58)))), mat: "CAISSE" })
    // ceinture : sangle ventrale + deux bretelles + boucle
    harness.push({ geo: place(box(0.09, 0.07, 0.52, 0), at(s, local(0.62, 0.76))), mat: "PIECE_SOMBRE" })
    for (const z of [-0.15, 0.15]) {
      const p0 = V(1.07, 1.06, z), p1 = V(0.64, 0.78, z * 0.7)
      const d = p1.clone().sub(p0)
      const mid = p0.clone().add(p1).multiplyScalar(0.5)
      harness.push({ geo: place(box(d.length(), 0.045, 0.1, 0), at(s, local(mid.x, mid.y, mid.z, 0, 0, Math.atan2(d.y, d.x)))), mat: "PIECE_SOMBRE" })
    }
    harness.push({ geo: place(box(0.12, 0.1, 0.16, 0.02), at(s, local(0.61, 0.79))), mat: "PIECE_ACIER" })
  }
  return { body, harness, bearing }
}

/* ── Équipements le long du canal ───────────────────────────────────── */

/** Galet de guidage / pare-chocs (axe vertical) fixé en tête de mur, côté `side`. */
function guideWheel(f: THREE.Matrix4, side: number): Item[] {
  return [
    { geo: place(cylUp(0.27, 0.22, 18), at(f, local(0, 0.3, side * (HW - 0.2)))), mat: "PIECE_CLAIR" },
    { geo: place(cylUp(0.07, 0.5, 8), at(f, local(0, 0.36, side * (HW - 0.2)))), mat: "PIECE_ACIER" },
    { geo: place(box(0.34, 0.1, 0.5, 0.02), at(f, local(0, 0.6, side * (HW - 0.08)))), mat: "PIECE_ACIER" },
  ]
}

function wheelsAlong(track: Track, s0: number, s1: number, spacing: number, sides: number[]): Item[] {
  const it: Item[] = []
  const n = Math.max(1, Math.round((s1 - s0) / spacing))
  for (let i = 0; i <= n; i++) {
    const f = frameMatrix(track.at(s0 + ((s1 - s0) * i) / n))
    for (const side of sides) it.push(...guideWheel(f, side))
  }
  return it
}

/** Chaîne du convoyeur : maillons alternés le long d'un bord de bande. */
function conveyorChain(track: Track, s0: number, s1: number, side: number): Item[] {
  const it: Item[] = []
  let k = 0
  for (let s = s0; s <= s1; s += 0.22, k++) {
    const m = frameMatrix(track.at(s))
    it.push({ geo: place(k % 2 ? box(0.2, 0.08, 0.26, 0) : box(0.2, 0.16, 0.1, 0), at(m, local(0, BELT_Y + 0.08, side * (HW - 0.3)))), mat: "PIECE_ACIER" })
  }
  return it
}

/** Crémaillère anti-recul (cliquets) sur la face intérieure d'un mur du convoyeur. */
function ratchetRail(track: Track, s0: number, s1: number, side: number): Item[] {
  const z0 = side * (HW - 0.02), z1 = side * (HW - 0.14)
  const prof: [number, number][] = side < 0 ? [[z0, 0.02], [z1, 0.02], [z1, 0.14], [z0, 0.14]] : [[z1, 0.02], [z0, 0.02], [z0, 0.14], [z1, 0.14]]
  const it: Item[] = [{ geo: sweep(track, s0, s1, prof, 1.0), mat: "PIECE_ACIER" }]
  for (let s = s0 + 0.3; s <= s1; s += 0.55) it.push({ geo: place(box(0.32, 0.05, 0.16, 0), frameMatrix(track.at(s)).multiply(local(0, 0.18, side * (HW - 0.1), 0, 0, 0.5))), mat: "PIECE_CLAIR" })
  return it
}

/** Piles du canal surélevé (poutre chevêtre + 2 fûts), plots bas près du sol. */
function piers(track: Track, skip: (s: number) => boolean): Item[] {
  const it: Item[] = []
  for (let s = 1; s < track.length; s += 4.2) {
    if (skip(s)) continue
    const f = track.at(s)
    const yb = f.p.y + SLAB * f.u.y - 0.05
    if (yb < 0.15) continue
    const lm = levelMatrix(V(f.p.x, 0, f.p.z), f.t)
    it.push({ geo: place(box(0.7, 0.4, (HW + WALL) * 2 + 0.3, 0.04), at(lm, local(0, yb - 0.2))), mat: "SUPPORT" })
    if (yb > 0.6) for (const z of [-1.35, 1.35]) it.push({ geo: place(cylUp(0.28, yb - 0.4, 12), at(lm, local(0, (yb - 0.4) / 2, z))), mat: "SUPPORT" })
  }
  return it
}

/* ── Construction ───────────────────────────────────────────────────── */

function buildRide(track: Track) {
  const structure: GroupSpec[] = []
  const pieces: PieceSpec[] = []
  const L = track.length
  const S = (x: number, y: number, z: number) => track.nearestS(x, y, z)

  // Lift
  const sLift0 = S(2.2, 1.0, LIFT_Z)
  const sLift1 = S(18.6, 8.35, LIFT_Z)
  const sStation0 = S(ST.x + ST_R * Math.cos((200 * Math.PI) / 180), WATER_Y, ST.z + ST_R * Math.sin((200 * Math.PI) / 180))

  // Canal + eau (pas d'eau sur le convoyeur)
  const channel: Item[] = [{ geo: sweep(track, 0, L, TROUGH, 0.8, true), mat: "BETON" }]
  channel.push({ geo: sweep(track, sLift1 + 0.6, sLift0 - 0.4 + L, WATER, 1.0), mat: "SUPPORT" })
  structure.push({ name: "S_CANAL", items: channel })
  structure.push({ name: "S_PILES", items: piers(track, () => false) })

  // Convoyeur : bande, rouleaux de tête et de queue
  const conv: Item[] = [{ geo: sweep(track, sLift0 - 0.6, sLift1 + 0.5, crisp([[-HW + 0.12, BELT_Y - 0.08], [HW - 0.12, BELT_Y - 0.08], [HW - 0.12, BELT_Y], [-HW + 0.12, BELT_Y]]), 0.8), mat: "ANTHRACITE" }]
  for (let s = sLift0; s <= sLift1; s += 1.6) {
    const m = frameMatrix(track.at(s))
    for (const z of [-HW + 0.05, HW - 0.05]) conv.push({ geo: place(box(0.3, 0.08, 0.12, 0), at(m, local(0, BELT_Y + 0.05, z))), mat: "ACIER" })
  }
  const fTail = frameMatrix(track.at(sLift0 - 0.4))
  conv.push({ geo: place(cylSide(0.22, HW * 2 - 0.2, 16), at(fTail, local(0, BELT_Y - 0.2))), mat: "ACIER" })
  structure.push({ name: "S_CONVOYEUR", items: conv })

  pieces.push({ name: pieceName("lift_chain", "LIFT_G"), famille: "lift_chain", libelle: "Chaîne du convoyeur – côté gare", explode: [0, 2.2, -2.2], items: conveyorChain(track, sLift0, sLift1, -1) })
  pieces.push({ name: pieceName("lift_chain", "LIFT_D"), famille: "lift_chain", libelle: "Chaîne du convoyeur – côté extérieur", explode: [0, 2.2, 2.4], items: conveyorChain(track, sLift0, sLift1, 1) })
  pieces.push({ name: pieceName("anti_rollback", "LIFT"), famille: "anti_rollback", libelle: "Cliquets anti-recul du convoyeur", explode: [0, 3.6, 0], items: [...ratchetRail(track, sLift0 + 0.5, sLift1 - 0.3, -1), ...ratchetRail(track, sLift0 + 0.5, sLift1 - 0.3, 1)] })

  // Tête de lift : tambour, paliers, réducteur + moteur sur plateforme côté avant (+z)
  const fh = track.at(sLift1 + 0.1)
  const hm = frameMatrix(fh)
  const headPos = fh.p.clone().addScaledVector(fh.u, BELT_Y - 0.25)
  const head: Item[] = [{ geo: place(cylSide(0.26, HW * 2 - 0.2, 18), at(hm, local(0, BELT_Y - 0.25))), mat: "ACIER" }]
  head.push({ geo: place(cylSide(0.08, (HW + WALL) * 2 + 1.0, 10), at(hm, local(0, BELT_Y - 0.25))), mat: "ACIER" })
  const lm = levelMatrix(headPos, fh.t)
  const plat = headPos.clone().add(V(0, -0.35, 0))
  head.push({ geo: place(box(2.6, 0.12, 2.0, 0.03), T(plat.x + 0.4, plat.y - 0.06, plat.z + HW + WALL + 1.1)), mat: "ACIER" })
  head.push({ geo: cylBetween(V(plat.x + 0.4, 0, plat.z + HW + 1.4), V(plat.x + 0.4, plat.y - 0.12, plat.z + HW + 1.4), 0.2, 10), mat: "SUPPORT" })
  head.push({ geo: place(box(0.3, 0.6, 0.3, 0.03), T(plat.x - 0.4, plat.y + 0.2, plat.z + HW + WALL + 0.35)), mat: "ACIER" })
  structure.push({ name: "S_TETE_LIFT", items: head })
  pieces.push({
    name: pieceName("bearings", "LIFT"),
    famille: "bearings",
    libelle: "Paliers du tambour de tête du convoyeur",
    explode: [0, 2.2, 0],
    items: [-1, 1].flatMap((sd) => pillowBearing(at(lm, local(0, -0.22, sd * (HW + WALL + 0.32))), { h: 0.22, r: 0.15 })),
  })
  const dm = levelMatrix(plat, fh.t)
  pieces.push({ name: pieceName("gearbox", "LIFT"), famille: "gearbox", libelle: "Réducteur du convoyeur", explode: [0.6, 1.6, 2.6], items: gearbox(at(dm, local(-0.4, 0, HW + WALL + 0.95)), { size: 0.8 }) })
  pieces.push({ name: pieceName("motor", "LIFT"), famille: "motor", libelle: "Moteur du convoyeur", explode: [1.2, 1.4, 4.2], items: motor(at(dm, local(0.75, 0, HW + WALL + 1.25)), { radius: 0.36, length: 0.9 }) })

  // Capteurs du convoyeur (entrée et sommet)
  pieces.push({
    name: pieceName("sensors", "LIFT"),
    famille: "sensors",
    libelle: "Capteurs de présence du convoyeur",
    explode: [0, 2.0, 1.8],
    items: [sLift0 + 0.6, sLift1 - 0.8].flatMap((s) => sensorBox(frameMatrix(track.at(s)).multiply(local(0, WALL_TOP + 0.14, HW + WALL / 2)), { size: 0.26 })),
  })

  // Galets de guidage par zone
  const zones: [string, number, number, number[], string, [number, number, number]][] = [
    ["GARE", sStation0 + 1, S(-15, WATER_Y, LIFT_Z), [1], "Galets de guidage – gare (mur extérieur)", [-1.4, 2.4, 2.4]],
    ["LIFT", sLift0 - 5, sLift0 - 0.8, [-1, 1], "Galets de guidage – entrée du convoyeur", [0, 2.4, 1.2]],
    ["BASSIN", S(21, 8.5, LIFT_Z) + 1, S(21, 8.4, LIFT_Z - 9), [-1, 1], "Galets de guidage – bassin haut", [2.6, 2.4, 0]],
    ["MEANDRE1", S(7, 6.75, -0.5), S(9, 5.5, -10), [-1, 1], "Galets de guidage – méandre 1", [2.4, 2.4, 0]],
    ["MEANDRE2", S(-1, 4.2, -13.2), S(-8.5, 3.0, -5.2), [-1, 1], "Galets de guidage – méandre 2", [0, 2.4, -2.4]],
    ["RETOUR", S(-19, 1.7, -11), sStation0 - 1, [-1, 1], "Galets de guidage – retour en gare", [-2.6, 2.4, 0]],
  ]
  for (const [suf, a, b, sides, libelle, ex] of zones) {
    pieces.push({ name: pieceName("guide_wheels", suf), famille: "guide_wheels", libelle, explode: ex, items: wheelsAlong(track, a, b < a ? b + L : b, 2.6, sides) })
  }

  // Bouées
  const raftAt: [number, boolean][] = [
    [S(ST.x + ST_R * Math.cos(2.62), WATER_Y, ST.z + ST_R * Math.sin(2.62)), false],
    [S(ST.x + ST_R * Math.cos(1.92), WATER_Y, ST.z + ST_R * Math.sin(1.92)), false],
    [S(10.5, 4.6, LIFT_Z), true],
    [S(12.5, 7.6, 3.2), false],
    [S(7.2, 5.9, -7.8), false],
    [S(-5.6, 3.4, -7), false],
  ]
  const raftBearings: Item[][] = [[], []]
  raftAt.forEach(([s, onLift], i) => {
    const f = track.at(s)
    const m = onLift ? frameMatrix(f).multiply(local(0, BELT_Y + 0.07)) : levelMatrix(f.p, f.t).multiply(local(0, 0, 0, 0, i * 0.7))
    const r = raft(m)
    const n = two(i + 1)
    structure.push({ name: `S_BOUEE_${n}`, items: r.body })
    pieces.push({ name: pieceName("harness", `B${n}`), famille: "harness", libelle: `Ceintures – bouée ${i + 1}`, explode: [0, 2.0, 0], items: r.harness })
    raftBearings[i < 3 ? 0 : 1]!.push(...r.bearing)
  })
  pieces.push({ name: pieceName("bearings", "BOUEES_1_3"), famille: "bearings", libelle: "Roulements centraux – bouées 1 à 3", explode: [0, 3.2, 0], focus: r3(track.at(raftAt[1]![0]).p), items: raftBearings[0]! })
  pieces.push({ name: pieceName("bearings", "BOUEES_4_6"), famille: "bearings", libelle: "Roulements centraux – bouées 4 à 6", explode: [0, 3.2, 0], focus: r3(track.at(raftAt[4]![0]).p), items: raftBearings[1]! })

  structure.push(...rapids(track, raftAt.map(([s]) => s), S(15.5, 8.05, 3.9), S(-22.6, 0.75, -2.2)))
  return { structure, pieces, sStation0 }
}

/** Générateur pseudo-aléatoire déterministe. */
function rng(seed: number) {
  let x = seed
  return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296)
}

/** Rocher : icosaèdre facetté, déformé. */
function rock(m: THREE.Matrix4, size: number, rnd: () => number, mat: "SUPPORT" | "ANTHRACITE" | "BETON"): Item {
  const g = new THREE.IcosahedronGeometry(size, 0).scale(1 + rnd() * 0.4, 0.55 + rnd() * 0.3, 0.8 + rnd() * 0.3).rotateY(rnd() * Math.PI)
  return { geo: place(g, m), mat }
}

/** Rapides : rochers dans le lit et sur les berges, crêtes d'écume en travers du courant. */
function rapids(track: Track, rafts: number[], s0: number, s1: number): GroupSpec[] {
  const rocks: Item[] = [], foam: Item[] = []
  const rnd = rng(9)
  const mats = ["SUPPORT", "ANTHRACITE", "SUPPORT"] as const
  const free = (s: number, d: number) => rafts.every((r) => Math.abs(r - s) > d)
  let k = 0
  for (let s = s0 + 2; s < s1; s += 2.6, k++) {
    const f = track.at(s)
    const m = frameMatrix(f)
    const side = k % 2 ? 1 : -1
    if (free(s, 2.6)) {
      rocks.push(rock(at(m, local(0, -0.05, side * 1.5)), 0.42 + rnd() * 0.22, rnd, mats[k % 3]!))
      if (k % 3 === 0) rocks.push(rock(at(m, local(0.6, -0.1, side * 1.15)), 0.3, rnd, "ANTHRACITE"))
      for (const dx of [-0.5, 0.5]) foam.push({ geo: place(box(0.22, 0.05, 2.2 + rnd() * 0.8, 0.02), at(m, local(dx + 0.8, 0.02, -side * 0.4, 0, side * 0.35))), mat: "RAIL" })
    }
    // rochers posés sur le mur (berges) une fois sur deux
    if (k % 2 === 0) rocks.push(rock(at(m, local(0, WALL_TOP + 0.05, -side * (HW + WALL * 0.6))), 0.5 + rnd() * 0.3, rnd, mats[(k + 1) % 3]!))
  }
  return [
    { name: "S_ROCHERS", items: rocks },
    { name: "S_ECUME", items: foam },
  ]
}

/** Gare : îlot fixe (cabine + entraînement), plateau tournant annulaire, entraînement sur l'îlot. */
function buildStation(track: Track, sStation0: number) {
  const structure: Item[] = []
  const pieces: PieceSpec[] = []
  const C = V(ST.x, 0, ST.z)
  const DECK_TOP = WATER_Y + WALL_TOP
  const ISLAND_R = 2.6, DECK_R0 = 2.75, DECK_R1 = ST_R - HW - WALL - 0.02
  structure.push({ geo: place(cylUp(DECK_R1 - 0.35, DECK_TOP - 0.3, 48), T(C.x, (DECK_TOP - 0.3) / 2, C.z)), mat: "BETON" })
  const ring = new THREE.RingGeometry(DECK_R0, DECK_R1, 64, 1).rotateX(-Math.PI / 2)
  structure.push({ geo: place(new THREE.CylinderGeometry(DECK_R1, DECK_R1, 0.28, 64, 1, true), T(C.x, DECK_TOP - 0.14, C.z)), mat: "SUPPORT" })
  structure.push({ geo: place(ring, T(C.x, DECK_TOP, C.z)), mat: "SUPPORT" })
  // repères radiaux du plateau (lattes)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const r = (DECK_R0 + DECK_R1) / 2
    structure.push({ geo: place(box(DECK_R1 - DECK_R0 - 0.3, 0.03, 0.08, 0), new THREE.Matrix4().makeRotationY(-a).setPosition(C.x + r * Math.cos(a), DECK_TOP + 0.015, C.z + r * Math.sin(a))), mat: "ANTHRACITE" })
  }
  structure.push({ geo: place(cylUp(ISLAND_R, 0.3, 40), T(C.x, DECK_TOP + 0.1, C.z)), mat: "BETON" })
  const cab = operatorCabin(0, 0, { w: 1.8, d: 1.5, h: 2.3 })
  for (const it of cab) structure.push({ geo: it.geo.applyMatrix4(T(C.x - 0.6, DECK_TOP + 0.25, C.z - 1.0)), mat: it.mat })

  pieces.push({ name: pieceName("bearings", "PLATEAU"), famille: "bearings", libelle: "Couronne d'orientation du plateau tournant", explode: [0, 3.0, 0], items: slewingRing(T(C.x, DECK_TOP + 0.04, C.z), { radius: (ISLAND_R + DECK_R0) / 2 + 0.02, height: 0.16 }) })
  // entraînement du plateau sur l'îlot (pignon sur la couronne)
  const dm = levelMatrix(V(C.x + 1.25, DECK_TOP + 0.25, C.z + 1.15), V(1, 0, -1))
  pieces.push({ name: pieceName("gearbox", "PLATEAU"), famille: "gearbox", libelle: "Réducteur du plateau tournant", explode: [1.6, 2.2, 1.6], items: gearbox(at(dm, local(0.15, 0, 0.0)), { size: 0.6 }) })
  pieces.push({ name: pieceName("motor", "PLATEAU"), famille: "motor", libelle: "Moteur du plateau tournant", explode: [0.4, 2.0, 3.2], items: motor(at(dm, local(0.15, 0, -0.85)), { radius: 0.27, length: 0.7 }) })
  // capteurs de gare : sur le mur extérieur
  const sens: Item[] = []
  for (const deg of [168, 118]) {
    const a = (deg * Math.PI) / 180
    const f = track.at(track.nearestS(ST.x + ST_R * Math.cos(a), WATER_Y, ST.z + ST_R * Math.sin(a)))
    sens.push(...sensorBox(frameMatrix(f).multiply(local(0, WALL_TOP + 0.14, HW + WALL / 2)), { size: 0.26 }))
  }
  pieces.push({ name: pieceName("sensors", "GARE"), famille: "sensors", libelle: "Capteurs de position des bouées en gare", explode: [-1.5, 2.0, 1.5], items: sens })
  void sStation0
  return { structure, pieces }
}

/** Local des pompes : deux groupes motopompes entre la gare et le lift, refoulement dans le canal. */
function buildPumps(track: Track) {
  const structure: Item[] = []
  const pieces: PieceSpec[] = []
  const base = V(-3.2, 0, 7.4)
  structure.push({ geo: place(box(4.6, 0.3, 2.8, 0.05), T(base.x, 0.15, base.z)), mat: "BETON" })
  const innerWallZ = LIFT_Z - HW - WALL
  const levels: Item[] = []
  ;[-1.1, 1.1].forEach((dx, i) => {
    const p = V(base.x + dx, 0.3, base.z - 0.2)
    const m = T(p.x, p.y, p.z)
    const k = i + 1
    // corps de pompe (volute) + socle
    structure.push({ geo: place(box(0.9, 0.12, 1.9, 0.02), at(m, local(0, 0.06, -0.15))), mat: "ACIER" })
    structure.push({ geo: place(cylSide(0.46, 0.34, 24), at(m, local(0, 0.6, 0.42))), mat: "ACIER" })
    structure.push({ geo: place(cylSide(0.14, 0.4, 12), at(m, local(0, 0.6, 0.2))), mat: "ACIER" })
    // refoulement vers le canal (par-dessus le mur)
    structure.push({ geo: tubeThrough([V(p.x, p.y + 1.0, p.z + 0.42), V(p.x, p.y + 1.6, p.z + 0.6), V(p.x, 1.75, innerWallZ - 0.6), V(p.x, 1.6, innerWallZ + 0.4), V(p.x, 0.85, innerWallZ + 0.6)], 0.13, 32, 10), mat: "ANTHRACITE" })
    structure.push({ geo: place(cylUp(0.13, 0.5, 12), at(m, local(0, 0.9, 0.42))), mat: "ANTHRACITE" })
    pieces.push({ name: pieceName("motor", `POMPE${k}`), famille: "motor", libelle: `Moteur de la pompe ${k}`, explode: [dx * 1.8, 1.6, -2.2], items: motor(at(m, local(0, 0.12, -0.55)), { radius: 0.32, length: 0.8 }) })
    pieces.push({
      name: pieceName("seals", `POMPE${k}`),
      famille: "seals",
      libelle: `Garnitures d'étanchéité de la pompe ${k}`,
      explode: [dx * 1.8, 2.4, 0.4],
      items: [...sealRing(at(m, local(0, 0.6, 0.02)), { radius: 0.2, tube: 0.06 }), ...sealRing(at(m, local(0, 0.6, 0.63)), { radius: 0.3, tube: 0.06 }), ...sealRing(at(m, local(0, 1.0, 0.42, Math.PI / 2)), { radius: 0.2, tube: 0.06 })],
    })
    levels.push(...sensorBox(T(p.x + 0.55, WATER_Y + WALL_TOP + 0.14, innerWallZ + WALL / 2), { size: 0.26 }))
  })
  // armoire de commande des pompes
  structure.push({ geo: place(box(1.0, 1.7, 0.5, 0.05), T(base.x - 2.9, 0.85, base.z + 0.6)), mat: "ANTHRACITE" })
  pieces.push({ name: pieceName("sensors", "NIVEAU"), famille: "sensors", libelle: "Sondes de niveau d'eau (refoulement des pompes)", explode: [0, 2.0, -1.2], items: levels })
  void track
  return { structure, pieces }
}

/* ── Définition ─────────────────────────────────────────────────────── */

export const model: ModelDefinition = {
  code: "TYP-09",
  build() {
    const track = buildTrack(controlPoints(), { step: 0.25 })
    const ride = buildRide(track)
    const station = buildStation(track, ride.sStation0)
    const pumps = buildPumps(track)
    const L = track.length
    return {
      structure: [...ride.structure, { name: "S_GARE", items: station.structure }, { name: "S_POMPES", items: pumps.structure }],
      pieces: [...ride.pieces, ...station.pieces, ...pumps.pieces],
      cameras: [
        { name: "CAM_GLOBAL", position: [-38, 34, 50], target: [0, 2.5, 0] },
        { name: "CAM_LIFT", position: [2, 12, 32], target: [11, 4.5, 12.5] },
        { name: "CAM_GARE", position: [-10, 13, 27], target: [-15, 1, 7] },
      ],
      lod: [
        { geo: sweep(track, 0, L, [[-HW - WALL, SLAB], [HW + WALL, SLAB], [HW + WALL, WALL_TOP], [-HW - WALL, WALL_TOP]], 2.5, true), mat: "BETON" },
        { geo: place(cylUp(ST_R - HW - WALL, WATER_Y + WALL_TOP, 24), T(ST.x, (WATER_Y + WALL_TOP) / 2, ST.z)), mat: "SUPPORT" },
        ...track.samples
          .filter((_, i) => i % 17 === 0)
          .filter((f) => f.p.y > 1.2)
          .map((f) => ({ geo: place(box(0.8, f.p.y - 0.6, 3.5, 0), levelMatrix(V(f.p.x, (f.p.y - 0.6) / 2, f.p.z), f.t)), mat: "SUPPORT" as const })),
      ],
    }
  },
}
