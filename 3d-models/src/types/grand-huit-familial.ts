/**
 * TYP-02 « Grand huit familial ».
 * Circuit ≈ 45 × 25 m, lift 14 m, sans inversion : gare, lift, demi-tour au sommet, première descente,
 * deux bosses (camelbacks), virage relevé, zone de bloc, petite bosse, hélice, freins de fin de parcours,
 * demi-tour de retour en gare (sous le virage relevé). Train de 4 voitures (2 rangées × 2 places,
 * barres ventrales uniquement), en gare au premier plan.
 */
import * as THREE from "three"
import { buildTrack, cp, type ControlPoint, type Track } from "../core/track.ts"
import { box, cylBetween, frameMatrix, local, place, sweep } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import { pieceName, r3, type ModelDefinition, type PieceSpec } from "../core/model.ts"
import { antiRollback, buildRails, buildSupports, liftChain, lodTrack, type TrackStyle } from "../kit/track.ts"
import { bogieWheels, coupling, guideWheels, lapBars, restraintJacks, seats } from "../kit/vehicle.ts"
import { cable, frictionBrake, gearbox, levelMatrix, magneticBrake, motor, pillowBearing, sensorBox, sprocket } from "../kit/mechanical.ts"
import { stationPlatform } from "../kit/site.ts"

const STATION_Y = 1.1
const STATION_Z = 9

/** Voie plus légère que celle du Kraken. */
const FAMILY_TRACK: TrackStyle = { gauge: 0.55, railR: 0.07, spineY: -0.42, spineR: 0.15, tieSpacing: 1.2, supportSpacing: 4.5 }

/** Points d'un arc de cercle horizontal (angles en degrés, 0 = +x, 90 = +z), hauteur interpolée. */
function arc(cx: number, cz: number, r: number, a0: number, a1: number, step: number, y0: number, y1: number, bank: number): ControlPoint[] {
  const out: ControlPoint[] = []
  const n = Math.max(1, Math.round(Math.abs(a1 - a0) / step))
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180
    out.push(cp(cx + r * Math.cos(a), y0 + ((y1 - y0) * i) / n, cz + r * Math.sin(a), { bank }))
  }
  return out
}

function controlPoints(): ControlPoint[] {
  const pts: ControlPoint[] = []
  // Gare (sens +x)
  pts.push(cp(-12, STATION_Y, STATION_Z), cp(-7, STATION_Y, STATION_Z), cp(-2.5, STATION_Y, STATION_Z), cp(0, 1.25, STATION_Z))
  // Lift (~42°)
  pts.push(cp(2.2, 2.4, STATION_Z), cp(4, 4.0, STATION_Z), cp(8, 7.6, STATION_Z), cp(11.5, 10.8, STATION_Z), cp(13.6, 12.6, STATION_Z))
  // Sommet + demi-tour à droite (vers −z), centre (16, 6), r 3
  pts.push(cp(15.2, 13.6, STATION_Z), ...arc(16.2, 6, 3, 90, -90, 45, 14.0, 13.6, 0.35).slice(1))
  // Première descente (sens −x)
  pts.push(cp(13.8, 12.6, 3), cp(11, 9.2, 3), cp(8, 4.8, 3), cp(5.5, 2.1, 3), cp(3, 1.5, 3))
  // Bosse 1 (camelback) et creux
  pts.push(cp(0.5, 2.9, 3), cp(-2.2, 5.6, 3), cp(-4.3, 6.6, 3), cp(-6.4, 5.6, 3), cp(-8.6, 3.6, 3), cp(-10.6, 3.3, 3), cp(-12.8, 4.6, 3))
  // Virage relevé (demi-tour à droite, vers −z puis +x), centre (−16.5, −3), r 6
  pts.push(...arc(-16.5, -3, 6, 90, 270, 36, 5.6, 4.9, 1))
  // Zone de bloc à plat (freins 01–02)
  pts.push(cp(-12, 4.85, -9), cp(-8, 4.8, -9), cp(-4.5, 4.8, -9))
  // Petite bosse
  pts.push(cp(-1.5, 3.6, -9.2), cp(1.5, 3.4, -9.4), cp(4.5, 5.3, -9.5), cp(7.5, 5.6, -9.5), cp(10.5, 5.1, -9.5))
  // Hélice : centre (15, −5), r 4,5, 1,5 tour, descendant de 5,0 à 1,75
  pts.push(...arc(15, -5, 4.5, -90, 450, 45, 5.0, 1.75, 1))
  // Retour à plat : freins de fin de parcours 03–04
  pts.push(cp(11, 1.35, -0.5), cp(5, 1.3, -0.5), cp(-1, 1.3, -0.5), cp(-7, 1.3, -0.5))
  // Demi-tour de retour en gare : centre (−13, 4,25), r 4,75
  pts.push(...arc(-13, 4.25, 4.75, -90, -270, 45, 1.25, 1.15, 0.4).slice(0, -1))
  return pts
}

/* ── Train ──────────────────────────────────────────────────────────── */

const CARS = 4
const CAR_L = 1.9
const PITCH = 2.45
const SPREAD = 1.3
const ROWS = [0.38, -0.52]
const SEATS_Z = [-0.33, 0.33]
const AXLES = [-0.62, 0.62]
const two = (n: number) => String(n).padStart(2, "0")
const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)

function sideShape(lead: boolean): THREE.Shape {
  const s = new THREE.Shape()
  const front = CAR_L / 2
  s.moveTo(-front, 0.88)
  if (lead) {
    s.lineTo(front + 0.3, 0.88)
    s.quadraticCurveTo(front + 0.7, 0.92, front + 0.5, 1.28)
    s.quadraticCurveTo(front + 0.2, 1.55, front - 0.1, 1.42)
  } else {
    s.lineTo(front - 0.05, 0.88)
    s.quadraticCurveTo(front + 0.05, 1.15, front - 0.1, 1.32)
  }
  s.quadraticCurveTo(0, 1.4, -front + 0.15, 1.34)
  s.quadraticCurveTo(-front - 0.02, 1.3, -front, 0.88)
  return s
}

function carBody(m: THREE.Matrix4, lead: boolean): Item[] {
  const it: Item[] = []
  const P = (g: THREE.BufferGeometry, l: THREE.Matrix4) => place(g, at(m, l))
  it.push({ geo: P(box(1.75, 0.14, 1.0, 0.04), local(0, 0.52)), mat: "ANTHRACITE" })
  it.push({ geo: P(box(CAR_L - 0.05, 0.34, 1.42, 0.1), local(0, 0.78)), mat: "CAISSE" })
  for (const z of [-0.7, 0.7]) {
    const g = new THREE.ExtrudeGeometry(sideShape(lead), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 8 })
    g.translate(0, 0, -0.05)
    it.push({ geo: P(g, local(0, 0, z)), mat: "CAISSE" })
  }
  // dossiers hauts (pas de harnais) + appui-tête
  for (const x of ROWS) it.push({ geo: P(box(0.1, 0.34, 1.3, 0.04), local(x + 0.4, 1.06)), mat: "CAISSE" })
  if (lead) it.push({ geo: P(box(0.5, 0.36, 1.4, 0.14), local(CAR_L / 2 + 0.18, 1.0)), mat: "CAISSE" })
  it.push(...seats(m, ROWS, SEATS_Z, { floorY: 0.95 }))
  return it
}

function buildTrain(track: Track): { structure: GroupSpec[]; pieces: PieceSpec[] } {
  const sTrain = track.nearestS(-6.8, STATION_Y, STATION_Z)
  const structure: GroupSpec[] = []
  const pieces: PieceSpec[] = []
  const frames = []
  const shift: THREE.Vector3[] = []
  const mid = (CARS + 1) / 2
  for (let i = 1; i <= CARS; i++) {
    const f = track.at(sTrain + (mid - i) * PITCH)
    frames.push(f)
    const m = frameMatrix(f)
    const sh = f.t.clone().multiplyScalar((mid - i) * SPREAD)
    shift.push(sh)
    const n = two(i)
    const ex = (dy: number, dz: number) => r3(sh.clone().add(new THREE.Vector3(0, dy, dz)))
    const jacks = restraintJacks(m, ROWS, 0.8, { floorY: 0.95 })
    structure.push({ name: `S_CAISSE_V${n}`, items: [...carBody(m, i === 1), ...jacks.body], extras: { explode: r3(sh) } })
    pieces.push({ name: pieceName("wheels", `V${n}`), famille: "wheels", libelle: `Roues porteuses – voiture ${i}`, explode: ex(-0.8, 2.4), items: bogieWheels(m, { axles: AXLES, radius: 0.15 }) })
    pieces.push({ name: pieceName("guide_wheels", `V${n}`), famille: "guide_wheels", libelle: `Roues de guidage – voiture ${i}`, explode: ex(-0.5, 3.4), items: guideWheels(m, { axles: AXLES }) })
    pieces.push({ name: pieceName("lap_bar", `V${n}`), famille: "lap_bar", libelle: `Barres ventrales – voiture ${i}`, explode: ex(1.4, 0.8), items: lapBars(m, ROWS, 1.15, { floorY: 0.95 }) })
    pieces.push({ name: pieceName("seals", `V${n}`), famille: "seals", libelle: `Joints des vérins de barres – voiture ${i}`, explode: ex(0.9, 2.0), items: jacks.seals })
  }
  const couplings: Item[] = []
  for (let k = 1; k < CARS; k++) couplings.push(...coupling(frames[k - 1]!, frames[k]!, CAR_L / 2))
  pieces.push({ name: pieceName("bearings", "ATTELAGES"), famille: "bearings", libelle: "Roulements d'attelage du train", explode: [0, -0.6, 3.6], items: couplings })
  return { structure, pieces }
}

/* ── Voie : lift, freins, station ───────────────────────────────────── */

function buildRideParts(track: Track): { structure: Item[]; pieces: PieceSpec[] } {
  const pieces: PieceSpec[] = []
  const structure: Item[] = []
  const add = (...vs: THREE.Vector3[]) => vs.reduce((a, v) => a.add(v), new THREE.Vector3())
  const sc = (v: THREE.Vector3, k: number) => v.clone().multiplyScalar(k)

  // Lift
  const s0 = track.nearestS(2.4, 2.6, STATION_Z)
  const s1 = track.nearestS(13.4, 12.4, STATION_Z)
  const mid = track.at((s0 + s1) / 2)
  structure.push({ geo: sweep(track, s0 - 0.5, s1 + 0.5, [[-0.14, -0.3], [0.14, -0.3], [0.14, -0.24], [-0.14, -0.24]], 1.2), mat: "ACIER" })
  pieces.push({ name: pieceName("lift_chain", "LIFT"), famille: "lift_chain", libelle: "Chaîne de lift", explode: r3(sc(mid.u, 1.4)), items: liftChain(track, s0, s1) })
  pieces.push({ name: pieceName("anti_rollback", "LIFT"), famille: "anti_rollback", libelle: "Cliquets anti-recul du lift", explode: r3(add(sc(mid.u, 0.9), sc(mid.r, -1.4))), items: antiRollback(track, s0, s1) })

  const sp = track.at(s1 + 0.35)
  const spm = frameMatrix(sp).multiply(local(0, -0.56))
  pieces.push({
    name: pieceName("bearings", "LIFT"),
    famille: "bearings",
    libelle: "Roulements du pignon de lift",
    explode: r3(add(sc(sp.u, 1.1), sc(sp.r, -1.3))),
    items: [...sprocket(spm, { radius: 0.36, teeth: 16 }), ...[-0.42, 0.42].flatMap((z) => pillowBearing(at(spm, local(0, -0.2, z)), { h: 0.2, r: 0.12 }))],
  })

  // Moteur + réducteur sur plateforme latérale (côté +z, vers la caméra), en tête de lift
  const motorPos = add(sp.p.clone(), sc(sp.u, -1.0), sc(sp.r, 1.45))
  const lm = levelMatrix(motorPos, sp.t)
  pieces.push({ name: pieceName("motor", "LIFT"), famille: "motor", libelle: "Moteur de lift", explode: r3(add(sc(sp.r, 2.2), new THREE.Vector3(0, 1, 0))), items: motor(at(lm, local(0, 0.05, 0.45)), { radius: 0.34, length: 0.85 }) })
  pieces.push({ name: pieceName("gearbox", "LIFT"), famille: "gearbox", libelle: "Réducteur de lift", explode: r3(add(sc(sp.r, 1.1), new THREE.Vector3(0, 1.6, 0))), items: gearbox(at(lm, local(0, 0.05, -0.42)), { size: 0.65 }) })
  structure.push({ geo: place(box(1.4, 0.1, 2.0, 0.03), at(lm, local(0, 0, 0.05))), mat: "ACIER" })
  const lr = new THREE.Vector3().setFromMatrixColumn(lm, 2)
  structure.push({ geo: cylBetween(add(motorPos.clone(), sc(lr, -0.75)), add(sp.p.clone(), sc(sp.u, -0.45)), 0.06, 8), mat: "ACIER" })
  structure.push({ geo: cylBetween(new THREE.Vector3(motorPos.x, 0, motorPos.z), motorPos, 0.16, 10), mat: "SUPPORT" })
  // armoire électrique au pied du lift + câble
  const cab = new THREE.Vector3(motorPos.x - 1.5, 0, motorPos.z + 2.2)
  structure.push({ geo: place(box(1.1, 1.6, 0.55, 0.05), new THREE.Matrix4().makeTranslation(cab.x, 0.8, cab.z)), mat: "ANTHRACITE" })
  structure.push(
    ...cable([
      new THREE.Vector3(cab.x + 0.3, 0.9, cab.z - 0.28),
      new THREE.Vector3(cab.x + 0.4, 0.1, cab.z - 0.6),
      new THREE.Vector3(motorPos.x + 0.25, 0.1, motorPos.z + 0.3),
      new THREE.Vector3(motorPos.x + 0.22, motorPos.y - 0.5, motorPos.z + 0.22),
      new THREE.Vector3(motorPos.x + 0.22, motorPos.y + 0.2, motorPos.z + 0.22),
    ], { radius: 0.06, mat: "ANTHRACITE" }),
  )
  pieces.push({
    name: pieceName("sensors", "LIFT"),
    famille: "sensors",
    libelle: "Capteurs de position du lift",
    explode: r3(add(sc(mid.u, 0.8), sc(mid.r, 1.4))),
    items: [s1 - 1, s1 - 5].flatMap((s) => sensorBox(frameMatrix(track.at(s)).multiply(local(0, -0.1, 0.78)))),
  })

  // Freins magnétiques : bloc (01–02) et fin de parcours (03–04)
  const brakes: [string, number, string][] = [
    ["01", track.nearestS(-10.2, 4.8, -9), "Freins magnétiques – zone de bloc, segment 1"],
    ["02", track.nearestS(-6.6, 4.8, -9), "Freins magnétiques – zone de bloc, segment 2"],
    ["03", track.nearestS(4.5, 1.3, -0.5), "Freins magnétiques – fin de parcours, segment 1"],
    ["04", track.nearestS(0.9, 1.3, -0.5), "Freins magnétiques – fin de parcours, segment 2"],
  ]
  for (const [n, s, libelle] of brakes) {
    const f = track.at(s)
    pieces.push({ name: pieceName("magnetic_brakes", n), famille: "magnetic_brakes", libelle, explode: r3(sc(f.u, 1.6)), items: magneticBrake(frameMatrix(f), { length: 2.4 }) })
  }
  const sA = brakes[0]![1] - 2, sB = brakes[1]![1] + 2
  pieces.push({
    name: pieceName("sensors", "BLOC"),
    famille: "sensors",
    libelle: "Capteurs de la zone de bloc",
    explode: [0, 1.3, -1.2],
    items: [sA, sB].flatMap((s) => sensorBox(frameMatrix(track.at(s)).multiply(local(0, -0.1, -0.76)))),
  })
  const fB = track.at(sB)
  const pB = fB.p.clone().addScaledVector(fB.u, -0.4).addScaledVector(fB.r, -0.72)
  structure.push(...cable([pB, new THREE.Vector3(pB.x + 0.3, pB.y - 2, pB.z - 0.2), new THREE.Vector3(pB.x + 0.4, 0.1, pB.z - 0.4), new THREE.Vector3(pB.x + 3, 0.1, -10.8), new THREE.Vector3(-3, 0.1, -10.8)], { radius: 0.05, mat: "ANTHRACITE" }))
  structure.push({ geo: place(box(0.9, 1.3, 0.5, 0.05), new THREE.Matrix4().makeTranslation(-3.4, 0.65, -10.8)), mat: "ANTHRACITE" })

  // Gare : freins à friction en entrée + moteur des pneus de transfert en sortie
  const fb = track.at(track.nearestS(-12.4, STATION_Y, STATION_Z))
  pieces.push({ name: pieceName("friction_brakes", "GARE"), famille: "friction_brakes", libelle: "Freins à friction de la gare", explode: [-1.5, 0.4, 2.6], items: frictionBrake(frameMatrix(fb), { length: 1.6, calipers: 3 }) })
  const st = track.at(track.nearestS(-0.6, STATION_Y + 0.1, STATION_Z))
  const stm = frameMatrix(st)
  const drive: Item[] = []
  for (const x of [-0.7, 0.1]) {
    for (const z of [-0.2, 0.2]) drive.push({ geo: place(new THREE.CylinderGeometry(0.22, 0.22, 0.15, 20), at(stm, local(x, -0.17, z))), mat: "PIECE_SOMBRE" })
    drive.push({ geo: place(box(0.34, 0.32, 0.32, 0.05), at(stm, local(x, -0.47, 0.4))), mat: "PIECE_ACIER" })
  }
  drive.push({ geo: place(box(1.5, 0.08, 0.85, 0.02), at(stm, local(-0.3, -0.3, 0.1))), mat: "PIECE_ACIER" })
  pieces.push({ name: pieceName("motor", "GARE"), famille: "motor", libelle: "Moteur de gare (pneus de transfert)", explode: [1.4, 0.6, 2.4], items: drive })

  return { structure, pieces }
}

/* ── Définition ─────────────────────────────────────────────────────── */

export const model: ModelDefinition = {
  code: "TYP-02",
  build() {
    const track = buildTrack(controlPoints(), { bankSpeed: 10 })
    const train = buildTrain(track)
    const ride = buildRideParts(track)
    const station: GroupSpec = { name: "S_GARE", items: stationPlatform({ x0: -13.5, x1: 0.5, trackZ: STATION_Z, trackY: STATION_Y, side: -1, depth: 3.4, roofHeight: 3.1 }) }
    return {
      structure: [...buildRails(track, FAMILY_TRACK), buildSupports(track, FAMILY_TRACK), station, ...train.structure, { name: "S_LIFT", items: ride.structure }],
      pieces: [...train.pieces, ...ride.pieces],
      cameras: [
        { name: "CAM_GLOBAL", position: [-25, 31, 41], target: [0, 3, -1] },
        { name: "CAM_TRAIN", position: [1, 7.5, 21], target: [-6.8, 1.6, 9] },
        { name: "CAM_LIFT", position: [3, 18, 26], target: [10, 9, 8] },
        { name: "CAM_FREINS", position: [-14, 14, -24], target: [-4, 3.5, -6] },
      ],
      lod: [
        ...lodTrack(track, { radius: 0.38, columnSpacing: 7 }),
        { geo: place(box(14, 3.8, 4, 0), new THREE.Matrix4().makeTranslation(-6.5, 1.9, 6.3)), mat: "BETON" },
        { geo: place(box(9.5, 0.9, 1.4, 0), new THREE.Matrix4().makeTranslation(-6.2, STATION_Y + 0.6, STATION_Z)), mat: "CAISSE" },
      ],
    }
  },
}
