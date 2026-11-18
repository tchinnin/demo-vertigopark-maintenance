/**
 * TYP-01 « Grand huit à looping » (instance héros : Le Kraken).
 * Circuit ≈ 70 × 35 m, lift 30 m : gare, lift, première descente, looping, virage relevé, zone de bloc,
 * hélice, freins de fin de parcours. Train de 5 voitures en gare, au premier plan.
 */
import * as THREE from "three"
import { buildTrack, cp, type ControlPoint, type Track } from "../core/track.ts"
import { box, cylBetween, frameMatrix, local, place, sweep } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import { pieceName, r3, type ModelDefinition, type PieceSpec } from "../core/model.ts"
import { antiRollback, buildRails, buildSupports, DEFAULT_TRACK, liftChain, lodTrack } from "../kit/track.ts"
import { bogieWheels, coupling, guideWheels, lapBars, restraintJacks, seats, shoulderHarness } from "../kit/vehicle.ts"
import { cable, frictionBrake, gearbox, levelMatrix, magneticBrake, motor, pillowBearing, sensorBox, sprocket } from "../kit/mechanical.ts"
import { stationPlatform } from "../kit/site.ts"

/** Hauteur de la ligne médiane (centre des rails) en gare, et position de la gare. */
const STATION_Y = 1.1
const STATION_Z = 13

function controlPoints(): ControlPoint[] {
  const pts: ControlPoint[] = []
  // Gare (sens +x)
  pts.push(cp(-20, STATION_Y, STATION_Z), cp(-14, STATION_Y, STATION_Z), cp(-8, STATION_Y, STATION_Z), cp(-3, 1.2, STATION_Z))
  // Lift (~48°)
  pts.push(cp(2, 3.2, STATION_Z), cp(6, 7.7, STATION_Z), cp(14, 16.7, STATION_Z), cp(22, 25.7, STATION_Z))
  // Sommet et demi-tour à droite (vers -z)
  pts.push(cp(26.5, 29.4, STATION_Z), cp(30, 30.2, 12.6, { bank: 0.5 }), cp(33.6, 30.1, 10.6, { bank: 0.6 }), cp(34.6, 29.9, 8.5, { bank: 0.6 }), cp(33.4, 29.6, 5.6, { bank: 0.6 }), cp(30, 28.9, 4.1, { bank: 0.3 }))
  // Première descente (sens -x)
  pts.push(cp(25.5, 25.5, 4), cp(20.5, 16.5, 4), cp(15.5, 7, 4), cp(10.5, 2.2, 4), cp(5, 1.5, 4))
  // Looping vertical (ellipse rx 7 × ry 8,5, décalage latéral 4 → 0,5)
  const rx = 7, ry = 8.5, yb = 1.5, z0 = 4, dz = 3.5
  for (let deg = 0; deg < 360; deg += 30) {
    const t = (deg * Math.PI) / 180
    pts.push(cp(-rx * Math.sin(t), yb + ry * (1 - Math.cos(t)), z0 - (dz * deg) / 360, { loop: deg > 0 }))
  }
  // Sortie du looping, montée vers le virage relevé
  pts.push(cp(0, yb, 0.5), cp(-6, 1.7, 0.5), cp(-13, 3.8, 0.3, { bank: 0.3 }), cp(-19, 6.7, -0.2, { bank: 1 }))
  // Virage relevé (demi-tour à gauche, vers -z puis +x)
  pts.push(cp(-25.5, 8.4, -1.2, { bank: 1 }), cp(-29.8, 8.8, -5, { bank: 1 }), cp(-29.6, 8.9, -10.2, { bank: 1 }), cp(-25, 9, -13.2, { bank: 1 }), cp(-19, 9.1, -13.4, { bank: 0.3 }))
  // Zone de bloc (freins 01–02), à plat
  pts.push(cp(-11, 9.2, -13.4), cp(-3, 9.2, -13.4), cp(5, 9.1, -13.4), cp(13, 8.9, -13.3, { bank: 0.2 }), cp(19, 8.7, -13.1, { bank: 0.8 }))
  // Hélice : centre (24, -8), r 5, 1,5 tour, de 8,5 à 2,4 m
  const hc = { x: 24, z: -8 }, hr = 5, h0 = 8.5, h1 = 2.4
  for (let deg = -90 + 45; deg <= 450 - 45; deg += 45) {
    const t = (deg * Math.PI) / 180
    const k = (deg + 90) / 540
    pts.push(cp(hc.x + hr * Math.cos(t), h0 + (h1 - h0) * k, hc.z + hr * Math.sin(t), { bank: 1 }))
  }
  // Sortie d'hélice, retour à plat (freins de fin de parcours 03–04)
  pts.push(cp(24, h1, -3, { bank: 0.6 }), cp(17, 1.9, -3.1), cp(8, 1.5, -3.2), cp(-2, 1.4, -3.2), cp(-10, 1.4, -3.2), cp(-17, 1.4, -3.1))
  // Demi-tour de retour en gare : centre (-24, 5), r 8
  for (const deg of [0, 45, 90, 135, 180]) {
    const t = (deg * Math.PI) / 180
    pts.push(cp(-24 - 8 * Math.sin(t), 1.3 - (deg / 180) * 0.2, 5 - 8 * Math.cos(t), { bank: deg === 0 || deg === 180 ? 0.3 : 0.6 }))
  }
  return pts
}

/* ── Train ──────────────────────────────────────────────────────────── */

const CARS = 5
const CAR_L = 2.2
const PITCH = 2.8 // entraxe des voitures
const SPREAD = 1.3 // écartement supplémentaire entre voitures en vue éclatée
const ROWS = [0.42, -0.58]
const SEATS_Z = [-0.36, 0.36]
const AXLES = [-0.72, 0.72]
const two = (n: number) => String(n).padStart(2, "0")
const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)

function sideShape(lead: boolean): THREE.Shape {
  const s = new THREE.Shape()
  const front = CAR_L / 2
  s.moveTo(-front, 0.9)
  if (lead) {
    s.lineTo(front + 0.35, 0.9)
    s.quadraticCurveTo(front + 0.75, 0.95, front + 0.55, 1.35)
    s.quadraticCurveTo(front + 0.2, 1.7, front - 0.15, 1.5)
  } else {
    s.lineTo(front - 0.05, 0.9)
    s.quadraticCurveTo(front + 0.05, 1.2, front - 0.1, 1.38)
  }
  s.quadraticCurveTo(0, 1.52, -front + 0.15, 1.42)
  s.quadraticCurveTo(-front - 0.02, 1.38, -front, 0.9)
  return s
}

function carBody(m: THREE.Matrix4, lead: boolean): Item[] {
  const it: Item[] = []
  const P = (g: THREE.BufferGeometry, l: THREE.Matrix4) => place(g, at(m, l))
  it.push({ geo: P(box(2.0, 0.16, 1.1, 0.04), local(0, 0.52)), mat: "ANTHRACITE" })
  it.push({ geo: P(box(CAR_L - 0.05, 0.36, 1.5, 0.1), local(0, 0.8)), mat: "CAISSE" })
  for (const z of [-0.74, 0.74]) {
    const g = new THREE.ExtrudeGeometry(sideShape(lead), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 10 })
    g.translate(0, 0, -0.06)
    it.push({ geo: P(g, local(0, 0, z)), mat: "CAISSE" })
  }
  for (const x of ROWS) it.push({ geo: P(box(0.12, 0.38, 1.36, 0.05), local(x + 0.42, 1.08)), mat: "CAISSE" })
  if (lead) it.push({ geo: P(box(0.6, 0.45, 1.5, 0.15), local(CAR_L / 2 + 0.2, 1.05)), mat: "CAISSE" })
  it.push(...seats(m, ROWS, SEATS_Z))
  return it
}

function buildTrain(track: Track): { structure: GroupSpec[]; pieces: PieceSpec[] } {
  const sTrain = track.nearestS(-11.5, STATION_Y, STATION_Z)
  const structure: GroupSpec[] = []
  const pieces: PieceSpec[] = []
  const frames = []
  const shift: THREE.Vector3[] = []
  for (let i = 1; i <= CARS; i++) {
    const f = track.at(sTrain + (3 - i) * PITCH)
    frames.push(f)
    const m = frameMatrix(f)
    const sh = f.t.clone().multiplyScalar((3 - i) * SPREAD)
    shift.push(sh)
    const n = two(i)
    const ex = (dy: number, dz: number) => r3(sh.clone().add(new THREE.Vector3(0, dy, dz)))
    const jacks = restraintJacks(m, ROWS, 0.86)
    structure.push({ name: `S_CAISSE_V${n}`, items: [...carBody(m, i === 1), ...jacks.body], extras: { explode: r3(sh) } })
    pieces.push({ name: pieceName("wheels", `V${n}`), famille: "wheels", libelle: `Roues porteuses – voiture ${i}`, explode: ex(-0.7, 2.4), items: bogieWheels(m, { axles: AXLES }) })
    pieces.push({ name: pieceName("guide_wheels", `V${n}`), famille: "guide_wheels", libelle: `Roues de guidage – voiture ${i}`, explode: ex(-0.4, 3.4), items: guideWheels(m, { axles: AXLES }) })
    pieces.push({ name: pieceName("harness", `V${n}`), famille: "harness", libelle: `Harnais d'épaules – voiture ${i}`, explode: ex(1.7, 0.3), items: shoulderHarness(m, ROWS, SEATS_Z) })
    pieces.push({ name: pieceName("lap_bar", `V${n}`), famille: "lap_bar", libelle: `Barres ventrales – voiture ${i}`, explode: ex(0.9, 1.3), items: lapBars(m, ROWS, 1.2) })
    pieces.push({ name: pieceName("seals", `V${n}`), famille: "seals", libelle: `Joints des vérins de harnais – voiture ${i}`, explode: ex(0.8, 2.2), items: jacks.seals })
  }
  for (let k = 1; k < CARS; k++) {
    const sh = shift[k - 1]!.clone().add(shift[k]!).multiplyScalar(0.5).add(new THREE.Vector3(0, -0.5, 3.4))
    pieces.push({ name: pieceName("bearings", `A${two(k)}`), famille: "bearings", libelle: `Roulements d'attelage – voitures ${k} et ${k + 1}`, explode: r3(sh), items: coupling(frames[k - 1]!, frames[k]!, CAR_L / 2) })
  }
  return { structure, pieces }
}

/* ── Voie : lift, freins, station ───────────────────────────────────── */

function buildRideParts(track: Track): { structure: Item[]; pieces: PieceSpec[] } {
  const pieces: PieceSpec[] = []
  const structure: Item[] = []
  const add = (...vs: THREE.Vector3[]) => vs.reduce((a, v) => a.add(v), new THREE.Vector3())
  const sc = (v: THREE.Vector3, k: number) => v.clone().multiplyScalar(k)

  // Lift
  const s0 = track.nearestS(2.5, 3.7, STATION_Z)
  const s1 = track.nearestS(24.6, 28.6, STATION_Z)
  const mid = track.at((s0 + s1) / 2)
  // gouttière de chaîne
  structure.push({ geo: sweep(track, s0 - 0.5, s1 + 0.6, [[-0.14, -0.34], [0.14, -0.34], [0.14, -0.27], [-0.14, -0.27]], 1.2), mat: "ACIER" })
  pieces.push({ name: pieceName("lift_chain", "LIFT"), famille: "lift_chain", libelle: "Chaîne de lift", explode: r3(sc(mid.u, 1.4)), items: liftChain(track, s0, s1) })
  pieces.push({ name: pieceName("anti_rollback", "LIFT"), famille: "anti_rollback", libelle: "Cliquets anti-recul du lift", explode: r3(add(sc(mid.u, 0.9), sc(mid.r, -1.4))), items: antiRollback(track, s0, s1) })

  const sp = track.at(s1 + 0.4)
  const spm = frameMatrix(sp).multiply(local(0, -0.62))
  pieces.push({
    name: pieceName("bearings", "LIFT"),
    famille: "bearings",
    libelle: "Roulements du pignon de lift",
    explode: r3(add(sc(sp.u, 1.1), sc(sp.r, -1.2))),
    items: [...sprocket(spm), ...[-0.45, 0.45].flatMap((z) => pillowBearing(at(spm, local(0, -0.2, z)), { h: 0.2, r: 0.13 }))],
  })

  // Moteur + réducteur sur plateforme latérale, en tête de lift
  const motorPos = add(sp.p.clone(), sc(sp.u, -1.1), sc(sp.r, 1.5))
  const lm = levelMatrix(motorPos, sp.t)
  pieces.push({ name: pieceName("motor", "LIFT"), famille: "motor", libelle: "Moteur de lift", explode: r3(add(sc(sp.r, 2.4), new THREE.Vector3(0, 1, 0))), items: motor(at(lm, local(0, 0.05, 0.5)), { radius: 0.4, length: 1.0 }) })
  pieces.push({ name: pieceName("gearbox", "LIFT"), famille: "gearbox", libelle: "Réducteur de lift", explode: r3(add(sc(sp.r, 1.2), new THREE.Vector3(0, 1.6, 0))), items: gearbox(at(lm, local(0, 0.05, -0.45)), { size: 0.75 }) })
  structure.push({ geo: place(box(1.6, 0.1, 2.2, 0.03), at(lm, local(0, 0, 0.05))), mat: "ACIER" })
  const lr = new THREE.Vector3().setFromMatrixColumn(lm, 2) // côté droit du repère à niveau
  structure.push({ geo: cylBetween(add(motorPos.clone(), sc(lr, -0.8)), add(sp.p.clone(), sc(sp.u, -0.5)), 0.07, 8), mat: "ACIER" })
  structure.push({ geo: cylBetween(new THREE.Vector3(motorPos.x, 0, motorPos.z), motorPos, 0.18, 10), mat: "SUPPORT" })
  // armoire électrique + câble d'alimentation (structure : la famille câbles n'existe pas sur ce type)
  const cab = new THREE.Vector3(motorPos.x + 2.5, 0, motorPos.z + 2.5)
  structure.push({ geo: place(box(1.2, 1.8, 0.6, 0.05), new THREE.Matrix4().makeTranslation(cab.x, 0.9, cab.z)), mat: "ANTHRACITE" })
  structure.push(
    ...cable([
      new THREE.Vector3(cab.x - 0.3, 1.0, cab.z - 0.3),
      new THREE.Vector3(cab.x - 0.4, 0.12, cab.z - 0.6),
      new THREE.Vector3(motorPos.x + 0.35, 0.12, motorPos.z + 0.25),
      new THREE.Vector3(motorPos.x + 0.3, motorPos.y - 0.4, motorPos.z + 0.25),
      new THREE.Vector3(motorPos.x + 0.3, motorPos.y + 0.3, motorPos.z + 0.25),
    ], { radius: 0.07, mat: "ANTHRACITE" }),
  )
  // capteurs de fin de lift
  pieces.push({
    name: pieceName("sensors", "LIFT"),
    famille: "sensors",
    libelle: "Capteurs de position du lift",
    explode: r3(add(sc(mid.u, 0.8), sc(mid.r, 1.4))),
    items: [s1 - 1, s1 - 6].flatMap((s) => sensorBox(frameMatrix(track.at(s)).multiply(local(0, -0.1, 0.8)))),
  })

  // Freins magnétiques : bloc (01–02) et fin de parcours (03–04)
  const brakes: [string, number, string][] = [
    ["01", track.nearestS(-10.5, 9.2, -13.4), "Freins magnétiques – zone de bloc, segment 1"],
    ["02", track.nearestS(-6.5, 9.2, -13.4), "Freins magnétiques – zone de bloc, segment 2"],
    ["03", track.nearestS(-6, 1.4, -3.2), "Freins magnétiques – fin de parcours, segment 1"],
    ["04", track.nearestS(-10.5, 1.4, -3.2), "Freins magnétiques – fin de parcours, segment 2"],
  ]
  for (const [n, s, libelle] of brakes) {
    const f = track.at(s)
    pieces.push({ name: pieceName("magnetic_brakes", n), famille: "magnetic_brakes", libelle, explode: r3(sc(f.u, 1.6)), items: magneticBrake(frameMatrix(f)) })
  }
  // Capteurs de bloc (+ câble vers la cabine, en structure)
  const sA = brakes[0]![1] - 2, sB = brakes[1]![1] + 2
  pieces.push({
    name: pieceName("sensors", "BLOC"),
    famille: "sensors",
    libelle: "Capteurs de la zone de bloc",
    explode: [0, 1.2, -1],
    items: [sA, sB].flatMap((s) => sensorBox(frameMatrix(track.at(s)).multiply(local(0, -0.1, -0.78)))),
  })
  const fB = track.at(sB)
  const pB = fB.p.clone().addScaledVector(fB.u, -0.45).addScaledVector(fB.r, -0.75)
  structure.push(...cable([pB, new THREE.Vector3(pB.x + 0.5, pB.y - 2, pB.z - 0.3), new THREE.Vector3(pB.x + 0.6, 0.1, pB.z - 0.5), new THREE.Vector3(pB.x + 3, 0.1, -9), new THREE.Vector3(9, 0.1, -1), new THREE.Vector3(9, 0.1, 7.5), new THREE.Vector3(-1.6, 0.1, 7.8)], { radius: 0.06, mat: "ANTHRACITE" }))

  // Station : freins à friction en entrée de gare + moteur des pneus de transfert en sortie
  const fb = track.at(track.nearestS(-19.2, STATION_Y, STATION_Z))
  pieces.push({ name: pieceName("friction_brakes", "GARE"), famille: "friction_brakes", libelle: "Freins à friction de la gare", explode: [-1.5, 0.4, 2.6], items: frictionBrake(frameMatrix(fb), { length: 1.8, calipers: 3 }) })
  const st = track.at(track.nearestS(-1, STATION_Y + 0.1, STATION_Z))
  const stm = frameMatrix(st)
  const drive: Item[] = []
  for (const x of [-0.8, 0, 0.8]) {
    for (const z of [-0.2, 0.2]) drive.push({ geo: place(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 20), at(stm, local(x, -0.18, z))), mat: "PIECE_SOMBRE" })
    drive.push({ geo: place(box(0.36, 0.34, 0.34, 0.05), at(stm, local(x, -0.5, 0.42))), mat: "PIECE_ACIER" })
  }
  drive.push({ geo: place(box(2.2, 0.08, 0.9, 0.02), at(stm, local(0, -0.32, 0.1))), mat: "PIECE_ACIER" })
  pieces.push({ name: pieceName("motor", "STATION"), famille: "motor", libelle: "Moteur de station (pneus de transfert)", explode: [1.6, 0.6, 2.4], items: drive })

  return { structure, pieces }
}

/* ── Définition ─────────────────────────────────────────────────────── */

export const model: ModelDefinition = {
  code: "TYP-01",
  build() {
    const track = buildTrack(controlPoints())
    const train = buildTrain(track)
    const ride = buildRideParts(track)
    const station: GroupSpec = { name: "S_GARE", items: stationPlatform({ x0: -21, x1: -1, trackZ: STATION_Z, trackY: STATION_Y, side: -1, depth: 4.45 }) }
    return {
      structure: [...buildRails(track, DEFAULT_TRACK), buildSupports(track, DEFAULT_TRACK), station, ...train.structure, { name: "S_LIFT", items: ride.structure }],
      pieces: [...train.pieces, ...ride.pieces],
      cameras: [
        { name: "CAM_GLOBAL", position: [-34, 36, 66], target: [3, 8, 0] },
        { name: "CAM_TRAIN", position: [-1, 10, 30], target: [-11.5, 1.8, 13] },
        { name: "CAM_LIFT", position: [6, 32, 36], target: [15, 16, 11] },
        { name: "CAM_FREINS", position: [-6, 22, -33], target: [-8, 5, -8] },
      ],
      lod: [
        ...lodTrack(track),
        { geo: place(box(20, 4.3, 5, 0), new THREE.Matrix4().makeTranslation(-11, 2.15, 10)), mat: "BETON" },
        { geo: place(box(14, 1, 1.5, 0), new THREE.Matrix4().makeTranslation(-11.5, STATION_Y + 0.6, STATION_Z)), mat: "CAISSE" },
      ],
    }
  },
}
