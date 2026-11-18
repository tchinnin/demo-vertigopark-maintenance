/**
 * TYP-03 « Tour de chute ».
 * Mât tubulaire de 55 m sur socle béton, plateforme d'embarquement ronde, nacelle annulaire de 16 sièges
 * tournés vers l'extérieur, arrêtée au tiers de la hauteur. Tête : treuil (moteur + réducteur + tambour),
 * poulies de renvoi, câbles de levage. Ailettes de freinage magnétique sur le bas du mât, amortisseurs
 * hydrauliques au pied, cabine de pilotage.
 */
import * as THREE from "three"
import { box, cylBetween, cylFwd, cylSide, cylUp, local, place, tubeThrough } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import type { MatKey } from "../core/materials.ts"
import { pieceName, r3, type ModelDefinition, type PieceSpec } from "../core/model.ts"
import { gearbox, hydraulicCylinder, levelMatrix, motor, pillowBearing, sealRing, sensorBox, wheel } from "../kit/mechanical.ts"
import { seats, shoulderHarness } from "../kit/vehicle.ts"
import { operatorCabin, roundPlatform } from "../kit/site.ts"

const DEG = Math.PI / 180
const PLAT_Y = 0.5 // dessus de la plateforme
const BASE_Y = 1.5 // dessus du socle du mât
const H = 55 // sommet du mât
const DECK = 55.35 // dessus du plancher de tête
const MAST_R = 1.5
const RAIL_R = 1.62 // axe des rails de guidage (face extérieure 1,745)
const G = 18 // plancher de la nacelle (≈ 1/3 de la hauteur)
const WALL_R = 2.22 // paroi intérieure de la nacelle
const SEAT_R = 2.75
const SEATS = 16
const CABLE_R = 1.95
const CABLE_ANGLES = [112.5, 157.5] // côté caméra
const SHEAVE_R = 0.6
const SHEAVE_Y = 56.0

const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)
const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
const dir = (deg: number) => new THREE.Vector3(Math.cos(deg * DEG), 0, Math.sin(deg * DEG))
/** Repère radial : avant = vers l'extérieur à l'angle `deg`, haut = +y, droite = tangente ; origine sur l'axe à la hauteur y. */
const radial = (deg: number, y = 0) => levelMatrix(new THREE.Vector3(0, y, 0), dir(deg))
const out = (deg: number, k: number, up = 0): [number, number, number] => r3(dir(deg).multiplyScalar(k).add(new THREE.Vector3(0, up, 0)))

/** Couronne extrudée verticalement (r0 → r1, de y0 à y1). */
function annulus(r0: number, r1: number, y0: number, y1: number, seg = 64): THREE.BufferGeometry {
  const s = new THREE.Shape().absarc(0, 0, r1, 0, Math.PI * 2, false)
  s.holes.push(new THREE.Path().absarc(0, 0, r0, 0, Math.PI * 2, true))
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: seg })
  g.rotateX(-Math.PI / 2)
  g.translate(0, y0, 0)
  return g
}

/* ── Structure ─────────────────────────────────────────────────────── */

function mast(): Item[] {
  const it: Item[] = [
    { geo: place(new THREE.CylinderGeometry(2.4, 2.7, BASE_Y - PLAT_Y, 40), T(0, (PLAT_Y + BASE_Y) / 2, 0)), mat: "BETON" },
    { geo: place(cylUp(MAST_R, H - BASE_Y, 36), T(0, (BASE_Y + H) / 2, 0)), mat: "RAIL" },
  ]
  for (let y = BASE_Y + 0.2; y < H; y += 6) it.push({ geo: place(cylUp(MAST_R + 0.1, 0.18, 36), T(0, y, 0)), mat: "ACIER" })
  // rails de guidage (4 faces)
  for (let k = 0; k < 4; k++) it.push({ geo: place(box(0.25, H - BASE_Y - 0.6, 0.3, 0.04), at(radial(k * 90, (BASE_Y + H) / 2), local(RAIL_R))), mat: "ACIER" })
  // échelle de maintenance à l'arrière
  const lm = radial(270)
  for (const s of [-0.25, 0.25]) it.push({ geo: place(box(0.06, H - BASE_Y, 0.06, 0), at(lm, local(MAST_R + 0.35, (BASE_Y + H) / 2, s))), mat: "SUPPORT" })
  for (let y = BASE_Y + 3; y < H; y += 3) it.push({ geo: place(box(0.4, 0.05, 0.5, 0), at(lm, local(MAST_R + 0.18, y))), mat: "SUPPORT" })
  return it
}

function head(): Item[] {
  const it: Item[] = [
    { geo: place(new THREE.CylinderGeometry(3.0, 3.0, 0.35, 48), T(0, DECK - 0.175, 0)), mat: "ANTHRACITE" },
    { geo: place(new THREE.CylinderGeometry(MAST_R + 0.15, MAST_R + 0.6, 1.2, 36), T(0, DECK - 0.95, 0)), mat: "ACIER" },
    // garde-corps de tête
    { geo: place(new THREE.TorusGeometry(2.9, 0.04, 6, 48).rotateX(Math.PI / 2), T(0, DECK + 1.1, 0)), mat: "SUPPORT" },
  ]
  for (let k = 0; k < 16; k++) {
    const p = dir(k * 22.5 + 11.25).multiplyScalar(2.9)
    it.push({ geo: place(cylUp(0.04, 1.1, 6), T(p.x, DECK + 0.55, p.z)), mat: "SUPPORT" })
  }
  // consoles sous le plancher
  for (let k = 0; k < 8; k++) {
    const d = dir(k * 45 + 22.5)
    it.push({ geo: cylBetween(d.clone().multiplyScalar(MAST_R + 0.05).setY(DECK - 2.8), d.clone().multiplyScalar(2.8).setY(DECK - 0.35), 0.09, 8), mat: "SUPPORT" })
  }
  // balise de sommet
  const b = dir(300).multiplyScalar(2.3)
  it.push({ geo: place(cylUp(0.06, 2.2, 8), T(b.x, DECK + 1.1, b.z)), mat: "SUPPORT" }, { geo: place(new THREE.SphereGeometry(0.16, 12, 8), T(b.x, DECK + 2.25, b.z)), mat: "RAIL" })
  return it
}

/** Repère du treuil : axe du tambour = local +z (direction 45°), origine sur le plancher de tête. */
const winch = () => levelMatrix(new THREE.Vector3(0, DECK, 0), dir(-45))
const DRUM_R = 0.5
const DRUM_Y = SHEAVE_Y + SHEAVE_R - DRUM_R - DECK // centre du tambour au-dessus du plancher

function winchStructure(): Item[] {
  const w = winch()
  const it: Item[] = [
    { geo: place(cylSide(DRUM_R, 1.6, 32), at(w, local(0, DRUM_Y))), mat: "ACIER" },
    { geo: place(cylSide(0.12, 2.4, 12), at(w, local(0, DRUM_Y, 0.2))), mat: "ACIER" },
    { geo: place(box(1.8, 0.12, 3.9, 0.03), at(w, local(0, 0.06, 0.7))), mat: "SUPPORT" },
  ]
  for (const z of [-0.82, 0.82]) it.push({ geo: place(cylSide(0.66, 0.08, 32), at(w, local(0, DRUM_Y, z))), mat: "ACIER" })
  for (const z of [-1.08, 1.0]) it.push({ geo: place(box(0.5, DRUM_Y, 0.16, 0.03), at(w, local(0, DRUM_Y / 2, z))), mat: "ANTHRACITE" })
  return it
}

function gondola(): Item[] {
  const it: Item[] = [
    { geo: annulus(WALL_R, WALL_R + 0.12, G - 0.6, G + 2.5), mat: "CAISSE" },
    { geo: annulus(WALL_R, 3.25, G - 0.62, G - 0.32), mat: "CAISSE" },
    { geo: annulus(WALL_R, 3.15, G + 1.95, G + 2.5), mat: "CAISSE" },
    { geo: annulus(3.05, 3.15, G + 1.75, G + 1.95), mat: "ANTHRACITE" },
  ]
  for (let i = 0; i < SEATS; i++) {
    const a = (i + 0.5) * (360 / SEATS)
    const m = at(radial(a, G), local(SEAT_R))
    it.push(...seats(m, [0], [0], { floorY: 0 }))
    it.push({ geo: place(box(0.3, 0.32, 0.36, 0.04), at(m, local(-0.05, -0.16))), mat: "ANTHRACITE" })
    // repose-pieds
    it.push({ geo: place(box(0.18, 0.06, 0.5, 0.02), at(m, local(0.55, -0.62))), mat: "ANTHRACITE" })
    it.push({ geo: place(box(0.06, 0.5, 0.06, 0), at(m, local(0.42, -0.4, 0, 0, 0, 0.5))), mat: "ANTHRACITE" })
  }
  // aimants de freinage (face aux ailettes)
  for (let k = 0; k < 4; k++)
    for (const s of [-0.16, 0.16]) it.push({ geo: place(box(0.45, 0.9, 0.12, 0.03), at(radial(45 + k * 90, G - 0.2), local(2.02, 0, s))), mat: "ANTHRACITE" })
  // ferrures des galets et des câbles
  for (let k = 0; k < 4; k++) for (const y of [G - 0.45, G + 2.3]) it.push({ geo: place(box(0.3, 0.32, 0.6, 0.04), at(radial(k * 90, y), local(2.12))), mat: "ANTHRACITE" })
  for (const a of CABLE_ANGLES) it.push({ geo: place(box(0.45, 0.28, 0.4, 0.04), at(radial(a, G + 2.5), local(2.05))), mat: "ANTHRACITE" })
  return it
}

function site(): Item[] {
  const it: Item[] = [...roundPlatform({ radius: 6.5, height: PLAT_Y, fenceRadius: 8.6, openingAngle: Math.PI / 2, openingWidth: 0.4 })]
  // marches d'accès (+z)
  for (let i = 0; i < 2; i++) it.push({ geo: place(box(3, PLAT_Y * (1 - i / 2), 0.45, 0.02), T(0, (PLAT_Y * (1 - i / 2)) / 2, 7.25 + i * 0.45)), mat: "BETON" })
  it.push(...operatorCabin(-8.4, 4.6, { rotY: 0.5 }))
  // pupitre vitré de la cabine
  const cm = new THREE.Matrix4().makeRotationY(0.5).setPosition(-8.4, 0, 4.6)
  it.push({ geo: place(box(2.0, 0.9, 0.06, 0.02), at(cm, T(0, 1.75, 1.02))), mat: "RAIL" })
  // socles des amortisseurs
  for (let k = 0; k < 6; k++) it.push({ geo: place(box(0.7, 0.18, 0.7, 0.04), at(radial(k * 60 + 30, PLAT_Y + 0.09), local(2.9))), mat: "ANTHRACITE" })
  return it
}

/* ── Pièces ────────────────────────────────────────────────────────── */

/** Plan des poulies : perpendiculaire à l'axe du tambour (direction 135°), pour un câble sans déviation. */
const SHEAVE_DIR = 135
const sheaveCentre = (a: number) => dir(a).multiplyScalar(CABLE_R).addScaledVector(dir(SHEAVE_DIR), -SHEAVE_R).setY(SHEAVE_Y)
const sheaveFrame = (a: number) => levelMatrix(sheaveCentre(a), dir(SHEAVE_DIR))

function cableSet(a: number): Item[] {
  const it: Item[] = []
  const d = dir(a), sd = dir(SHEAVE_DIR)
  const t = dir(SHEAVE_DIR - 90) // axe des poulies = axe du tambour
  for (const s of [-0.06, 0.06]) {
    const P = (v: THREE.Vector3) => v.clone().addScaledVector(t, s)
    const drop = P(d.clone().multiplyScalar(CABLE_R))
    it.push({ geo: cylBetween(drop.clone().setY(G + 2.45), drop.clone().setY(SHEAVE_Y), 0.07, 8), mat: "PIECE_SOMBRE" })
    const c = sheaveCentre(a)
    const pts: THREE.Vector3[] = []
    for (let k = 0; k <= 6; k++) {
      const f = (k / 6) * (Math.PI / 2)
      pts.push(P(c.clone().addScaledVector(sd, SHEAVE_R * Math.cos(f)).setY(SHEAVE_Y + SHEAVE_R * Math.sin(f))))
    }
    const top = pts[pts.length - 1]!
    const drum = top.clone().addScaledVector(sd, -top.dot(sd))
    pts.push(top.clone().lerp(drum, 0.5), drum)
    it.push({ geo: tubeThrough(pts, 0.07, 24, 8), mat: "PIECE_SOMBRE" })
  }
  // manille d'attache sur la nacelle
  it.push({ geo: place(box(0.22, 0.3, 0.3, 0.04), at(radial(a, G + 2.55), local(CABLE_R))), mat: "PIECE_ACIER" })
  return it
}

function sheaves(): Item[] {
  const it: Item[] = []
  for (const a of CABLE_ANGLES) {
    const m = sheaveFrame(a)
    it.push({ geo: place(cylSide(SHEAVE_R, 0.18, 32), m), mat: "PIECE_CLAIR" })
    it.push({ geo: place(cylSide(0.2, 0.62, 14), m), mat: "PIECE_ACIER" })
    for (const z of [-0.26, 0.26]) it.push(...pillowBearing(at(m, local(0, DECK - SHEAVE_Y, z)), { h: SHEAVE_Y - DECK, r: 0.13 }))
  }
  return it
}

function gondolaRollers(): Item[] {
  const it: Item[] = []
  for (let k = 0; k < 4; k++)
    for (const y of [G - 0.45, G + 2.3]) {
      const m = radial(k * 90, y)
      it.push(...wheel(at(m, local(1.93)), { radius: 0.18, width: 0.18 }))
      for (const s of [-0.26, 0.26]) it.push({ geo: place(cylFwd(0.1, 0.12, 14), at(m, local(1.7, 0, s))), mat: "PIECE_CLAIR" })
    }
  return it
}

function brakeFins(a: number): Item[] {
  const it: Item[] = []
  const y0 = 3.2, y1 = 14.2
  const m = radial(a)
  it.push({ geo: place(box(0.5, y1 - y0, 0.12, 0.03), at(m, local(MAST_R + 0.37, (y0 + y1) / 2))), mat: "PIECE_CLAIR" })
  for (let y = y0 + 0.5; y < y1; y += 2.5) it.push({ geo: place(box(0.3, 0.22, 0.42, 0.03), at(m, local(MAST_R + 0.1, y))), mat: "PIECE_ACIER" })
  return it
}

export const model: ModelDefinition = {
  code: "TYP-03",
  build() {
    const pieces: PieceSpec[] = []
    const add = (p: PieceSpec) => pieces.push(p)

    // Freins magnétiques : 4 faces
    const faces: [number, string, string][] = [
      [45, "N1", "face 1"],
      [135, "N2", "face 2"],
      [225, "N3", "face 3"],
      [315, "N4", "face 4"],
    ]
    for (const [a, n, l] of faces) add({ name: pieceName("magnetic_brakes", n), famille: "magnetic_brakes", libelle: `Ailettes de freinage magnétique – ${l}`, explode: out(a, 2.8), items: brakeFins(a) })

    // Câbles de levage
    CABLE_ANGLES.forEach((a, i) => add({ name: pieceName("cables", `L${i + 1}`), famille: "cables", libelle: `Câbles de levage – brin ${i + 1}`, explode: out(a, 2.6 + i * 1.2, 1), items: cableSet(a) }))

    // Harnais : 4 quadrants de 4 sièges
    for (let q = 0; q < 4; q++) {
      const items: Item[] = []
      for (let i = q * 4; i < q * 4 + 4; i++) items.push(...shoulderHarness(at(radial((i + 0.5) * (360 / SEATS), G), local(SEAT_R)), [0], [0], { floorY: 0 }))
      add({ name: pieceName("harness", `Q${q + 1}`), famille: "harness", libelle: `Harnais d'épaules – quadrant ${q + 1}`, explode: out(q * 90 + 45, 2.6, 0.6), items })
    }

    // Roulements
    add({ name: pieceName("bearings", "POULIES"), famille: "bearings", libelle: "Poulies de renvoi et paliers de tête", explode: out(135, 2.2, 2.4), items: sheaves() })
    add({ name: pieceName("bearings", "GALETS"), famille: "bearings", libelle: "Galets de guidage de la nacelle", explode: [0, 4.2, 0], items: gondolaRollers() })

    // Treuil : moteur + réducteur
    const w = winch()
    const axis = new THREE.Vector3().setFromMatrixColumn(w, 2)
    add({ name: pieceName("motor", "TREUIL"), famille: "motor", libelle: "Moteur du treuil de levage", explode: r3(axis.clone().multiplyScalar(2.2).setY(1.6)), items: motor(at(w, local(0, 0.12, 2.3, 0, Math.PI, 0)), { radius: 0.42, length: 1.0 }) })
    add({ name: pieceName("gearbox", "TREUIL"), famille: "gearbox", libelle: "Réducteur du treuil de levage", explode: r3(axis.clone().multiplyScalar(0.8).setY(2.8)), items: gearbox(at(w, local(0, 0.12, 1.42)), { size: 0.85 }) })

    // Capteurs
    const sTete: Item[] = [...sensorBox(at(w, local(0, DRUM_Y, -1.35, 0, 0, Math.PI / 2)), { size: 0.32 })]
    for (const a of CABLE_ANGLES) sTete.push(...sensorBox(at(sheaveFrame(a), local(-0.75, DECK + 0.2 - SHEAVE_Y, 0)), { size: 0.3 }))
    add({ name: pieceName("sensors", "TETE"), famille: "sensors", libelle: "Codeur du tambour et capteurs de survitesse", explode: out(200, 1.5, 2.6), items: sTete })
    const sMat: Item[] = []
    for (const a of [112.5, 157.5]) for (const y of [2.6, 15.0]) sMat.push(...sensorBox(at(radial(a, y), local(MAST_R + 0.15)), { size: 0.34 }))
    add({ name: pieceName("sensors", "MAT"), famille: "sensors", libelle: "Capteurs de position sur le mât", explode: out(135, 2.6), items: sMat })
    const sNac: Item[] = []
    for (let q = 0; q < 4; q++) sNac.push(...sensorBox(at(radial(q * 90 + 45, G + 2.68), local(2.7)), { size: 0.28 }))
    add({ name: pieceName("sensors", "NACELLE"), famille: "sensors", libelle: "Capteurs de verrouillage des harnais", explode: [0, 3, 0], items: sNac })

    // Amortisseurs hydrauliques (2 groupes de 3) + joints
    const seals: Item[] = []
    const groups: [number[], string, string][] = [
      [[90, 150, 210], "AMORT_1", "Amortisseurs hydrauliques – groupe avant"],
      [[270, 330, 30], "AMORT_2", "Amortisseurs hydrauliques – groupe arrière"],
    ]
    for (const [angles, n, libelle] of groups) {
      const items: Item[] = []
      for (const a of angles) {
        const p = dir(a).multiplyScalar(2.9)
        const c = hydraulicCylinder(p.clone().setY(PLAT_Y + 0.25), p.clone().setY(2.75), { radius: 0.22, bodyRatio: 0.6 })
        items.push(...c.body, { geo: place(cylUp(0.32, 0.16, 20), T(p.x, 2.83, p.z)), mat: "PIECE_SOMBRE" })
        seals.push(...c.seals)
      }
      add({ name: pieceName("hydraulic_cylinder", n), famille: "hydraulic_cylinder", libelle, explode: out(angles[1]!, 3.2), items })
    }
    add({ name: pieceName("seals", "AMORT"), famille: "seals", libelle: "Joints des amortisseurs hydrauliques", explode: [-1.2, 3.4, 1.6], items: seals })
    const sealT: Item[] = []
    for (const z of [-0.95, 0.9]) sealT.push(...sealRing(at(w, local(0, DRUM_Y, z)), { radius: 0.24, tube: 0.06 }))
    add({ name: pieceName("seals", "TREUIL"), famille: "seals", libelle: "Joints d'arbre du treuil", explode: r3(axis.clone().multiplyScalar(-1.6).setY(2.2)), items: sealT })

    const structure: GroupSpec[] = [
      { name: "S_MAT", items: mast() },
      { name: "S_TETE", items: [...head(), ...winchStructure()] },
      { name: "S_NACELLE", items: gondola() },
      { name: "S_PLATEFORME", items: site() },
    ]
    const lodMat = (geo: THREE.BufferGeometry, mat: MatKey): Item => ({ geo, mat })
    return {
      structure,
      pieces,
      cameras: [
        { name: "CAM_GLOBAL", position: [-56, 41, 89], target: [0, 29.5, 0] },
        { name: "CAM_NACELLE", position: [-9, G + 6.5, 12.5], target: [0, G + 0.6, 0] },
        { name: "CAM_TETE", position: [-6.5, DECK + 5.5, 8.5], target: [0, DECK + 0.3, 0] },
        { name: "CAM_BASE", position: [-11, 8.5, 15], target: [0, 2.2, 0] },
        { name: "CAM_FREINS", position: [-9, 13, 13], target: [0, 8.5, 0] },
      ],
      lod: [
        lodMat(place(new THREE.CylinderGeometry(7.1, 7.1, PLAT_Y, 20), T(0, PLAT_Y / 2, 0)), "BETON"),
        lodMat(place(cylUp(MAST_R, H, 10), T(0, H / 2, 0)), "RAIL"),
        lodMat(place(new THREE.CylinderGeometry(3, 3, 0.6, 16), T(0, DECK, 0)), "ANTHRACITE"),
        lodMat(place(new THREE.CylinderGeometry(3.2, 3.2, 3, 16), T(0, G + 0.9, 0)), "CAISSE"),
        lodMat(place(box(2.4, 2.6, 2, 0), T(-8.4, 1.3, 4.6)), "ANTHRACITE"),
      ],
    }
  },
}
