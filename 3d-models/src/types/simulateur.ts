/**
 * TYP-13 « Simulateur » — salle de simulation dynamique ≈ 20 × 14 m, présentée en écorché (sans toit, mur +z
 * supprimé) : écran de projection courbe, deux plateformes Stewart (hexapodes : 6 vérins entre embase et
 * châssis supérieur) portant chacune une cabine de 3 rangées × 4 sièges (harnais d'épaules + barres
 * ventrales), légèrement inclinées ; centrale hydraulique (bâche + 2 groupes moto-pompes) dans le coin
 * technique, passerelle d'embarquement avec escalier, entrée de file d'attente avec façade côté −x.
 */
import * as THREE from "three"
import { box, cylBetween, cylSide, cylUp, local, place, tubeThrough } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import { pieceName, r3, type ModelDefinition, type PieceSpec } from "../core/model.ts"
import { hydraulicCylinder, levelMatrix, motor, sensorBox } from "../kit/mechanical.ts"
import { lapBars, seats, shoulderHarness } from "../kit/vehicle.ts"
import { loft, rectSection } from "../core/loft.ts"

const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Bâtiment : x ∈ [−HX, HX], z ∈ [−HZ, HZ], murs de hauteur WALL_H. */
const HX = 10
const HZ = 7
const WALL_H = 8
const WALL_T = 0.3
const FLOOR_Y = 0.2

/* ── Plateformes Stewart ───────────────────────────────────────────── */

interface Platform {
  n: number
  c: THREE.Vector3
  /** Repère du châssis supérieur (origine au centre, y vers le haut de la cabine). */
  top: THREE.Matrix4
  /** Repère cabine : +x vers l'écran (−z monde), +z vers +x monde. */
  cab: THREE.Matrix4
}

const BASE_R = 2.05
const BASE_Y = FLOOR_Y + 0.45
const TOP_R = 1.35
const TOP_H = 2.55
const D_BASE = (13 * Math.PI) / 180
const D_TOP = (15 * Math.PI) / 180

function makePlatform(n: number, cx: number, cz: number, rx: number, rz: number): Platform {
  const c = V(cx, 0, cz)
  const top = new THREE.Matrix4().compose(V(cx, TOP_H, cz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), V(1, 1, 1))
  const cab = at(top, new THREE.Matrix4().makeRotationY(Math.PI / 2))
  return { n, c, top, cab }
}

const PLATFORMS = [makePlatform(1, -4.1, 0.6, -0.08, 0.035), makePlatform(2, 4.1, 0.6, 0.045, -0.075)]

const polar = (r: number, a: number, y: number) => V(r * Math.cos(a), y, r * Math.sin(a))

/** Six vérins : base_k± → top. Paires de base k à 90° + 120 k ; paires de tête décalées de 60°. */
function legs(p: Platform): { a: THREE.Vector3; b: THREE.Vector3; pair: number }[] {
  const out: { a: THREE.Vector3; b: THREE.Vector3; pair: number }[] = []
  for (let k = 0; k < 3; k++) {
    const th = Math.PI / 2 + (k * 2 * Math.PI) / 3
    for (const s of [-1, 1]) {
      const a = polar(BASE_R, th + s * D_BASE, BASE_Y).add(p.c)
      const tp = th + s * (Math.PI / 3 - D_TOP)
      const b = polar(TOP_R, tp, -0.28).applyMatrix4(p.top)
      out.push({ a, b, pair: k })
    }
  }
  return out
}

function uJoint(p: THREE.Vector3, dir: THREE.Vector3): Item[] {
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize())
  const m = new THREE.Matrix4().compose(p, q, V(1, 1, 1))
  return [
    { geo: place(box(0.3, 0.2, 0.3, 0.04), m), mat: "PIECE_CLAIR" },
    { geo: place(cylSide(0.07, 0.42, 10), m), mat: "PIECE_ACIER" },
    { geo: place(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 10).rotateZ(Math.PI / 2), m), mat: "PIECE_ACIER" },
  ]
}

const ROWS = [0.95, 0.0, -0.95]
const ROW_Y = [0.55, 0.85, 1.15]
const SEATS_Z = [-1.05, -0.35, 0.35, 1.05]

function cabinStructure(p: Platform): Item[] {
  const it: Item[] = []
  const C = (g: THREE.BufferGeometry, l: THREE.Matrix4) => place(g, at(p.cab, l))
  // châssis supérieur hexagonal + plancher
  it.push({ geo: place(new THREE.CylinderGeometry(1.7, 1.7, 0.22, 6), at(p.top, local(0, -0.12, 0))), mat: "ANTHRACITE" })
  it.push({ geo: C(box(3.3, 0.2, 3.25, 0.05), local(0, 0.1, 0)), mat: "CAISSE" })
  // gradins
  ROWS.forEach((x, i) => {
    const h = ROW_Y[i]! - 0.2
    it.push({ geo: C(box(0.75, h, 3.0, 0.03), local(x - 0.05, 0.2 + h / 2, 0)), mat: "CAISSE" })
    it.push(...seats(p.cab, [x], SEATS_Z, { floorY: ROW_Y[i]! }))
  })
  // flancs à profil oblique, tableau avant
  for (const s of [-1, 1]) {
    const sh = new THREE.Shape()
    sh.moveTo(-1.6, 0.2)
    sh.lineTo(1.65, 0.2)
    sh.lineTo(1.65, 1.15)
    sh.quadraticCurveTo(0.9, 1.25, 0, 1.75)
    sh.lineTo(-1.6, 2.15)
    sh.lineTo(-1.6, 0.2)
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1, curveSegments: 6 })
    g.translate(0, 0, -0.05)
    it.push({ geo: C(g, local(0, 0, s * 1.6)), mat: "CAISSE" })
  }
  it.push({ geo: C(box(0.12, 0.75, 3.1, 0.04), local(1.6, 0.6, 0)), mat: "CAISSE" })
  it.push({ geo: C(box(0.12, 0.5, 3.1, 0.04), local(-1.6, 0.45 + 1.1, 0)), mat: "ANTHRACITE" })
  return it
}

function baseStructure(p: Platform): Item[] {
  const it: Item[] = []
  it.push({ geo: place(new THREE.CylinderGeometry(2.6, 2.7, 0.18, 6), at(T(p.c.x, FLOOR_Y + 0.09, p.c.z), new THREE.Matrix4().makeRotationY(Math.PI / 6))), mat: "ANTHRACITE" })
  for (let k = 0; k < 3; k++) {
    const th = Math.PI / 2 + (k * 2 * Math.PI) / 3
    const m = new THREE.Matrix4().makeRotationY(-th).setPosition(polar(BASE_R, th, FLOOR_Y + 0.23).add(p.c))
    it.push({ geo: place(box(0.6, 0.22, 1.2, 0.04), m), mat: "ACIER" })
  }
  return it
}

/* ── Bâtiment, écran, passerelle, façade ───────────────────────────── */

function buildingItems(): Item[] {
  const it: Item[] = []
  const B = (lx: number, ly: number, lz: number, x: number, y: number, z: number, mat: Item["mat"], r = 0.05) => it.push({ geo: place(box(lx, ly, lz, r), T(x, y, z)), mat })
  // dalle
  B(2 * HX + 0.6, FLOOR_Y, 2 * HZ + 0.6, 0, FLOOR_Y / 2, 0, "BETON")
  // mur du fond (−z), mur droit (+x)
  B(2 * HX + 0.6, WALL_H, WALL_T, 0, WALL_H / 2, -HZ - WALL_T / 2, "TOIT")
  B(WALL_T, WALL_H, 2 * HZ + 0.3, HX + WALL_T / 2, WALL_H / 2, -WALL_T / 2 + 0.15, "TOIT")
  // mur gauche (−x) avec porte d'entrée (z ∈ [3, 4.4])
  const dz0 = 2.9, dz1 = 4.5, dh = 3.2
  B(WALL_T, WALL_H, dz0 + HZ + WALL_T, -HX - WALL_T / 2, WALL_H / 2, (dz0 - HZ - WALL_T) / 2, "TOIT")
  B(WALL_T, WALL_H, HZ - dz1, -HX - WALL_T / 2, WALL_H / 2, (HZ + dz1) / 2, "TOIT")
  B(WALL_T, WALL_H - dh, dz1 - dz0, -HX - WALL_T / 2, dh + (WALL_H - dh) / 2, (dz0 + dz1) / 2, "TOIT")
  // lisse haute de l'écorché
  B(2 * HX + 0.8, 0.3, 0.5, 0, WALL_H + 0.15, -HZ - WALL_T / 2, "ANTHRACITE")
  for (const x of [-HX - WALL_T / 2, HX + WALL_T / 2]) B(0.5, 0.3, 2 * HZ + 0.6, x, WALL_H + 0.15, 0, "ANTHRACITE")
  // tranches des murs coupés (+z)
  for (const x of [-HX - WALL_T / 2, HX + WALL_T / 2]) B(0.5, WALL_H, 0.3, x, WALL_H / 2, HZ + 0.15, "ANTHRACITE")
  return it
}

function screenItems(): Item[] {
  const it: Item[] = []
  const R = 12.5, cz = 6.2, a0 = (40 * Math.PI) / 180
  const secs: THREE.Vector3[][] = []
  for (let i = 0; i <= 28; i++) {
    const a = -a0 + (2 * a0 * i) / 28
    const dir = V(Math.sin(a), 0, -Math.cos(a))
    secs.push(rectSection(V(0, 4.3, cz).addScaledVector(dir, R), dir, V(0, 1, 0), 0.08, 2.9))
  }
  it.push({ geo: loft(secs), mat: "BETON" })
  // cadre arrière + pieds
  for (let i = 0; i <= 6; i++) {
    const a = -a0 + (2 * a0 * i) / 6
    const dir = V(Math.sin(a), 0, -Math.cos(a))
    const p = V(0, 0, cz).addScaledVector(dir, R + 0.3)
    it.push({ geo: cylBetween(V(p.x, FLOOR_Y, p.z), V(p.x, 7.3, p.z), 0.1, 8), mat: "ANTHRACITE" })
  }
  for (const y of [1.6, 7.0]) {
    const pts = []
    for (let i = 0; i <= 16; i++) {
      const a = -a0 + (2 * a0 * i) / 16
      pts.push(V(0, y, cz).addScaledVector(V(Math.sin(a), 0, -Math.cos(a)), R + 0.22))
    }
    it.push({ geo: tubeThrough(pts, 0.08, 32, 6), mat: "ANTHRACITE" })
  }
  return it
}

const GW_Y = 2.45
const GW_Z0 = 2.75
const GW_Z1 = 4.05

function gangwayItems(): Item[] {
  const it: Item[] = []
  const x0 = -6.2, x1 = 6.0
  it.push({ geo: place(box(x1 - x0, 0.16, GW_Z1 - GW_Z0, 0.03), T((x0 + x1) / 2, GW_Y - 0.08, (GW_Z0 + GW_Z1) / 2)), mat: "SUPPORT" })
  for (let x = x0 + 0.2; x <= x1; x += 2.4) for (const z of [GW_Z0 + 0.15, GW_Z1 - 0.15]) it.push({ geo: place(box(0.14, GW_Y - 0.36, 0.14, 0.02), T(x, FLOOR_Y + (GW_Y - 0.36) / 2, z)), mat: "SUPPORT" })
  // escalier (montée vers +x depuis la porte)
  const steps = 12
  const run = (x0 - (-HX + 0.3)) / steps
  for (let i = 0; i < steps; i++) {
    const h = FLOOR_Y + ((GW_Y - FLOOR_Y) * (i + 1)) / (steps + 1)
    it.push({ geo: place(box(run, h, GW_Z1 - GW_Z0, 0.02), T(-HX + 0.3 + (i + 0.5) * run, h / 2, (GW_Z0 + GW_Z1) / 2)), mat: "BETON" })
  }
  // garde-corps côté +z (continu) et côté cabines (portillons ouverts au droit des cabines)
  const rail = (a: THREE.Vector3, b: THREE.Vector3) => it.push({ geo: cylBetween(a, b, 0.035, 6), mat: "SUPPORT" })
  const fence = (xa: number, xb: number, z: number, ya = GW_Y, yb = GW_Y) => {
    const n = Math.max(1, Math.round(Math.abs(xb - xa) / 1.3))
    for (let i = 0; i <= n; i++) {
      const x = xa + ((xb - xa) * i) / n, y = ya + ((yb - ya) * i) / n
      it.push({ geo: place(cylUp(0.035, 1.05, 6), T(x, y + 0.52, z)), mat: "SUPPORT" })
    }
    for (const dy of [0.55, 1.05]) rail(V(xa, ya + dy, z), V(xb, yb + dy, z))
  }
  fence(-HX + 0.3, x0, GW_Z1, FLOOR_Y, GW_Y)
  fence(x0, x1, GW_Z1)
  for (const [a, b] of [[-6.2, -5.7], [-2.5, 2.5], [5.7, 6.0]] as const) fence(a, b, GW_Z0)
  fence(-HX + 0.3, x0, GW_Z0, FLOOR_Y, GW_Y)
  // pupitre opérateur sur la passerelle
  it.push({ geo: place(box(1.2, 1.1, 0.6, 0.05), T(0, GW_Y + 0.55, GW_Z0 + 0.45)), mat: "ANTHRACITE" })
  it.push({ geo: place(box(1.1, 0.06, 0.5, 0.02), T(0, GW_Y + 1.15, GW_Z0 + 0.4)), mat: "SUPPORT" })
  return it
}

function facadeItems(): Item[] {
  const it: Item[] = []
  const xF = -HX - WALL_T - 0.2
  const dz0 = 2.9, dz1 = 4.5, dh = 3.2
  const F = (lz: number, ly: number, z: number, y: number, mat: Item["mat"] = "CAISSE") => it.push({ geo: place(box(0.35, ly, lz, 0.06), T(xF, y, z)), mat })
  // façade à fronton, ouverte sur la porte
  F(dz0 - 0.2, 10, (0.2 + dz0) / 2, 5)
  F(6.6 - dz1, 10, (dz1 + 6.6) / 2, 5)
  F(dz1 - dz0, 10 - dh, (dz0 + dz1) / 2, dh + (10 - dh) / 2)
  it.push({ geo: place(box(0.5, 1.4, 5.2, 0.1), T(xF - 0.25, 8.4, 3.4)), mat: "ANTHRACITE" })
  it.push({ geo: place(box(0.2, 0.9, 4.4, 0.05), T(xF - 0.55, 8.4, 3.4)), mat: "SUPPORT" })
  // marquise d'entrée
  it.push({ geo: place(box(3.0, 0.18, 3.0, 0.05), T(xF - 1.5, dh + 0.3, (dz0 + dz1) / 2)), mat: "ANTHRACITE" })
  for (const z of [dz0 - 0.5, dz1 + 0.5]) it.push({ geo: place(cylUp(0.08, dh + 0.25, 8), T(xF - 2.8, (dh + 0.25) / 2, z)), mat: "SUPPORT" })
  // parvis + file d'attente en chicanes
  it.push({ geo: place(box(7, 0.12, 9, 0.03), T(xF - 3.6, 0.06, 3.2)), mat: "BETON" })
  const lanes = [0.6, 1.9, 5.0, 6.3]
  for (const z of lanes) {
    for (let x = -16.5; x <= -11.2; x += 1.3) it.push({ geo: place(cylUp(0.04, 1.0, 6), T(x, 0.62, z)), mat: "SUPPORT" })
    it.push({ geo: cylBetween(V(-16.5, 1.05, z), V(-11.2, 1.05, z), 0.03, 6), mat: "SUPPORT" })
  }
  return it
}

/* ── Centrale hydraulique ──────────────────────────────────────────── */

const HPU = V(8.2, FLOOR_Y, 4.7)

function hpuStructure(): Item[] {
  const it: Item[] = []
  // bâche
  it.push({ geo: place(box(1.7, 1.1, 3.2, 0.06), T(HPU.x, HPU.y + 0.55, HPU.z)), mat: "ACIER" })
  it.push({ geo: place(box(1.8, 0.08, 3.3, 0.02), T(HPU.x, HPU.y + 1.12, HPU.z)), mat: "ANTHRACITE" })
  // pompes sous les moteurs
  for (const dz of [-0.85, 0.85]) it.push({ geo: place(cylSide(0.16, 0.4, 12), T(HPU.x, HPU.y + 1.42, HPU.z + dz - 0.6 * Math.sign(dz))), mat: "ANTHRACITE" })
  // accumulateurs
  for (const x of [7.4, 8.0, 8.6]) it.push({ geo: place(new THREE.CapsuleGeometry(0.22, 1.4, 4, 12), T(x, HPU.y + 0.95, 6.65)), mat: "ACIER" })
  // cloison grillagée du local technique
  for (let z = 2.3; z <= 6.8; z += 1.5) it.push({ geo: place(cylUp(0.04, 1.1, 6), T(6.0, FLOOR_Y + 0.55, z)), mat: "SUPPORT" })
  it.push({ geo: cylBetween(V(6.0, FLOOR_Y + 1.1, 2.3), V(6.0, FLOOR_Y + 1.1, 6.8), 0.03, 6), mat: "SUPPORT" })
  // armoire électrique
  it.push({ geo: place(box(1.2, 2.0, 0.5, 0.05), T(8.6, FLOOR_Y + 1.0, 2.6)), mat: "ANTHRACITE" })
  // tuyauteries vers les plateformes (pression / retour)
  for (const [dz, r] of [[0, 0.07], [0.22, 0.055]] as const) {
    for (const p of PLATFORMS) {
      const tgt = p.c.clone().add(V(p.n === 1 ? 1.4 : -1.4, FLOOR_Y + 0.25, 1.9))
      it.push({
        geo: tubeThrough([V(HPU.x - 0.85, HPU.y + 0.35, 3.6 + dz), V(6.6, FLOOR_Y + 0.12, 3.3 + dz), V(5.5, FLOOR_Y + 0.12, 2.45 + dz), V(tgt.x, FLOOR_Y + 0.12, 2.45 + dz), tgt.clone().add(V(0, 0, dz))], r, 48, 6),
        mat: "ANTHRACITE",
      })
    }
  }
  return it
}

/* ── Définition ─────────────────────────────────────────────────────── */

export const model: ModelDefinition = {
  code: "TYP-13",
  build() {
    const pieces: PieceSpec[] = []
    const structure: GroupSpec[] = [
      { name: "S_BATIMENT", items: buildingItems() },
      { name: "S_ECRAN", items: screenItems() },
      { name: "S_PASSERELLE", items: gangwayItems() },
      { name: "S_FACADE", items: facadeItems() },
      { name: "S_CENTRALE", items: hpuStructure() },
    ]
    const PAIRS = ["A", "B", "C"]
    for (const p of PLATFORMS) {
      const n = p.n
      const P = `P${n}`
      const out = Math.sign(p.c.x) // côté extérieur de la salle
      structure.push({ name: `S_CABINE_${P}`, items: cabinStructure(p), extras: { explode: [0, 2.2, 0] } })
      structure.push({ name: `S_EMBASE_${P}`, items: baseStructure(p) })
      const L = legs(p)
      const seals: Item[] = []
      const baseJ: Item[] = [], topJ: Item[] = []
      for (let k = 0; k < 3; k++) {
        const body: Item[] = []
        for (const l of L.filter((x) => x.pair === k)) {
          const c = hydraulicCylinder(l.a, l.b, { radius: 0.13, bodyRatio: 0.55 })
          body.push(...c.body)
          seals.push(...c.seals)
          const d = l.b.clone().sub(l.a)
          baseJ.push(...uJoint(l.a.clone().addScaledVector(d.clone().normalize(), -0.12), d))
          topJ.push(...uJoint(l.b.clone().addScaledVector(d.clone().normalize(), 0.1), d))
        }
        const th = Math.PI / 2 + (k * 2 * Math.PI) / 3
        const radial = V(Math.cos(th), 0, Math.sin(th))
        pieces.push({
          name: pieceName("hydraulic_cylinder", `${P}_${PAIRS[k]}`),
          famille: "hydraulic_cylinder",
          libelle: `Vérins – plateforme ${n}, paire ${PAIRS[k]}`,
          explode: r3(radial.clone().multiplyScalar(2.2).add(V(0, 0.2, 0))),
          items: body,
        })
      }
      pieces.push({ name: pieceName("seals", P), famille: "seals", libelle: `Joints des vérins – plateforme ${n}`, explode: [out * 2.4, 0.9, 1.6], items: seals })
      pieces.push({ name: pieceName("bearings", `${P}_BASE`), famille: "bearings", libelle: `Cardans inférieurs des vérins – plateforme ${n}`, explode: [0, 0.5, 3.2], items: baseJ, focus: r3(p.c.clone().add(V(0, BASE_Y, 0))) })
      pieces.push({ name: pieceName("bearings", `${P}_TETE`), famille: "bearings", libelle: `Cardans supérieurs des vérins – plateforme ${n}`, explode: [0, 1.1, 0], items: topJ })
      // harnais et barres (3 rangées)
      const harness: Item[] = [], bars: Item[] = []
      ROWS.forEach((x, i) => {
        harness.push(...shoulderHarness(p.cab, [x], SEATS_Z, { floorY: ROW_Y[i]! }))
        bars.push(...lapBars(p.cab, [x], 2.9, { floorY: ROW_Y[i]! }))
      })
      pieces.push({ name: pieceName("harness", P), famille: "harness", libelle: `Harnais d'épaules – cabine ${n}`, explode: [0, 4.6, 0], items: harness })
      pieces.push({ name: pieceName("lap_bar", P), famille: "lap_bar", libelle: `Barres ventrales – cabine ${n}`, explode: [0, 3.4, -1.6], items: bars })
      // capteurs de position (un par paire de vérins, sur l'embase)
      const sens: Item[] = []
      for (let k = 0; k < 3; k++) {
        const th = Math.PI / 2 + (k * 2 * Math.PI) / 3
        const pos = polar(BASE_R + 0.55, th, FLOOR_Y + 0.38).add(p.c)
        sens.push(...sensorBox(new THREE.Matrix4().makeRotationY(-th).setPosition(pos), { size: 0.28 }))
      }
      pieces.push({ name: pieceName("sensors", P), famille: "sensors", libelle: `Capteurs de position – plateforme ${n}`, explode: [out * 1.2, 0.8, 2.4], items: sens })
    }

    // Centrale hydraulique : 2 groupes moto-pompes + capteurs
    ;[-0.85, 0.85].forEach((dz, i) => {
      const items = motor(levelMatrix(V(HPU.x, HPU.y + 1.16, HPU.z + dz)), { radius: 0.34, length: 1.0 })
      pieces.push({ name: pieceName("motor", `CENTRALE_${i + 1}`), famille: "motor", libelle: `Moto-pompe ${i + 1} – centrale hydraulique`, explode: [0, 2.2, i ? 1.6 : -1.2], items })
    })
    pieces.push({
      name: pieceName("sensors", "CENTRALE"),
      famille: "sensors",
      libelle: "Capteurs de pression et de niveau – centrale",
      explode: [-1.8, 0.6, 0],
      items: [3.5, 4.3, 5.1].flatMap((z) => sensorBox(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(HPU.x - 0.95, HPU.y + 0.7, z), { size: 0.26 })),
    })

    const lod: Item[] = [
      { geo: place(box(2 * HX, FLOOR_Y, 2 * HZ, 0), T(0, FLOOR_Y / 2, 0)), mat: "BETON" },
      { geo: place(box(2 * HX, WALL_H, WALL_T, 0), T(0, WALL_H / 2, -HZ)), mat: "TOIT" },
      { geo: place(box(WALL_T, WALL_H, 2 * HZ, 0), T(HX, WALL_H / 2, 0)), mat: "TOIT" },
      { geo: place(box(WALL_T, WALL_H, 2 * HZ, 0), T(-HX, WALL_H / 2, 0)), mat: "TOIT" },
      { geo: place(box(0.4, 10, 6.4, 0), T(-HX - 0.5, 5, 3.4)), mat: "CAISSE" },
      { geo: place(box(14, 5.8, 0.2, 0), T(0, 4.3, -5.6)), mat: "BETON" },
    ]
    for (const p of PLATFORMS) {
      lod.push({ geo: place(cylUp(1.8, TOP_H, 6), T(p.c.x, TOP_H / 2, p.c.z)), mat: "ANTHRACITE" })
      lod.push({ geo: place(box(3.3, 1.8, 3.3, 0), at(p.cab, local(0, 0.9, 0))), mat: "CAISSE" })
    }

    return {
      structure,
      pieces,
      cameras: [
        { name: "CAM_GLOBAL", position: [-13, 21, 25], target: [0.5, 2.2, -0.5] },
        { name: "CAM_PLATEFORME", position: [-9.75, 7.0, -3.7], target: [-4.0, 1.5, 0.8] },
        { name: "CAM_TECHNIQUE", position: [2.6, 5.4, 11.5], target: [7.8, 1.0, 4.4] },
      ],
      lod,
    }
  },
}
