/**
 * TYP-10 « Train fantôme » (dark ride).
 * Bâtiment de spectacle ≈ 30 × 20 m en coupe ouverte (murs bas, sans toit) derrière une façade thématisée
 * (pignons, tours à toits pointus). La voie au sol serpente à l'intérieur ; elle sort et rentre par deux portes
 * de la façade vers un quai d'embarquement extérieur. Voitures autopropulsées 2 places, pivotantes
 * (couronne d'orientation), barre ventrale ; freins à friction en gare et sur deux zones de bloc.
 */
import * as THREE from "three"
import { buildTrack, cp, type ControlPoint, type Track } from "../core/track.ts"
import { box, cylSide, cylUp, frameMatrix, local, place, sweep } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import { pieceName, r3, type ModelDefinition, type PieceSpec } from "../core/model.ts"
import { buildRails, buildSupports, lodTrack, type TrackStyle } from "../kit/track.ts"
import { guideWheels, lapBars, seats } from "../kit/vehicle.ts"
import { frictionBrake, hydraulicCylinder, motor, sensorBox } from "../kit/mechanical.ts"
import { stationPlatform } from "../kit/site.ts"

/** Hauteur de la ligne médiane des rails (voie au sol, sur plots). */
const TRACK_Y = 0.45
/** Bâtiment : x ∈ [−15, 15], z ∈ [−14, 6] ; façade en z = 6 ; voie de gare en z = 10. */
const BX = 15
const BZ0 = -14
const FZ = 6
const STATION_Z = 12
const DOOR_OUT = -3 // porte de sortie (vers la gare)
const DOOR_IN = 13 // porte d'entrée (depuis la gare)

const STYLE: TrackStyle = { gauge: 0.42, railR: 0.05, spineY: -0.15, spineR: 0.07, tieSpacing: 0.9, supportSpacing: 5 }

const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)
const two = (n: number) => String(n).padStart(2, "0")
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

function controlPoints(): ControlPoint[] {
  const y = TRACK_Y
  const P: [number, number][] = [
    // Gare (sens +x), puis entrée dans le bâtiment par la porte est
    [0, STATION_Z], [4, STATION_Z], [8, STATION_Z], [10.8, 11.6], [12.6, 9.8], [DOOR_IN, 7.6], [DOOR_IN, FZ],
    // Couloir est, demi-tour sud, retour vers le centre
    [13, 2.5], [12.6, -2.5], [12, -7.2], [10.4, -11], [7.4, -12], [4.8, -10], [4.2, -6.5], [4.5, -3],
    // Lacet central
    [3, -0.8], [0.5, -0.4], [-1.6, -2.6], [-2, -6.5], [-4, -10.6],
    // Salle ouest
    [-8, -12], [-12, -11], [-13, -7], [-12.2, -3], [-8.8, -1.6], [-5.6, 0.5], [-3.6, 3],
    // Sortie par la porte ouest, retour en gare
    [DOOR_OUT, FZ], [-3, 8.6], [-2.2, 11], [-0.8, 11.85],
  ]
  return P.map(([x, z]) => cp(x, y, z))
}

/* ── Voitures ───────────────────────────────────────────────────────── */

const AXLES = [-0.55, 0.55]
const GAUGE = STYLE.gauge
const FLOOR_Y = 0.72

/** Coque arrière haute (profil latéral extrudé sur la largeur). */
function backShell(): THREE.BufferGeometry {
  const s = new THREE.Shape()
  s.moveTo(-0.9, 0.62)
  s.lineTo(-0.45, 0.62)
  s.lineTo(-0.45, 1.3)
  s.quadraticCurveTo(-0.5, 1.75, -0.62, 2.0)
  s.quadraticCurveTo(-0.85, 2.25, -1.05, 2.05)
  s.quadraticCurveTo(-0.92, 1.6, -0.9, 0.62)
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 10 })
  g.translate(0, 0, -0.65)
  return g
}

/** Carénage avant bas (profil extrudé). */
function frontShell(): THREE.BufferGeometry {
  const s = new THREE.Shape()
  s.moveTo(0.35, 0.62)
  s.lineTo(0.92, 0.62)
  s.quadraticCurveTo(1.02, 1.0, 0.86, 1.3)
  s.quadraticCurveTo(0.7, 1.42, 0.5, 1.2)
  s.lineTo(0.35, 1.05)
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 8 })
  g.translate(0, 0, -0.6)
  return g
}

function carBody(m: THREE.Matrix4): Item[] {
  const P = (g: THREE.BufferGeometry, l: THREE.Matrix4) => place(g, at(m, l))
  const it: Item[] = []
  // baignoire : plancher + flancs
  it.push({ geo: P(box(1.75, 0.1, 1.3, 0.03), local(-0.05, 0.66)), mat: "CAISSE" })
  for (const z of [-0.62, 0.62]) it.push({ geo: P(box(1.4, 0.5, 0.08, 0.03), local(-0.2, 0.9, z)), mat: "CAISSE" })
  it.push({ geo: P(backShell(), local()), mat: "CAISSE" })
  it.push({ geo: P(frontShell(), local()), mat: "CAISSE" })
  // liseré + fanal
  it.push({ geo: P(box(0.06, 0.06, 1.34, 0.02), local(-1.0, 2.05)), mat: "SIEGE" })
  it.push(...seats(m, [-0.15], [-0.29, 0.29], { floorY: FLOOR_Y }).map((i) => ({ ...i })))
  return it
}

interface Car { n: number; s: number; label: string }

function buildCars(track: Track, cars: Car[]): { structure: GroupSpec[]; pieces: PieceSpec[] } {
  const structure: GroupSpec[] = []
  const pieces: PieceSpec[] = []
  for (const c of cars) {
    const f = track.at(c.s)
    const m = frameMatrix(f)
    const n = two(c.n)
    const out = f.r.clone()
    const ex = (v: THREE.Vector3) => r3(v)
    // châssis (structure, ne bouge pas) + caisse (structure, s'élève en vue éclatée)
    const chassis: Item[] = [
      { geo: place(box(1.5, 0.1, 0.86, 0.03), at(m, local(0, 0.38))), mat: "ANTHRACITE" },
      ...AXLES.flatMap((x) => [-1, 1].map((sd) => ({ geo: place(box(0.5, 0.16, 0.06, 0.02), at(m, local(x, 0.24, sd * 0.53))), mat: "ACIER" as const }))),
    ]
    structure.push({ name: `S_CHASSIS_V${n}`, items: chassis })
    structure.push({ name: `S_CAISSE_V${n}`, items: carBody(m), extras: { explode: [0, 2.4, 0] } })

    // roues porteuses + essieux
    const wheels: Item[] = []
    for (const x of AXLES) {
      wheels.push({ geo: place(cylSide(0.045, GAUGE * 2 + 0.2, 10), at(m, local(x, 0.17))), mat: "PIECE_ACIER" })
      for (const sd of [-1, 1]) {
        wheels.push({ geo: place(cylSide(0.17, 0.11, 20), at(m, local(x, 0.17, sd * GAUGE))), mat: "PIECE_CLAIR" })
        wheels.push({ geo: place(cylSide(0.08, 0.13, 12), at(m, local(x, 0.17, sd * GAUGE))), mat: "PIECE_ACIER" })
      }
    }
    pieces.push({ name: pieceName("wheels", `V${n}`), famille: "wheels", libelle: `Roues porteuses – voiture ${c.n}${c.label}`, explode: ex(out.clone().multiplyScalar(1.7).add(V(0, 0.3, 0))), items: wheels })

    // roues de guidage (à l'extérieur des rails) + bras
    const guides = guideWheels(m, { axles: AXLES, gauge: GAUGE })
    for (const x of AXLES) for (const sd of [-1, 1]) guides.push({ geo: place(box(0.12, 0.26, 0.08, 0.02), at(m, local(x, 0.17, sd * (GAUGE + 0.2)))), mat: "PIECE_ACIER" })
    pieces.push({ name: pieceName("guide_wheels", `V${n}`), famille: "guide_wheels", libelle: `Roues de guidage – voiture ${c.n}${c.label}`, explode: ex(out.clone().multiplyScalar(-1.8).add(V(0, 0.3, 0))), items: guides })

    // moteur embarqué (sous le châssis, entre les essieux) + pignon de sortie
    const mot = motor(at(m, local(0, -0.01, 0.06)), { radius: 0.16, length: 0.95, mat: "PIECE_SOMBRE" })
    mot.push({ geo: place(box(0.5, 0.06, 0.5, 0.02), at(m, local(0, 0.31))), mat: "PIECE_ACIER" })
    pieces.push({ name: pieceName("motor", `V${n}`), famille: "motor", libelle: `Moteur de traction – voiture ${c.n}${c.label}`, explode: ex(f.t.clone().multiplyScalar(-1.9).add(V(0, 0.2, 0))), items: mot })

    // couronne d'orientation (caisse pivotante)
    const ring: Item[] = [{ geo: place(new THREE.TorusGeometry(0.42, 0.065, 8, 32).rotateX(Math.PI / 2), at(m, local(-0.05, 0.5))), mat: "PIECE_CLAIR" }]
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      ring.push({ geo: place(cylUp(0.03, 0.18, 6), at(m, local(-0.05 + 0.42 * Math.cos(a), 0.5, 0.42 * Math.sin(a)))), mat: "PIECE_ACIER" })
    }
    pieces.push({ name: pieceName("bearings", `V${n}`), famille: "bearings", libelle: `Couronne d'orientation – voiture ${c.n}${c.label}`, explode: ex(V(0, 1.2, 0).add(f.t.clone().multiplyScalar(0.6))), items: ring })

    // barre ventrale (une barre pour les 2 places)
    const bar = lapBars(m, [-0.15], 1.04, { floorY: FLOOR_Y })
    bar.push({ geo: place(cylSide(0.06, 1.2, 12), at(m, local(0.28, FLOOR_Y + 0.02))), mat: "PIECE_ACIER" })
    pieces.push({ name: pieceName("lap_bar", `V${n}`), famille: "lap_bar", libelle: `Barre ventrale – voiture ${c.n}${c.label}`, explode: ex(V(0, 3.4, 0).add(f.t.clone().multiplyScalar(0.8))), items: bar })
  }
  return { structure, pieces }
}

/* ── Freins, capteurs, joints ───────────────────────────────────────── */

function buildTrackParts(track: Track): { structure: Item[]; pieces: PieceSpec[] } {
  const structure: Item[] = []
  const pieces: PieceSpec[] = []
  const zones: { key: string; s: number; brake: string; sensor: string; seal: string }[] = [
    { key: "GARE", s: track.nearestS(1.2, TRACK_Y, STATION_Z), brake: "Freins à friction de la gare", sensor: "Capteurs de position de la gare", seal: "Joints des vérins de frein – gare" },
    { key: "BLOC1", s: track.nearestS(12.8, TRACK_Y, 1), brake: "Freins à friction – zone de bloc 1", sensor: "Capteurs de bloc – zone 1", seal: "Joints des vérins de frein – bloc 1" },
    { key: "BLOC2", s: track.nearestS(-12.9, TRACK_Y, -6), brake: "Freins à friction – zone de bloc 2", sensor: "Capteurs de bloc – zone 2", seal: "Joints des vérins de frein – bloc 2" },
  ]
  for (const z of zones) {
    const f = track.at(z.s)
    const m = frameMatrix(f)
    // côté du bord de voie qui regarde la caméra (−x / +z) : on prend le côté dont r pointe vers (−x, +z)
    const sd = f.r.x * -1 + f.r.z > 0 ? 1 : -1
    const brake = frictionBrake(m, { length: 1.8, y: -0.1, gap: 0.1, calipers: 3 })
    const seals: Item[] = []
    for (const x of [-0.6, 0.6]) {
      const a = V(x, -0.12, sd * 1.05).applyMatrix4(m)
      const b = V(x, -0.12, sd * 0.38).applyMatrix4(m)
      const cyl = hydraulicCylinder(a, b, { radius: 0.075 })
      brake.push(...cyl.body)
      seals.push(...cyl.seals)
      structure.push({ geo: place(box(0.3, 0.3, 0.3, 0.03), at(m, local(x, -0.27, sd * 1.12))), mat: "SUPPORT" })
    }
    const out = f.r.clone().multiplyScalar(sd)
    pieces.push({ name: pieceName("friction_brakes", z.key), famille: "friction_brakes", libelle: z.brake, explode: r3(V(0, 1.6, 0).add(out.clone().multiplyScalar(0.4))), items: brake })
    pieces.push({ name: pieceName("seals", z.key), famille: "seals", libelle: z.seal, explode: r3(out.clone().multiplyScalar(1.8).add(V(0, 0.8, 0))), items: seals })
    // capteurs de bloc sur poteaux, avant et après le frein
    const sens: Item[] = []
    for (const ds of z.key === "GARE" ? [-2.4, 6.4] : [-2.6, 2.6]) {
      const fs = track.at(z.s + ds)
      const ms = frameMatrix(fs)
      const pPost = fs.p.clone().addScaledVector(fs.r, sd * 0.95)
      structure.push({ geo: place(cylUp(0.04, 0.85, 8), T(pPost.x, 0.42, pPost.z)), mat: "SUPPORT" })
      sens.push(...sensorBox(at(ms, local(0, 0.45, sd * 0.85)), { size: 0.26 }))
    }
    pieces.push({ name: pieceName("sensors", z.key), famille: "sensors", libelle: z.sensor, explode: r3(out.clone().multiplyScalar(0.6).add(V(0, 1.8, 0))), items: sens })
  }
  return { structure, pieces }
}

/* ── Bâtiment, façade, décor ────────────────────────────────────────── */

function gable(x: number, y: number, z: number, w: number, h: number, depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(w / 2, 0)
  s.lineTo(0, h)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false })
  g.translate(x, y, z - depth / 2)
  return g
}

/** Fenêtre gothique (rectangle + ogive) en relief sombre sur la façade. */
function gothicWindow(x: number, y: number, z: number, w: number, h: number): Item[] {
  return [
    { geo: place(box(w, h, 0.12, 0.02), T(x, y + h / 2, z)), mat: "SIEGE" },
    { geo: place(gable(0, 0, 0, w, w * 0.9, 0.12), T(x, y + h, z)), mat: "SIEGE" },
    { geo: place(box(w + 0.2, 0.12, 0.22, 0.02), T(x, y - 0.06, z + 0.04)), mat: "SUPPORT" },
  ]
}

function tower(x: number, z: number, w: number, h: number, roof: number): Item[] {
  return [
    { geo: place(box(w, h, w, 0.06), T(x, h / 2, z)), mat: "ANTHRACITE" },
    { geo: place(box(w + 0.4, 0.3, w + 0.4, 0.05), T(x, h + 0.15, z)), mat: "SUPPORT" },
    { geo: place(new THREE.ConeGeometry((w + 0.3) * 0.72, roof, 4).rotateY(Math.PI / 4), T(x, h + 0.3 + roof / 2, z)), mat: "TOIT" },
    ...gothicWindow(x, h * 0.62, z + w / 2 + 0.03, w * 0.32, h * 0.18),
  ]
}

function building(): { walls: Item[]; facade: Item[]; decor: Item[] } {
  const walls: Item[] = []
  const WH = 2.6 // murs en coupe (cut-away)
  const WT = 0.3
  // dalle intérieure
  walls.push({ geo: place(box(BX * 2, 0.12, FZ - BZ0, 0.02), T(0, 0.06, (FZ + BZ0) / 2)), mat: "ANTHRACITE" })
  // murs ouest, est, arrière (coupés)
  walls.push({ geo: place(box(WT, WH, FZ - BZ0, 0.04), T(-BX, WH / 2, (FZ + BZ0) / 2)), mat: "TOIT" })
  walls.push({ geo: place(box(WT, WH, FZ - BZ0, 0.04), T(BX, WH / 2, (FZ + BZ0) / 2)), mat: "TOIT" })
  walls.push({ geo: place(box(BX * 2 + WT, WH, WT, 0.04), T(0, WH / 2, BZ0)), mat: "TOIT" })
  // arase des murs coupés (lisse claire pour lire la coupe)
  for (const [x, z, lx, lz] of [[-BX, (FZ + BZ0) / 2, WT + 0.06, FZ - BZ0], [BX, (FZ + BZ0) / 2, WT + 0.06, FZ - BZ0], [0, BZ0, BX * 2 + WT + 0.06, WT + 0.06]] as const)
    walls.push({ geo: place(box(lx, 0.08, lz, 0.01), T(x, WH + 0.04, z)), mat: "BETON" })

  // Façade : mur épais 7 m, deux portes, trois pignons, trois tours
  const facade: Item[] = []
  const FH = 6.2, FT = 0.8, DW = 2.8, DH = 3.4
  const fz = FZ
  const seg = (x0: number, x1: number, y0: number, y1: number) => facade.push({ geo: place(box(x1 - x0, y1 - y0, FT, 0.05), T((x0 + x1) / 2, (y0 + y1) / 2, fz)), mat: "ANTHRACITE" })
  seg(-BX, DOOR_OUT - DW / 2, 0, FH)
  seg(DOOR_OUT + DW / 2, DOOR_IN - DW / 2, 0, FH)
  seg(DOOR_IN + DW / 2, BX, 0, FH)
  for (const x of [DOOR_OUT, DOOR_IN]) {
    seg(x - DW / 2, x + DW / 2, DH, FH)
    // encadrement de porte en ogive
    facade.push({ geo: place(box(0.3, DH, FT + 0.2, 0.04), T(x - DW / 2 - 0.15, DH / 2, fz)), mat: "SUPPORT" })
    facade.push({ geo: place(box(0.3, DH, FT + 0.2, 0.04), T(x + DW / 2 + 0.15, DH / 2, fz)), mat: "SUPPORT" })
    facade.push({ geo: place(new THREE.TorusGeometry(DW / 2 + 0.15, 0.17, 6, 16, Math.PI), T(x, DH, fz + FT / 2 + 0.02)), mat: "SUPPORT" })
    // rideau noir de la porte (à moitié levé)
    facade.push({ geo: place(box(DW, 0.9, 0.06, 0.01), T(x, DH - 0.45, fz - 0.1)), mat: "SIEGE" })
  }
  // corniche
  facade.push({ geo: place(box(BX * 2 + 0.6, 0.3, FT + 0.4, 0.05), T(0, FH + 0.15, fz)), mat: "SUPPORT" })
  // pignons (au-dessus des portes et au centre)
  for (const [x, w, h] of [[DOOR_OUT, 6, 3.2], [5, 7, 4.2], [DOOR_IN, 5.2, 2.8]] as const) {
    facade.push({ geo: gable(x, FH + 0.3, fz, w, h, FT * 0.8), mat: "ANTHRACITE" })
    facade.push({ geo: gable(x, FH + 0.3 + h - 0.1, fz, 0.6, 1.2, 0.2), mat: "SUPPORT" })
    facade.push(...gothicWindow(x, FH + 0.9, fz + FT * 0.4 + 0.03, 0.9, 0.9))
  }
  // créneaux
  for (let x = -BX + 0.6; x < BX; x += 1.6) {
    if ([DOOR_OUT, 5, DOOR_IN].some((g) => Math.abs(x - g) < 3.8)) continue
    facade.push({ geo: place(box(0.7, 0.6, FT, 0.04), T(x, FH + 0.6, fz)), mat: "ANTHRACITE" })
  }
  // fenêtres basses
  for (const x of [-11, -7.5, 1.5, 8.5]) facade.push(...gothicWindow(x, 2.2, fz + FT / 2 + 0.03, 1.1, 1.9))
  // tours d'angle + tour centrale
  facade.push(...tower(-BX + 0.2, fz + 0.2, 2.8, 8.4, 4.2))
  facade.push(...tower(BX - 0.2, fz + 0.2, 2.8, 8.4, 4.2))
  // contreforts
  for (const x of [-9.3, 0.8, 9.6]) facade.push({ geo: place(box(0.6, 4.5, 1.0, 0.04), T(x, 2.25, fz + FT / 2 + 0.45)), mat: "ANTHRACITE" })
  // auvent au-dessus de la façade seulement (toit plat derrière la façade)
  facade.push({ geo: place(box(BX * 2, 0.2, 2.2, 0.04), T(0, FH - 0.2, fz - 1.4)), mat: "TOIT" })

  // Décor intérieur : cloisons, arches au-dessus de la voie, stèles, piliers
  const decor: Item[] = []
  decor.push({ geo: place(box(0.25, 1.6, 10, 0.04), T(8.4, 0.8, -5.5)), mat: "SUPPORT" })
  decor.push({ geo: place(box(0.25, 1.6, 7, 0.04), T(-7.4, 0.8, -7.5)), mat: "SUPPORT" })
  decor.push({ geo: place(box(6, 1.6, 0.25, 0.04), T(-11, 0.8, 2.8)), mat: "SUPPORT" })
  for (const [x, z, h] of [[0.5, -9, 1.2], [1.5, -10.5, 0.9], [-0.3, -11.5, 1.1], [-10, -4.5, 1.0], [-9, -6.5, 1.3], [9.5, 3, 1.1], [7, -1.5, 1.0]] as const) {
    decor.push({ geo: place(box(0.7, h, 0.25, 0.08), T(x, h / 2, z)), mat: "BETON" })
    decor.push({ geo: place(cylSide(0.35, 0.25, 10).rotateX(0), T(x, h, z)), mat: "BETON" })
  }
  for (const [x, z] of [[-13.5, -12.5], [13.5, -12.5], [2.5, 3.5], [-13.5, 4.5]] as const) {
    decor.push({ geo: place(cylUp(0.35, 2.0, 8), T(x, 1.0, z)), mat: "ANTHRACITE" })
    decor.push({ geo: place(new THREE.ConeGeometry(0.5, 0.8, 8), T(x, 2.4, z)), mat: "TOIT" })
  }
  return { walls, facade, decor }
}

/** Arches de décor au-dessus de la voie (portiques sombres). */
function arches(track: Track, pts: [number, number][]): Item[] {
  const it: Item[] = []
  for (const [x, z] of pts) {
    const f = track.at(track.nearestS(x, TRACK_Y, z))
    const m = frameMatrix(f)
    // l'arche est dans le plan (haut, côté) du repère de voie
    const g = new THREE.TorusGeometry(1.25, 0.14, 6, 18, Math.PI).rotateY(Math.PI / 2)
    it.push({ geo: place(g, at(m, local(0, 0.9 - TRACK_Y + 0.6))), mat: "ANTHRACITE" })
    for (const sd of [-1, 1]) it.push({ geo: place(box(0.3, 1.0, 0.3, 0.04), at(m, local(0, 0.5 - TRACK_Y + 0.5 - 0.05, sd * 1.25))), mat: "ANTHRACITE" })
  }
  return it
}

/* ── Définition ─────────────────────────────────────────────────────── */

export const model: ModelDefinition = {
  code: "TYP-10",
  build() {
    const track = buildTrack(controlPoints(), { bankSpeed: 4 })
    const cars: Car[] = [
      { n: 1, s: track.nearestS(5, TRACK_Y, STATION_Z), label: " (gare)" },
      { n: 2, s: track.nearestS(12.6, TRACK_Y, -4.5), label: "" },
      { n: 3, s: track.nearestS(7.3, TRACK_Y, -12), label: "" },
      { n: 4, s: track.nearestS(-2.6, TRACK_Y, -8.4), label: "" },
      { n: 5, s: track.nearestS(-12.7, TRACK_Y, -9.6), label: "" },
    ]
    const vehicles = buildCars(track, cars)
    const parts = buildTrackParts(track)
    const b = building()
    // goulotte d'alimentation (rail conducteur) le long de la voie, côté gauche
    const busbar: Item = { geo: sweep(track, 0, track.length, [[-0.62, -0.32], [-0.56, -0.32], [-0.56, -0.12], [-0.62, -0.12]], 0.6, true), mat: "ANTHRACITE" }
    const station: GroupSpec = { name: "S_GARE", items: stationPlatform({ x0: 0.5, x1: 9.5, trackZ: STATION_Z, trackY: TRACK_Y, side: -1, depth: 3.5, roofHeight: 3.3 }) }
    return {
      structure: [
        ...buildRails(track, STYLE),
        buildSupports(track, STYLE),
        { name: "S_RAIL_ALIM", items: [busbar] },
        { name: "S_BATIMENT", items: b.walls },
        { name: "S_FACADE", items: b.facade },
        { name: "S_DECOR", items: [...b.decor, ...arches(track, [[12.3, -8.4], [4.3, -5], [-11, -1.9]])] },
        { name: "S_EQUIPEMENTS", items: parts.structure },
        station,
        ...vehicles.structure,
      ],
      pieces: [...vehicles.pieces, ...parts.pieces],
      cameras: [
        { name: "CAM_GLOBAL", position: [-40, 34, 26], target: [0, 0, -2] },
        { name: "CAM_GARE", position: [-1, 5.2, 18], target: [4, 0.7, 12] },
        { name: "CAM_INTERIEUR", position: [-4, 10, 4.5], target: [4, 0.5, -8] },
        { name: "CAM_BLOC", position: [7, 5, 4], target: [12.4, 0.5, -2] },
      ],
      lod: [
        ...lodTrack(track, { radius: 0.3 }),
        { geo: place(box(BX * 2, 2.6, 0.3, 0), T(0, 1.3, BZ0)), mat: "TOIT" },
        { geo: place(box(0.3, 2.6, FZ - BZ0, 0), T(-BX, 1.3, (FZ + BZ0) / 2)), mat: "TOIT" },
        { geo: place(box(0.3, 2.6, FZ - BZ0, 0), T(BX, 1.3, (FZ + BZ0) / 2)), mat: "TOIT" },
        { geo: place(box(BX * 2, 0.12, FZ - BZ0, 0), T(0, 0.06, (FZ + BZ0) / 2)), mat: "ANTHRACITE" },
        { geo: place(box(BX * 2, 6.2, 0.8, 0), T(0, 3.1, FZ)), mat: "ANTHRACITE" },
        { geo: place(gable(5, 6.2, FZ, 7, 4.2, 0.6), new THREE.Matrix4()), mat: "ANTHRACITE" },
        { geo: place(box(2.8, 8.4, 2.8, 0), T(-BX, 4.2, FZ)), mat: "ANTHRACITE" },
        { geo: place(box(2.8, 8.4, 2.8, 0), T(BX, 4.2, FZ)), mat: "ANTHRACITE" },
        { geo: place(new THREE.ConeGeometry(2.2, 4.2, 4).rotateY(Math.PI / 4), T(-BX, 10.5, FZ)), mat: "TOIT" },
        { geo: place(new THREE.ConeGeometry(2.2, 4.2, 4).rotateY(Math.PI / 4), T(BX, 10.5, FZ)), mat: "TOIT" },
        { geo: place(box(9, 0.3, 3.5, 0), T(5, 0.15, 9.3)), mat: "BETON" },
        { geo: place(box(9, 0.2, 3.8, 0), T(5, 3.5, 9.3)), mat: "TOIT" },
      ],
    }
  },
}
