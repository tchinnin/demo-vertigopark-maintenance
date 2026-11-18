/**
 * TYP-05 « Grande roue ».
 * Roue ≈ 40 m de diamètre (jante R 19,5 m, axe à 24,5 m), axe horizontal le long de z : la face de la roue
 * est vue depuis la caméra 3/4 (côté +z). Deux chevalets en A sur massifs béton, moyeu sur deux paliers,
 * double jante en treillis entretoisée, rayons en câbles tendus, 18 nacelles fermées suspendues entre les
 * deux jantes, quai d'embarquement avec escaliers et cabine, deux stations d'entraînement à pneus sur la
 * bande de roulement de la jante avant (+z), freins à friction sur la même bande.
 */
import * as THREE from "three"
import { box, cylBetween, cylSide, cylUp, local, place } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import type { MatKey } from "../core/materials.ts"
import { pieceName, r3, type ModelDefinition, type PieceSpec, type Vec3 } from "../core/model.ts"
import { gearbox, motor, sealRing, sensorBox, wheel } from "../kit/mechanical.ts"

/* ── Dimensions ─────────────────────────────────────────────────────── */

const H = 24.5 // hauteur de l'axe
const R = 19.5 // rayon de la membrure extérieure de jante
const RI = R - 1.1 // membrure intérieure (attache des rayons)
const RP = R + 0.5 // axe des pivots de nacelle
const ZR = 1.8 // demi-écartement des deux jantes
const N = 18 // nacelles
const PITCH = (Math.PI * 2) / N
const ZB = 2.6 // bande de roulement (jante avant)
const RB = R + 0.05 // centre radial de la bande
const ZH = 2.6 // flasques du moyeu
const ZP = 4.2 // paliers principaux (sommet des chevalets)
const DECK = 1.4 // hauteur du quai

const deg = (d: number) => (d * Math.PI) / 180
const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** Point de la roue : angle φ compté depuis le bas, positif vers +x. */
const polar = (phi: number, r: number, z: number) => V(r * Math.sin(phi), H - r * Math.cos(phi), z)
/** Repère local en φ : x = tangente, y = radial sortant, z = axe de la roue. */
const wheelFrame = (phi: number, r: number, z: number) => {
  const t = V(Math.cos(phi), Math.sin(phi), 0)
  const u = V(Math.sin(phi), -Math.cos(phi), 0)
  return new THREE.Matrix4().makeBasis(t, u, V(0, 0, 1)).setPosition(polar(phi, r, z))
}
const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)
const radial = (phi: number, k: number, dz = 0, dy = 0): Vec3 => r3(V(Math.sin(phi) * k, -Math.cos(phi) * k + dy, dz))
const ring = (radius: number, tube: number, z: number, mat: MatKey, radialSeg = 10, tubular = 144): Item => ({
  geo: place(new THREE.TorusGeometry(radius, tube, radialSeg, tubular), T(0, H, z)),
  mat,
})

/* ── Roue : jantes, entretoises, bande de roulement ─────────────────── */

function buildRim(): Item[] {
  const it: Item[] = []
  for (const z of [-ZR, ZR]) {
    it.push(ring(R, 0.28, z, "RAIL"), ring(RI, 0.2, z, "RAIL"))
    // treillis plan entre membrures (zigzag tous les 5°)
    for (let i = 0; i < 72; i++) {
      const a = deg(i * 5), b = deg(i * 5 + 5)
      it.push({ geo: cylBetween(polar(a, RI, z), polar(b, R, z), 0.08, 6), mat: "ACIER" })
    }
  }
  // entretoises entre jantes, à mi-pas entre nacelles (droites + croix)
  for (let k = 0; k < N; k++) {
    const p = k * PITCH + PITCH / 2
    it.push({ geo: cylBetween(polar(p, R, -ZR), polar(p, R, ZR), 0.13, 8), mat: "ACIER" })
    it.push({ geo: cylBetween(polar(p, RI, -ZR), polar(p, RI, ZR), 0.11, 8), mat: "ACIER" })
    it.push({ geo: cylBetween(polar(p - deg(3), R, -ZR), polar(p + deg(3), R, ZR), 0.07, 6), mat: "ACIER" })
    it.push({ geo: cylBetween(polar(p + deg(3), R, -ZR), polar(p - deg(3), R, ZR), 0.07, 6), mat: "ACIER" })
  }
  // bande de roulement (caisson plat) sur la jante avant, et ses consoles
  const band = new THREE.Shape()
  band.absarc(0, 0, RB + 0.25, 0, Math.PI * 2, false)
  const hole = new THREE.Path()
  hole.absarc(0, 0, RB - 0.25, 0, Math.PI * 2, true)
  band.holes.push(hole)
  const bandGeo = new THREE.ExtrudeGeometry(band, { depth: 0.3, bevelEnabled: false, curveSegments: 72 })
  it.push({ geo: place(bandGeo, T(0, H, ZB - 0.15)), mat: "ANTHRACITE" })
  for (let i = 0; i < 36; i++) {
    const p = deg(i * 10 + 5)
    it.push({ geo: cylBetween(polar(p, R, ZR + 0.15), polar(p, RB, ZB - 0.1), 0.07, 6), mat: "ACIER" })
  }
  return it
}

/* ── Moyeu ──────────────────────────────────────────────────────────── */

function buildHub(): Item[] {
  return [
    { geo: place(cylSide(0.45, ZP * 2 + 1.4, 20), T(0, H, 0)), mat: "ACIER" },
    { geo: place(cylSide(1.3, ZH * 2 - 0.4, 28), T(0, H, 0)), mat: "ACIER" },
    ...[-ZH, ZH].map((z) => ({ geo: place(cylSide(2.1, 0.28, 36), T(0, H, z)), mat: "ANTHRACITE" as MatKey })),
    ...[-ZH, ZH].map((z) => ({ geo: place(cylSide(0.9, 0.5, 24), T(0, H, z + Math.sign(z) * 0.35)), mat: "RAIL" as MatKey })),
  ]
}

/* ── Chevalets en A, massifs, quai ──────────────────────────────────── */

function buildSupports(): Item[] {
  const it: Item[] = []
  const footX = 12, footZ = 6.8, topY = H - 1.0
  for (const s of [-1, 1]) {
    const feet = [V(-footX, 0.6, s * footZ), V(footX, 0.6, s * footZ)]
    for (const f of feet) {
      it.push({ geo: cylBetween(f, V(Math.sign(f.x) * 0.6, topY, s * ZP), 0.42, 14), mat: "SUPPORT" })
      it.push({ geo: place(box(2.6, 1.2, 2.6, 0.08), T(f.x, 0.6, f.z)), mat: "BETON" })
    }
    // traverses horizontales du chevalet
    for (const y of [8, 15]) {
      const k = (y - 0.6) / (topY - 0.6)
      const x = footX + (0.6 - footX) * k, z = s * (footZ + (ZP - footZ) * k)
      it.push({ geo: cylBetween(V(-x, y, z), V(x, y, z), 0.22, 10), mat: "SUPPORT" })
    }
    // tête de chevalet (sellette sous palier)
    it.push({ geo: place(box(2.2, 0.5, 1.4, 0.06), T(0, topY - 0.1, s * ZP)), mat: "ANTHRACITE" })
  }
  return it
}

function buildPlatform(): Item[] {
  const it: Item[] = []
  // quai
  it.push({ geo: place(box(11, DECK, 6.8, 0.06), T(0, DECK / 2, 0)), mat: "BETON" })
  it.push({ geo: place(box(11.6, 0.12, 7.4, 0.04), T(0, DECK + 0.02, 0)), mat: "ANTHRACITE" })
  // escaliers d'accès (côté +z), entrée et sortie
  for (const x0 of [-3.2, 3.2]) {
    for (let i = 0; i < 5; i++) {
      const h = DECK * (1 - (i + 1) / 6)
      it.push({ geo: place(box(2.4, h, 0.4, 0.02), T(x0, h / 2, 3.4 + 0.2 + i * 0.4)), mat: "BETON" })
    }
    for (const dx of [-1.25, 1.25]) it.push({ geo: cylBetween(V(x0 + dx, DECK + 1.0, 3.4), V(x0 + dx, 1.0, 5.6), 0.04, 6), mat: "SUPPORT" })
  }
  // garde-corps arrière et latéraux
  const rail = (a: THREE.Vector3, b: THREE.Vector3) => {
    it.push({ geo: cylBetween(a.clone().setY(DECK + 1.0), b.clone().setY(DECK + 1.0), 0.04, 6), mat: "SUPPORT" })
    const n = Math.max(2, Math.round(a.distanceTo(b) / 1.2))
    for (let i = 0; i <= n; i++) {
      const p = a.clone().lerp(b, i / n)
      it.push({ geo: place(cylUp(0.035, 1.0, 6), T(p.x, DECK + 0.5, p.z)), mat: "SUPPORT" })
    }
  }
  rail(V(-5.4, 0, -3.3), V(5.4, 0, -3.3))
  rail(V(-5.4, 0, -3.3), V(-5.4, 0, -1.6))
  rail(V(5.4, 0, -3.3), V(5.4, 0, -1.6))
  // cabine de l'opérateur, sur le quai
  it.push({ geo: place(box(2.2, 2.4, 1.6, 0.1), T(-4.2, DECK + 1.2, 2.4)), mat: "ANTHRACITE" })
  it.push({ geo: place(box(2.5, 0.14, 1.9, 0.04), T(-4.2, DECK + 2.47, 2.4)), mat: "TOIT" })
  it.push({ geo: place(box(1.6, 0.8, 0.05, 0.01), T(-4.2, DECK + 1.75, 3.22)), mat: "SIEGE" })
  // portillons d'embarquement
  for (const x of [-1.8, 1.8]) it.push({ geo: place(box(0.12, 1.1, 0.12, 0.02), T(x, DECK + 0.55, 1.6)), mat: "SUPPORT" })
  return it
}

/* ── Nacelles ───────────────────────────────────────────────────────── */

/** Nacelle fermée suspendue verticalement sous le pivot p (structure). */
function gondola(p: THREE.Vector3): Item[] {
  const it: Item[] = []
  const P = (g: THREE.BufferGeometry, x: number, y: number, z: number) => place(g, T(p.x + x, p.y + y, p.z + z))
  const top = -0.45
  // suspentes
  for (const z of [-1.0, 1.0]) it.push({ geo: cylBetween(V(p.x, p.y, Math.sign(z) * 1.3), V(p.x, p.y + top, z), 0.06, 6), mat: "ACIER" })
  // toit, vitrage, caisse
  it.push({ geo: P(box(2.1, 0.32, 2.3, 0.14), 0, top - 0.16, 0), mat: "CAISSE" })
  it.push({ geo: P(box(1.92, 1.15, 2.12, 0.04), 0, top - 0.32 - 0.575, 0), mat: "SIEGE" })
  it.push({ geo: P(box(2.06, 1.2, 2.26, 0.16), 0, top - 1.47 - 0.6, 0), mat: "CAISSE" })
  // montants de fenêtres
  for (const x of [-0.98, 0, 0.98]) for (const z of [-1.08, 1.08]) it.push({ geo: P(box(0.08, 1.15, 0.08, 0), x, top - 0.9, z), mat: "ACIER" })
  for (const z of [-0.36, 0.36]) for (const x of [-0.98, 0.98]) it.push({ geo: P(box(0.08, 1.15, 0.08, 0), x, top - 0.9, z), mat: "ACIER" })
  // lisse basse de vitrage
  it.push({ geo: P(box(2.1, 0.08, 2.3, 0.02), 0, top - 1.47, 0), mat: "ACIER" })
  return it
}

/** Arbre de pivot entre les deux jantes + consoles (structure). */
function pivotShaft(phi: number): Item[] {
  return [
    { geo: cylBetween(polar(phi, RP, -ZR - 0.15), polar(phi, RP, ZR + 0.15), 0.09, 10), mat: "ACIER" },
    ...[-ZR, ZR].map((z) => ({ geo: cylBetween(polar(phi, R - 0.1, z), polar(phi, RP + 0.1, z), 0.12, 8), mat: "ACIER" as MatKey })),
  ]
}

/** Roulements de pivot d'une nacelle (pièce). */
function pivotBearings(phi: number): Item[] {
  return [-1.3, 1.3].flatMap((z) => [
    { geo: place(cylSide(0.22, 0.32, 16), T(...polar(phi, RP, z).toArray())), mat: "PIECE_CLAIR" as MatKey },
    { geo: place(cylSide(0.27, 0.06, 16), T(...polar(phi, RP, z + Math.sign(z) * 0.18).toArray())), mat: "PIECE_ACIER" as MatKey },
  ])
}

/* ── Stations d'entraînement ────────────────────────────────────────── */

interface Drive {
  structure: Item[]
  tyres: Item[]
  motors: Item[]
  gearboxes: Item[]
  seals: Item[]
  brake: Item[]
  sensor: Item[]
}

function driveStation(side: -1 | 1): Drive {
  const d: Drive = { structure: [], tyres: [], motors: [], gearboxes: [], seals: [], brake: [], sensor: [] }
  const rt = RB + 0.25 + 0.5 // centre des pneus
  const zG = ZB + 0.75 // réducteurs
  const tyrePos: THREE.Vector3[] = []
  for (const a of [17.5, 24.5]) {
    const phi = side * deg(a)
    const c = polar(phi, rt, ZB)
    tyrePos.push(c)
    d.tyres.push(...wheel(T(c.x, c.y, c.z), { radius: 0.5, width: 0.42, mat: "PIECE_SOMBRE" }))
    d.tyres.push({ geo: place(cylSide(0.36, 0.46, 20), T(c.x, c.y, c.z)), mat: "PIECE_ACIER" })
    // réducteur + moteur en ligne sur l'arbre du pneu, côté extérieur (+z)
    const gs = 0.62
    d.gearboxes.push(...gearbox(T(c.x, c.y - gs * 0.55, zG), { size: gs }))
    d.seals.push(...sealRing(T(c.x, c.y, zG - gs * 0.38 - 0.06), { radius: 0.16, tube: 0.045 }))
    d.motors.push(...motor(T(c.x, c.y - 0.32, zG + gs * 0.375 + 0.5), { radius: 0.32, length: 0.75 }))
    // arbre pneu → réducteur
    d.structure.push({ geo: cylBetween(V(c.x, c.y, ZB), V(c.x, c.y, zG - 0.2), 0.08, 10), mat: "ACIER" })
    // console + poteau
    const base = c.y - gs * 0.55
    d.structure.push({ geo: place(box(1.1, 0.12, 2.0, 0.03), T(c.x, base - 0.06, zG + 0.5)), mat: "ANTHRACITE" })
    d.structure.push({ geo: place(box(0.45, base - 0.12, 0.45, 0.04), T(c.x, (base - 0.12) / 2, zG + 0.5)), mat: "SUPPORT" })
    d.structure.push({ geo: place(box(1.0, 0.3, 1.0, 0.05), T(c.x, 0.15, zG + 0.5)), mat: "BETON" })
  }
  // longeron entre les deux poteaux
  const [a, b] = tyrePos as [THREE.Vector3, THREE.Vector3]
  d.structure.push({ geo: cylBetween(V(a.x, 1.6, zG + 0.5), V(b.x, Math.min(a.y, b.y) - 0.6, zG + 0.5), 0.1, 8), mat: "SUPPORT" })
  // capteur de vitesse de la bande
  const sphi = side * deg(21)
  d.sensor.push(...sensorBox(wheelFrame(sphi, RB + 0.55, ZB + 0.05), { size: 0.3 }))
  d.structure.push({ geo: cylBetween(polar(sphi, RB + 0.6, ZB + 0.05), polar(sphi, rt, zG - 0.3), 0.04, 6), mat: "ANTHRACITE" })

  // frein à friction : étrier à deux mâchoires pinçant la bande, en φ = ±31°
  const bphi = side * deg(31)
  const bm = wheelFrame(bphi, RB, ZB)
  for (const s of [-1, 1]) {
    d.brake.push({ geo: place(box(0.7, 0.42, 0.16, 0.04), at(bm, local(0, 0, s * 0.3))), mat: "PIECE_ACIER" })
    d.brake.push({ geo: place(box(0.6, 0.36, 0.06, 0.015), at(bm, local(0, 0, s * 0.19))), mat: "PIECE_CLAIR" })
    d.brake.push({ geo: place(cylSide(0.11, 0.16, 12), at(bm, local(0, 0, s * 0.46))), mat: "PIECE_SOMBRE" })
  }
  d.brake.push({ geo: place(box(0.7, 0.16, 0.76, 0.04), at(bm, local(0, 0.36, 0))), mat: "PIECE_ACIER" })
  // potence du frein
  const bTop = polar(bphi, RB + 0.45, ZB)
  const bFoot = V(bTop.x + side * 0.6, 0, ZB + 0.6)
  d.structure.push({ geo: cylBetween(bTop, V(bTop.x + side * 0.6, bTop.y - 0.6, ZB + 0.6), 0.1, 8), mat: "SUPPORT" })
  d.structure.push({ geo: cylBetween(V(bTop.x + side * 0.6, bTop.y - 0.6, ZB + 0.6), bFoot, 0.14, 8), mat: "SUPPORT" })
  d.structure.push({ geo: place(box(0.8, 0.3, 0.8, 0.05), T(bFoot.x, 0.15, bFoot.z)), mat: "BETON" })
  return d
}

/* ── Définition ─────────────────────────────────────────────────────── */

export const model: ModelDefinition = {
  code: "TYP-05",
  build() {
    const structure: GroupSpec[] = []
    const pieces: PieceSpec[] = []
    const add = (famille: PieceSpec["famille"], suffix: string, libelle: string, explode: Vec3, items: Item[]) =>
      pieces.push({ name: pieceName(famille, suffix), famille, libelle, explode, items })

    structure.push({ name: "S_CHEVALETS", items: buildSupports() })
    structure.push({ name: "S_JANTES", items: buildRim() })
    structure.push({ name: "S_MOYEU", items: buildHub() })
    structure.push({ name: "S_QUAI", items: buildPlatform() })

    // Nacelles, pivots, roulements de pivot (par secteur de 3 nacelles)
    const gondolas: Item[] = []
    const shafts: Item[] = []
    for (let s = 0; s < 6; s++) {
      const bearings: Item[] = []
      for (let j = 0; j < 3; j++) {
        const phi = (s * 3 + j) * PITCH
        gondolas.push(...gondola(polar(phi, RP, 0)))
        shafts.push(...pivotShaft(phi))
        bearings.push(...pivotBearings(phi))
      }
      const mid = (s * 3 + 1) * PITCH
      add("bearings", `PIVOTS_S${s + 1}`, `Roulements de pivot – nacelles ${s * 3 + 1} à ${s * 3 + 3}`, radial(mid, 2.2, 3.2), bearings)
    }
    structure.push({ name: "S_NACELLES", items: gondolas })
    structure.push({ name: "S_PIVOTS", items: shafts })

    // Rayons : câbles tendus du moyeu à la membrure intérieure, groupés par secteur de 60°
    for (let s = 0; s < 6; s++) {
      const items: Item[] = []
      for (let j = 0; j < 6; j++) {
        const phi = deg(s * 60 + j * 10 + 5)
        for (const z of [-1, 1]) {
          const a = polar(phi, 1.95, z * ZH), b = polar(phi, RI - 0.15, z * ZR)
          items.push({ geo: cylBetween(a, b, 0.075, 6), mat: "PIECE_SOMBRE" })
          // ridoir (tendeur) visible près de la jante
          items.push({ geo: cylBetween(a.clone().lerp(b, 0.86), a.clone().lerp(b, 0.92), 0.15, 8), mat: "PIECE_ACIER" })
        }
      }
      const mid = deg(s * 60 + 30)
      add("cables", `RAYONS_S${s + 1}`, `Câbles de rayon – secteur ${s + 1}`, radial(mid, 3, 1.2), items)
    }

    // Paliers principaux, joints, codeur
    for (const [z, suf, lib] of [[ZP, "MOYEU_AV", "avant"], [-ZP, "MOYEU_AR", "arrière"]] as const) {
      add("bearings", suf, `Palier principal du moyeu – ${lib}`, [0, 1.6, Math.sign(z) * 3], [
        { geo: place(box(1.9, 1.3, 0.9, 0.1), T(0, H - 0.5, z)), mat: "PIECE_CLAIR" },
        { geo: place(cylSide(0.85, 0.95, 28), T(0, H, z)), mat: "PIECE_CLAIR" },
        { geo: place(box(2.3, 0.18, 1.1, 0.04), T(0, H - 1.1, z)), mat: "PIECE_ACIER" },
      ])
    }
    add("seals", "MOYEU", "Joints des paliers principaux", [0, 3.2, 0], [ZP, -ZP].flatMap((z) =>
      [-0.6, 0.6].flatMap((dz) => sealRing(T(0, H, z + dz), { radius: 0.6, tube: 0.12 }))))
    add("sensors", "MOYEU", "Codeur de rotation du moyeu", [-1.2, 1.4, 2.4], [
      ...sensorBox(T(0, H, ZP + 0.95), { size: 0.5 }),
      { geo: place(cylSide(0.3, 0.3, 16), T(0, H, ZP + 0.62)), mat: "PIECE_SOMBRE" },
    ])

    // Stations d'entraînement
    const drives = { G: driveStation(-1), D: driveStation(1) }
    const quaiSensors: Item[] = []
    for (const [k, d] of Object.entries(drives) as [string, Drive][]) {
      const sx = k === "G" ? -1 : 1
      const lib = k === "G" ? "gauche" : "droite"
      structure.push({ name: `S_ENTRAINEMENT_${k}`, items: d.structure })
      add("wheels", `ENTR_${k}`, `Pneus d'entraînement de jante – station ${lib}`, [sx * 1.6, -0.6, 2.2], d.tyres)
      add("gearbox", `ENTR_${k}`, `Réducteurs d'entraînement – station ${lib}`, [sx * 0.8, 1.6, 3.2], d.gearboxes)
      add("motor", `ENTR_${k}`, `Moteurs d'entraînement – station ${lib}`, [sx * 1.2, 0.4, 4.6], d.motors)
      add("friction_brakes", `JANTE_${k}`, `Frein à friction de jante – côté ${k === "G" ? "gauche" : "droit"}`, [sx * 2.4, 0.6, 2.4], d.brake)
      add("sensors", `ENTR_${k}`, `Capteur de vitesse de jante – station ${lib}`, [sx * 1.4, -0.4, 2], d.sensor)
      add("seals", `REDUCTEURS_${k}`, `Joints de sortie des réducteurs – station ${lib}`, [sx * 0.6, 1.0, 2.0], d.seals)
    }
    // capteurs de présence nacelle au quai
    for (const x of [-1.6, 1.6]) {
      quaiSensors.push({ geo: place(cylUp(0.05, 1.4, 8), T(x, DECK + 0.7, -1.7)), mat: "PIECE_ACIER" })
      quaiSensors.push(...sensorBox(T(x, DECK + 1.5, -1.62), { size: 0.26 }))
    }
    add("sensors", "QUAI", "Capteurs de présence nacelle au quai", [0, 1.2, -2.4], quaiSensors)

    // LOD : silhouette
    const lod: Item[] = []
    for (const z of [-ZR, ZR]) lod.push({ geo: place(new THREE.TorusGeometry(R, 0.35, 4, 40), T(0, H, z)), mat: "RAIL" })
    lod.push({ geo: place(cylSide(1.4, ZP * 2, 10), T(0, H, 0)), mat: "ACIER" })
    for (const s of [-1, 1]) for (const fx of [-12, 12]) lod.push({ geo: cylBetween(V(fx, 0, s * 6.8), V(Math.sign(fx) * 0.6, H - 1, s * ZP), 0.45, 5), mat: "SUPPORT" })
    for (let k = 0; k < N; k++) {
      const p = polar(k * PITCH, RP, 0)
      lod.push({ geo: place(box(2.1, 2.6, 2.3, 0), T(p.x, p.y - 1.75, 0)), mat: "CAISSE" })
      lod.push({ geo: cylBetween(polar(k * PITCH, 1.5, 0), polar(k * PITCH, RI, 0), 0.1, 3), mat: "ACIER" })
    }
    lod.push({ geo: place(box(11, DECK, 6.8, 0), T(0, DECK / 2, 0)), mat: "BETON" })

    return {
      structure,
      pieces,
      cameras: [
        { name: "CAM_GLOBAL", position: [-30, 33, 76], target: [0, 21.5, 0] },
        { name: "CAM_ENTRAINEMENT", position: [-1.5, 7.5, 12.5], target: [-7.2, 5, 3] },
        { name: "CAM_MOYEU", position: [-11, 30, 19], target: [0, 24, 2.5] },
        { name: "CAM_NACELLES", position: [-30, 18, 25], target: [-15, 13.5, 0] },
      ],
      lod,
    }
  },
}
