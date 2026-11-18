/**
 * TYP-14 « Petit train ».
 * Circuit au sol ≈ 35 × 20 m, voie étroite (60 cm) : boucle fermée avec S sur la voie arrière, gare
 * avec auvent sur la ligne droite avant, tunnel voûté sur la boucle est. Train : locomotive de style
 * vapeur (chaudière, cabine, cheminée), tender moteur ouvert (moteur de traction + réducteur visibles)
 * et 3 voitures ouvertes à banquettes, en gare au premier plan.
 */
import * as THREE from "three"
import { buildTrack, cp, type ControlPoint, type Track } from "../core/track.ts"
import { box, cylFwd, cylSide, cylUp, frameMatrix, local, place, sweep, type Frame } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import { pieceName, r3, type ModelDefinition, type PieceSpec } from "../core/model.ts"
import { lodTrack } from "../kit/track.ts"
import { coupling } from "../kit/vehicle.ts"
import { frictionBrake, gearbox, motor, sensorBox } from "../kit/mechanical.ts"

/** Hauteur du dessus des rails (ligne médiane de la voie). */
const RAIL_Y = 0.45
const GAUGE = 0.3 // demi-écartement
const STATION_Z = 8
const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)
const two = (n: number) => String(n).padStart(2, "0")

function arc(cx: number, cz: number, r: number, a0: number, a1: number, step: number): ControlPoint[] {
  const out: ControlPoint[] = []
  const n = Math.max(1, Math.round(Math.abs(a1 - a0) / step))
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180
    out.push(cp(cx + r * Math.cos(a), RAIL_Y, cz + r * Math.sin(a)))
  }
  return out
}

function controlPoints(): ControlPoint[] {
  const y = RAIL_Y
  return [
    // Ligne droite de la gare (sens +x)
    cp(-5, y, STATION_Z), cp(0, y, STATION_Z), cp(5, y, STATION_Z),
    // Boucle est (sous le tunnel), centre (9, −0,5), r 8,5
    ...arc(9, -0.5, 8.5, 90, -90, 22.5),
    // Voie arrière en S
    cp(5, y, -9.1), cp(1.5, y, -7.6), cp(-2, y, -7.2), cp(-5.5, y, -8.6),
    // Boucle ouest, centre (−9, −0,5), r 8,5
    ...arc(-9, -0.5, 8.5, 270, 90, 22.5),
  ]
}

/* ── Voie ───────────────────────────────────────────────────────────── */

function buildRailway(track: Track): GroupSpec[] {
  const L = track.length
  const rail = (s: number): [number, number][] => [[s - 0.035, -0.1], [s + 0.035, -0.1], [s + 0.035, 0], [s - 0.035, 0]]
  const rails: Item[] = [
    { geo: sweep(track, 0, L, rail(-GAUGE), 0.5, true), mat: "RAIL" },
    { geo: sweep(track, 0, L, rail(GAUGE), 0.5, true), mat: "RAIL" },
  ]
  const ballast: Item[] = [{ geo: sweep(track, 0, L, [[-0.8, -RAIL_Y], [0.8, -RAIL_Y], [0.58, -0.17], [-0.58, -0.17]], 0.6, true), mat: "BETON" }]
  const sleepers: Item[] = []
  for (let s = 0; s < L; s += 0.6) sleepers.push({ geo: place(box(0.18, 0.07, 0.95, 0), frameMatrix(track.at(s)).multiply(local(0, -0.135))), mat: "ANTHRACITE" })
  return [
    { name: "S_RAILS", items: rails },
    { name: "S_BALLAST", items: ballast },
    { name: "S_TRAVERSES", items: sleepers },
  ]
}

/** Tunnel voûté balayé le long de la voie entre s0 et s1, avec portails. */
function buildTunnel(track: Track, s0: number, s1: number): Item[] {
  const g = -RAIL_Y
  const prof: [number, number][] = []
  const wo = 1.6, wi = 1.25, hw = 1.35 // demi-largeurs extérieure / intérieure, hauteur des piédroits
  // talus extérieur (butte) puis voûte
  prof.push([2.6, g], [2.1, 0.2], [wo, hw])
  for (let i = 1; i < 10; i++) {
    const a = (i / 10) * Math.PI
    prof.push([wo * Math.cos(a), hw + wo * 0.85 * Math.sin(a)])
  }
  prof.push([-wo, hw], [-2.1, 0.2], [-2.6, g], [-wi, g], [-wi, hw])
  for (let i = 1; i < 10; i++) {
    const a = Math.PI - (i / 10) * Math.PI
    prof.push([wi * Math.cos(a), hw + wi * 0.85 * Math.sin(a)])
  }
  prof.push([wi, hw], [wi, g])
  const items: Item[] = [{ geo: sweep(track, s0, s1, prof, 0.5), mat: "BETON" }]
  // portails : cadre en arc + fronton
  for (const s of [s0, s1]) {
    const m = frameMatrix(track.at(s))
    const sh = new THREE.Shape()
    sh.moveTo(2.0, g)
    sh.lineTo(1.9, 2.9)
    sh.lineTo(-1.9, 2.9)
    sh.lineTo(-2.0, g)
    sh.lineTo(-wi, g)
    sh.lineTo(-wi, hw)
    sh.absellipse(0, hw, wi, wi * 0.85, Math.PI, 0, true, 0)
    sh.lineTo(wi, g)
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1, curveSegments: 14 })
    geo.translate(0, 0, -0.15)
    // forme dans le plan (côté, haut) → repère voie : x_forme = côté (+z local), y = haut
    const rot = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0))
    items.push({ geo: place(geo, at(m, rot)), mat: "ANTHRACITE" })
    items.push({ geo: place(box(0.45, 0.22, 4.2, 0.05), at(m, local(0, 2.95))), mat: "TOIT" })
  }
  return items
}

/* ── Train ──────────────────────────────────────────────────────────── */

interface Vehicle {
  kind: "loco" | "tender" | "wagon"
  len: number
  axles: number[]
  wheelR: number
}

const CONSIST: Vehicle[] = [
  { kind: "loco", len: 3.0, axles: [0.95, 0.25, -0.45], wheelR: 0.3 },
  { kind: "tender", len: 1.7, axles: [0.45, -0.45], wheelR: 0.21 },
  { kind: "wagon", len: 2.4, axles: [0.75, -0.75], wheelR: 0.21 },
  { kind: "wagon", len: 2.4, axles: [0.75, -0.75], wheelR: 0.21 },
  { kind: "wagon", len: 2.4, axles: [0.75, -0.75], wheelR: 0.21 },
]
const GAP = 0.4

/** Roue à rayons (locomotive) d'axe côté (+z) : jante torique, rayons, moyeu, contrepoids. */
function spokedWheel(m: THREE.Matrix4, r: number, out: number): Item[] {
  const it: Item[] = [
    { geo: place(new THREE.TorusGeometry(r - 0.035, 0.04, 8, 28), m), mat: "PIECE_CLAIR" },
    { geo: place(cylSide(r - 0.05, 0.035, 24), at(m, local(0, 0, -out * 0.02))), mat: "PIECE_SOMBRE" },
    { geo: place(cylSide(0.075, 0.12, 14), at(m, local(0, 0, out * 0.03))), mat: "PIECE_ACIER" },
    { geo: place(box(r * 0.6, r * 0.32, 0.05, 0.01), at(m, local(0, -r * 0.55, out * 0.025))), mat: "PIECE_ACIER" },
  ]
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI
    it.push({ geo: place(box(r * 1.85, 0.035, 0.03, 0), at(m, local(0, 0, out * 0.015, 0, 0, a))), mat: "PIECE_CLAIR" })
  }
  return it
}

/** Roue pleine (tender, voitures) d'axe côté : disque + bandage + moyeu. */
function discWheel(m: THREE.Matrix4, r: number, out: number): Item[] {
  return [
    { geo: place(cylSide(r, 0.08, 22), m), mat: "PIECE_CLAIR" },
    { geo: place(cylSide(r * 0.72, 0.1, 18), at(m, local(0, 0, out * 0.01))), mat: "PIECE_SOMBRE" },
    { geo: place(cylSide(0.06, 0.14, 12), at(m, local(0, 0, out * 0.03))), mat: "PIECE_ACIER" },
  ]
}

function vehicleWheels(m: THREE.Matrix4, v: Vehicle): Item[] {
  const it: Item[] = []
  for (const x of v.axles) {
    it.push({ geo: place(cylSide(0.04, GAUGE * 2 + 0.08, 8), at(m, local(x, v.wheelR))), mat: "PIECE_ACIER" })
    for (const s of [-1, 1]) {
      const wm = at(m, local(x, v.wheelR, s * (GAUGE + 0.05)))
      it.push(...(v.kind === "loco" ? spokedWheel(wm, v.wheelR, s) : discWheel(wm, v.wheelR, s)))
    }
  }
  if (v.kind === "loco") {
    // bielles d'accouplement + bielle motrice
    for (const s of [-1, 1]) {
      const z = s * (GAUGE + 0.16)
      it.push({ geo: place(box(1.5, 0.07, 0.04, 0.015), at(m, local(0.25, v.wheelR + 0.1, z))), mat: "PIECE_ACIER" })
      it.push({ geo: place(box(1.2, 0.06, 0.04, 0.015), at(m, local(0.95, v.wheelR + 0.08, z + s * 0.05, 0, 0, 0.06))), mat: "PIECE_ACIER" })
      for (const x of v.axles) it.push({ geo: place(cylSide(0.045, 0.1, 10), at(m, local(x, v.wheelR + 0.1, z))), mat: "PIECE_CLAIR" })
    }
  }
  return it
}

/** Galets de guidage horizontaux (contre la face interne des rails), aux deux extrémités du véhicule. */
function vehicleGuides(m: THREE.Matrix4, v: Vehicle): Item[] {
  const it: Item[] = []
  for (const x of [v.len / 2 - 0.12, -v.len / 2 + 0.12]) {
    it.push({ geo: place(box(0.16, 0.06, GAUGE * 2 - 0.12, 0.02), at(m, local(x, 0.22))), mat: "PIECE_ACIER" })
    for (const s of [-1, 1]) {
      it.push({ geo: place(cylUp(0.09, 0.08, 16), at(m, local(x, 0.03, s * (GAUGE - 0.13)))), mat: "PIECE_CLAIR" })
      it.push({ geo: place(cylUp(0.035, 0.22, 8), at(m, local(x, 0.12, s * (GAUGE - 0.13)))), mat: "PIECE_ACIER" })
    }
  }
  return it
}

/** Boîtes d'essieu extérieures + longerons (tender, voitures). */
function axleBoxes(m: THREE.Matrix4, v: Vehicle): Item[] {
  const it: Item[] = []
  for (const x of v.axles)
    for (const s of [-1, 1]) {
      it.push({ geo: place(box(0.22, 0.2, 0.1, 0.03), at(m, local(x, v.wheelR, s * (GAUGE + 0.17)))), mat: "PIECE_ACIER" })
      it.push({ geo: place(cylSide(0.07, 0.06, 12), at(m, local(x, v.wheelR, s * (GAUGE + 0.24)))), mat: "PIECE_CLAIR" })
    }
  return it
}

function locoBody(m: THREE.Matrix4): Item[] {
  const P = (g: THREE.BufferGeometry, l: THREE.Matrix4) => place(g, at(m, l))
  const it: Item[] = []
  it.push({ geo: P(box(2.9, 0.24, 0.42, 0.03), local(0, 0.42)), mat: "ANTHRACITE" }) // longerons
  it.push({ geo: P(box(3.0, 0.06, 1.02, 0.02), local(0, 0.76)), mat: "ANTHRACITE" }) // tablier
  it.push({ geo: P(box(0.12, 0.3, 1.05, 0.03), local(1.5, 0.6)), mat: "ANTHRACITE" }) // traverse avant
  for (const s of [-1, 1]) it.push({ geo: P(cylFwd(0.06, 0.18, 10), local(1.62, 0.6, s * 0.36)), mat: "ACIER" }) // tampons
  // chasse-pierres
  const cc = new THREE.Shape()
  cc.moveTo(0, 0.05)
  cc.lineTo(0.42, 0.05)
  cc.lineTo(0, 0.42)
  cc.lineTo(0, 0.05)
  const ccg = new THREE.ExtrudeGeometry(cc, { depth: 0.8, bevelEnabled: false })
  ccg.translate(0, 0, -0.4)
  it.push({ geo: P(ccg, local(1.52, 0)), mat: "ANTHRACITE" })
  // chaudière
  it.push({ geo: P(cylFwd(0.4, 1.75, 24), local(0.3, 1.2)), mat: "CAISSE" })
  for (const x of [-0.35, 0.3, 0.95]) it.push({ geo: P(cylFwd(0.415, 0.05, 24), local(x, 1.2)), mat: "ACIER" })
  it.push({ geo: P(cylFwd(0.43, 0.4, 24), local(1.3, 1.2)), mat: "ANTHRACITE" }) // boîte à fumée
  it.push({ geo: P(cylFwd(0.33, 0.06, 20), local(1.52, 1.2)), mat: "ACIER" }) // porte
  it.push({ geo: P(box(0.4, 0.42, 0.7, 0.04), local(1.3, 0.97)), mat: "ANTHRACITE" }) // selle
  it.push({ geo: P(new THREE.CylinderGeometry(0.18, 0.11, 0.55, 16), local(1.3, 1.85)), mat: "ANTHRACITE" }) // cheminée
  it.push({ geo: P(cylUp(0.21, 0.08, 16), local(1.3, 2.14)), mat: "ACIER" })
  it.push({ geo: P(new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), local(0.45, 1.52)), mat: "ACIER" }) // dôme
  it.push({ geo: P(cylUp(0.2, 0.12, 16), local(0.45, 1.56)), mat: "CAISSE" })
  it.push({ geo: P(new THREE.SphereGeometry(0.15, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), local(-0.1, 1.55)), mat: "CAISSE" }) // sablière
  it.push({ geo: P(box(0.16, 0.18, 0.2, 0.04), local(1.42, 1.68)), mat: "ACIER" }) // fanal
  // caisses à eau latérales
  for (const s of [-1, 1]) it.push({ geo: P(box(1.1, 0.42, 0.22, 0.05), local(0.2, 1.0, s * 0.39)), mat: "CAISSE" })
  // cabine
  it.push({ geo: P(box(0.08, 1.15, 1.0, 0.03), local(-0.62, 1.36)), mat: "CAISSE" })
  for (const s of [-1, 1]) {
    it.push({ geo: P(box(0.9, 0.62, 0.07, 0.03), local(-1.05, 1.1, s * 0.48)), mat: "CAISSE" })
    for (const x of [-0.66, -1.44]) it.push({ geo: P(box(0.08, 1.15, 0.07, 0.02), local(x, 1.36, s * 0.48)), mat: "CAISSE" })
  }
  it.push({ geo: P(box(1.12, 0.08, 1.18, 0.04), local(-1.04, 1.97)), mat: "TOIT" })
  it.push({ geo: P(box(0.12, 0.62, 1.0, 0.03), local(-1.48, 1.1)), mat: "CAISSE" })
  return it
}

function tenderBody(m: THREE.Matrix4, v: Vehicle): Item[] {
  const P = (g: THREE.BufferGeometry, l: THREE.Matrix4) => place(g, at(m, l))
  const L = v.len
  const it: Item[] = [
    { geo: P(box(L - 0.1, 0.2, 0.42, 0.03), local(0, 0.42)), mat: "ANTHRACITE" },
    { geo: P(box(L, 0.07, 1.0, 0.02), local(0, 0.56)), mat: "ANTHRACITE" },
  ]
  for (const s of [-1, 1]) {
    it.push({ geo: P(box(L, 0.36, 0.07, 0.03), local(0, 0.78, s * 0.47)), mat: "CAISSE" }) // flancs bas : moteur visible
    it.push({ geo: P(box(L - 0.1, 0.06, 0.06, 0.02), local(0, 0.39, s * (GAUGE + 0.17))), mat: "ANTHRACITE" }) // longeron extérieur
  }
  it.push({ geo: P(box(0.07, 0.36, 1.0, 0.03), local(L / 2 - 0.03, 0.78)), mat: "CAISSE" })
  it.push({ geo: P(box(0.07, 0.36, 1.0, 0.03), local(-L / 2 + 0.03, 0.78)), mat: "CAISSE" })
  return it
}

function wagonBody(m: THREE.Matrix4, v: Vehicle): Item[] {
  const P = (g: THREE.BufferGeometry, l: THREE.Matrix4) => place(g, at(m, l))
  const L = v.len
  const it: Item[] = [
    { geo: P(box(L - 0.1, 0.18, 0.42, 0.03), local(0, 0.42)), mat: "ANTHRACITE" },
    { geo: P(box(L, 0.08, 1.1, 0.03), local(0, 0.57)), mat: "ANTHRACITE" },
  ]
  for (const s of [-1, 1]) {
    it.push({ geo: P(box(L - 0.04, 0.42, 0.07, 0.03), local(0, 0.82, s * 0.52)), mat: "CAISSE" })
    it.push({ geo: P(box(L - 0.04, 0.05, 0.12, 0.02), local(0, 1.05, s * 0.52)), mat: "ACIER" }) // main courante
    it.push({ geo: P(box(L - 0.1, 0.06, 0.06, 0.02), local(0, 0.39, s * (GAUGE + 0.17))), mat: "ANTHRACITE" })
  }
  for (const x of [L / 2 - 0.04, -L / 2 + 0.04]) it.push({ geo: P(box(0.07, 0.42, 1.1, 0.03), local(x, 0.82)), mat: "CAISSE" })
  // 2 banquettes face à l'avant
  for (const x of [0.45, -0.6]) {
    it.push({ geo: P(box(0.42, 0.1, 0.92, 0.04), local(x, 0.84)), mat: "SIEGE" })
    it.push({ geo: P(box(0.4, 0.22, 0.85, 0.03), local(x, 0.72)), mat: "SIEGE" })
    it.push({ geo: P(box(0.08, 0.45, 0.92, 0.04), local(x - 0.22, 1.08, 0, 0, 0, 0.12)), mat: "SIEGE" })
  }
  return it
}

function buildTrain(track: Track): { structure: GroupSpec[]; pieces: PieceSpec[]; locoFrame: Frame } {
  const structure: GroupSpec[] = []
  const pieces: PieceSpec[] = []
  const sFront = track.nearestS(6.5, RAIL_Y, STATION_Z)
  const frames: Frame[] = []
  const shifts: THREE.Vector3[] = []
  let s = sFront
  CONSIST.forEach((v, i) => {
    const sc = s - v.len / 2
    s -= v.len + GAP
    const f = track.at(sc)
    frames.push(f)
    const sh = f.t.clone().multiplyScalar((2 - i) * 1.4)
    shifts.push(sh)
  })
  let wagon = 0
  CONSIST.forEach((v, i) => {
    const f = frames[i]!
    const m = frameMatrix(f)
    const sh = shifts[i]!
    const ex = (dy: number, dz: number) => r3(sh.clone().add(new THREE.Vector3(0, dy, dz)))
    if (v.kind === "loco") {
      structure.push({ name: "S_LOCOMOTIVE", items: locoBody(m), extras: { explode: r3(sh.clone().add(new THREE.Vector3(0, 1.2, 0))) } })
      pieces.push({ name: pieceName("wheels", "LOCO"), famille: "wheels", libelle: "Roues motrices et bielles – locomotive", explode: ex(-0.4, 2.6), items: vehicleWheels(m, v) })
      pieces.push({ name: pieceName("guide_wheels", "LOCO"), famille: "guide_wheels", libelle: "Galets de guidage – locomotive", explode: ex(1.8, 0.5), items: vehicleGuides(m, v) })
      // sabots de frein devant chaque roue motrice
      const shoes: Item[] = []
      for (const x of v.axles)
        for (const sd of [-1, 1]) {
          shoes.push({ geo: place(box(0.08, 0.26, 0.1, 0.02), at(m, local(x + v.wheelR + 0.06, v.wheelR, sd * (GAUGE + 0.05)))), mat: "PIECE_SOMBRE" })
          shoes.push({ geo: place(box(0.05, 0.36, 0.05, 0.01), at(m, local(x + v.wheelR + 0.13, v.wheelR + 0.2, sd * (GAUGE + 0.05)))), mat: "PIECE_ACIER" })
        }
      for (const sd of [-1, 1]) shoes.push({ geo: place(box(1.5, 0.05, 0.05, 0.01), at(m, local(0.6, v.wheelR + 0.33, sd * (GAUGE + 0.05)))), mat: "PIECE_ACIER" })
      pieces.push({ name: pieceName("friction_brakes", "LOCO"), famille: "friction_brakes", libelle: "Sabots de frein – locomotive", explode: ex(-0.2, 1.6), items: shoes })
    } else if (v.kind === "tender") {
      structure.push({ name: "S_TENDER", items: tenderBody(m, v), extras: { explode: r3(sh) } })
      pieces.push({ name: pieceName("wheels", "TENDER"), famille: "wheels", libelle: "Roues du tender moteur", explode: ex(-0.6, 2.4), items: vehicleWheels(m, v) })
      pieces.push({ name: pieceName("bearings", "TENDER"), famille: "bearings", libelle: "Boîtes d'essieu – tender moteur", explode: ex(-0.2, 3.4), items: axleBoxes(m, v) })
      pieces.push({ name: pieceName("guide_wheels", "TENDER"), famille: "guide_wheels", libelle: "Galets de guidage – tender moteur", explode: ex(1.8, 0.5), items: vehicleGuides(m, v) })
      pieces.push({ name: pieceName("motor", "LOCO"), famille: "motor", libelle: "Moteur de traction", explode: ex(2.3, 0), items: motor(at(m, local(0.3, 0.6)), { radius: 0.27, length: 0.7 }) })
      pieces.push({ name: pieceName("gearbox", "LOCO"), famille: "gearbox", libelle: "Réducteur de traction", explode: ex(1.3, 1.7), items: gearbox(at(m, local(-0.42, 0.6)), { size: 0.48 }) })
    } else {
      wagon++
      const n = two(wagon)
      structure.push({ name: `S_VOITURE_${n}`, items: wagonBody(m, v), extras: { explode: r3(sh) } })
      pieces.push({ name: pieceName("wheels", `V${n}`), famille: "wheels", libelle: `Roues – voiture ${wagon}`, explode: ex(-0.6, 2.4), items: vehicleWheels(m, v) })
      pieces.push({ name: pieceName("bearings", `V${n}`), famille: "bearings", libelle: `Boîtes d'essieu – voiture ${wagon}`, explode: ex(-0.2, 3.4), items: axleBoxes(m, v) })
      pieces.push({ name: pieceName("guide_wheels", `V${n}`), famille: "guide_wheels", libelle: `Galets de guidage – voiture ${wagon}`, explode: ex(1.8, 0.5), items: vehicleGuides(m, v) })
    }
  })
  const couplings: Item[] = []
  for (let k = 1; k < CONSIST.length; k++) {
    const a = frames[k - 1]!, b = frames[k]!
    const fa = { ...a, p: a.p.clone().addScaledVector(a.t, -(CONSIST[k - 1]!.len / 2 - 0.15)) }
    const fb = { ...b, p: b.p.clone().addScaledVector(b.t, CONSIST[k]!.len / 2 - 0.15) }
    couplings.push(...coupling(fa, fb, 0.15, { y: 0.48 }).map((it) => it))
  }
  pieces.push({ name: pieceName("bearings", "ATTELAGES"), famille: "bearings", libelle: "Rotules d'attelage du train", explode: [0, -0.5, 3.8], items: couplings })
  return { structure, pieces, locoFrame: frames[0]! }
}

/* ── Équipements de voie ────────────────────────────────────────────── */

function buildTrackside(track: Track): { structure: Item[]; pieces: PieceSpec[] } {
  const structure: Item[] = []
  const pieces: PieceSpec[] = []
  // Frein de gare (étriers à friction sur lame) avant l'arrêt
  const fb = track.at(track.nearestS(-8, RAIL_Y, STATION_Z))
  pieces.push({ name: pieceName("friction_brakes", "GARE"), famille: "friction_brakes", libelle: "Frein à friction de la gare", explode: [-0.8, 1.2, 2.2], items: frictionBrake(frameMatrix(fb), { length: 1.6, calipers: 2, y: 0.0, gap: 0.05 }) })
  // Capteurs de voie : entrée et sortie de gare, sortie de tunnel
  const sensorAt = (x: number, z: number, side: number) => {
    const f = track.at(track.nearestS(x, RAIL_Y, z))
    const m = frameMatrix(f)
    return [...sensorBox(at(m, local(0, 0.08, side * 0.62)), { size: 0.24 }), { geo: place(box(0.3, 0.3, 0.3, 0.03), at(m, local(0, -0.15, side * 0.62))), mat: "PIECE_ACIER" as const }]
  }
  pieces.push({ name: pieceName("sensors", "GARE_ENTREE"), famille: "sensors", libelle: "Capteur de voie – entrée de gare", explode: [0, 1.4, 1.6], items: sensorAt(-6.6, STATION_Z, 1) })
  pieces.push({ name: pieceName("sensors", "GARE_SORTIE"), famille: "sensors", libelle: "Capteur de voie – sortie de gare", explode: [0, 1.4, 1.6], items: sensorAt(8.2, STATION_Z, 1) })
  pieces.push({ name: pieceName("sensors", "TUNNEL"), famille: "sensors", libelle: "Capteur de voie – sortie de tunnel", explode: [-0.6, 1.4, -1.4], items: sensorAt(8.0, -9.0, -1) })
  // Armoire de commande derrière le quai
  const cab = new THREE.Vector3(-3, 0, 4.35)
  structure.push({ geo: place(box(0.9, 1.4, 0.5, 0.05), new THREE.Matrix4().makeTranslation(cab.x, 0.7, cab.z)), mat: "ANTHRACITE" })
  return { structure, pieces }
}

/** Gare de petit train : quai bas, auvent à deux pans sur poteaux, muret arrière, guichet et rampe. */
function buildStation(x0: number, x1: number): Item[] {
  const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
  const items: Item[] = []
  const w = x1 - x0, cx = (x0 + x1) / 2
  const zEdge = STATION_Z - 0.68, depth = 2.6, zMid = zEdge - depth / 2, zBack = zEdge - depth
  const platY = 0.42
  items.push({ geo: place(box(w, platY, depth, 0.05), T(cx, platY / 2, zMid)), mat: "BETON" })
  items.push({ geo: place(box(w, 0.04, 0.18, 0.01), T(cx, platY + 0.01, zEdge - 0.12)), mat: "ACIER" }) // bande de quai
  items.push({ geo: place(box(w, 0.9, 0.18, 0.04), T(cx, platY + 0.45, zBack + 0.09)), mat: "BETON" }) // muret
  // poteaux et auvent à deux pans
  const H = 2.55
  for (let x = x0 + 0.8; x <= x1 - 0.7; x += 3.1) {
    items.push({ geo: place(cylUp(0.08, H, 10), T(x, platY + H / 2, zMid + 0.2)), mat: "ANTHRACITE" })
    items.push({ geo: place(box(0.1, 0.1, 2.6, 0.02), T(x, platY + H, zMid + 0.2)), mat: "ANTHRACITE" })
  }
  for (const s of [-1, 1]) {
    const m = T(cx, platY + H + 0.22, zMid + 0.2 + s * 0.72).multiply(new THREE.Matrix4().makeRotationX(s * 0.3))
    items.push({ geo: place(box(w + 0.6, 0.09, 1.52, 0.03), m), mat: "TOIT" })
  }
  items.push({ geo: place(box(w + 0.7, 0.12, 0.16, 0.03), T(cx, platY + H + 0.44, zMid + 0.2)), mat: "ANTHRACITE" }) // faîtage
  // guichet au bout ouest du quai
  const gx = x0 + 1.1, gz = zBack + 0.75
  items.push({ geo: place(box(1.5, 1.9, 1.2, 0.06), T(gx, platY + 0.95, gz)), mat: "CAISSE" })
  items.push({ geo: place(box(1.1, 0.5, 0.05, 0.02), T(gx, platY + 1.25, gz + 0.61)), mat: "ANTHRACITE" })
  // rampe d'accès
  const ramp = new THREE.Shape()
  ramp.moveTo(0, 0)
  ramp.lineTo(2.2, 0)
  ramp.lineTo(0, platY)
  ramp.lineTo(0, 0)
  const rg = new THREE.ExtrudeGeometry(ramp, { depth: 1.4, bevelEnabled: false })
  rg.translate(0, 0, -0.7)
  items.push({ geo: place(rg, T(x1, 0, zMid - 0.3)), mat: "BETON" })
  return items
}

/* ── Définition ─────────────────────────────────────────────────────── */

export const model: ModelDefinition = {
  code: "TYP-14",
  build() {
    const track = buildTrack(controlPoints(), { step: 0.2 })
    const train = buildTrain(track)
    const side = buildTrackside(track)
    const t0 = track.nearestS(17.4, RAIL_Y, 1.5)
    const t1 = track.nearestS(11.6, RAIL_Y, -8.6)
    const station: GroupSpec = { name: "S_GARE", items: buildStation(-8.2, 5.2) }
    return {
      structure: [...buildRailway(track), { name: "S_TUNNEL", items: buildTunnel(track, t0 < t1 ? t0 : t1, t0 < t1 ? t1 : t0) }, station, ...train.structure, { name: "S_EQUIPEMENTS", items: [...side.structure] }],
      pieces: [...train.pieces, ...side.pieces],
      cameras: [
        { name: "CAM_GLOBAL", position: [-19, 19, 29], target: [-0.5, 0, -0.5] },
        { name: "CAM_TRAIN", position: [-4.5, 5.2, 16.5], target: [0.3, 0.8, 8] },
        { name: "CAM_LOCO", position: [9.6, 3.4, 13.4], target: [4.0, 1.0, 8] },
      ],
      lod: [
        ...lodTrack(track, { radius: 0.5, step: 1.5 }),
        { geo: place(box(14, 3, 3, 0), new THREE.Matrix4().makeTranslation(-2, 1.5, 5.6)), mat: "BETON" },
        { geo: place(box(13.4, 1.6, 1.0, 0), new THREE.Matrix4().makeTranslation(-0.2, 1.2, STATION_Z)), mat: "CAISSE" },
        { geo: place(cylUp(3, 3, 8), new THREE.Matrix4().makeTranslation(15, 1.5, -5)), mat: "BETON" },
      ],
    }
  },
}
