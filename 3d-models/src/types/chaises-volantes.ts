/**
 * TYP-04 « Chaises volantes ».
 * Plateforme ronde (garde-corps Ø 22 m), tour centrale ≈ 12 m, tête inclinable (plateau de basculement
 * + couronne d'orientation + couronne tournante avec chapiteau), 24 sièges suspendus par deux câbles,
 * écartés vers l'extérieur comme en rotation. Pose dynamique : la couronne est inclinée de 7°.
 */
import * as THREE from "three"
import { box, cylBetween, cylUp, local, place } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import { pieceName, r3, type ModelDefinition, type PieceSpec, type Vec3 } from "../core/model.ts"
import { cable, gearbox, hydraulicCylinder, motor, sensorBox } from "../kit/mechanical.ts"
import { operatorCabin, roundPlatform } from "../kit/site.ts"

const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)
const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Côté accès / caméra : direction (−x, +z). */
const FRONT = (3 * Math.PI) / 4
const PLAT_H = 0.4
const PLAT_R = 10
const FENCE_R = 11
/** Pivot de la tête (haut de la tour). */
const HEAD_Y = 9.7
const TILT = (7 * Math.PI) / 180
/** Rayon d'accrochage des sièges sur la couronne, longueur des câbles, angle d'écartement. */
const RIM_R = 6.4
const CABLE_L = 5.6
const SWING = (38 * Math.PI) / 180
const SEATS = 24
const SECTORS = 6

/** Repère incliné de la tête (axe d'inclinaison = direction de visée, pour une inclinaison lisible). */
const tiltM = new THREE.Matrix4()
  .makeTranslation(0, HEAD_Y, 0)
  .multiply(new THREE.Matrix4().makeRotationAxis(V(Math.cos(FRONT), 0, Math.sin(FRONT)), TILT))
const onHead = (r: number, y: number, a: number) => V(r * Math.cos(a), y, r * Math.sin(a)).applyMatrix4(tiltM)
/** Repère dans la tête : origine (r, y) à l'angle a, +x radial, +z tangent. */
const headFrame = (r: number, y: number, a: number) => at(tiltM, new THREE.Matrix4().makeRotationY(-a).setPosition(r * Math.cos(a), y, r * Math.sin(a)))
const radial = (a: number, k: number, dy = 0): Vec3 => r3(V(Math.cos(a) * k, dy, Math.sin(a) * k))

/* ── Tête : plateau, couronne d'orientation, couronne tournante, chapiteau ── */

function headStructure(): { head: Item[]; crown: Item[] } {
  const head: Item[] = []
  const crown: Item[] = []
  // Plateau de basculement (non tournant) + articulation sur la tour
  head.push({ geo: place(cylUp(2.25, 0.24, 32), at(tiltM, T(0, -0.62, 0))), mat: "ANTHRACITE" })
  head.push({ geo: place(cylUp(0.75, 0.5, 20), at(tiltM, T(0, -0.95, 0))), mat: "ACIER" })
  // Moyeu tournant
  crown.push({ geo: place(cylUp(1.05, 0.7, 28), at(tiltM, T(0, 0.08, 0))), mat: "ACIER" })
  crown.push({ geo: place(cylUp(0.6, 0.5, 20), at(tiltM, T(0, 0.6, 0))), mat: "ACIER" })
  // Bras radiaux + haubans
  const ARMS = 12
  for (let i = 0; i < ARMS; i++) {
    const a = (i / ARMS) * Math.PI * 2 + Math.PI / ARMS
    const L = RIM_R + 0.2 - 0.9
    crown.push({ geo: place(box(L, 0.2, 0.16, 0.03), at(headFrame(0.9 + L / 2, 0.1, a), new THREE.Matrix4())), mat: "ACIER" })
    crown.push({ geo: cylBetween(onHead(0.55, 0.8, a), onHead(RIM_R * 0.75, 0.2, a), 0.05, 6), mat: "SUPPORT" })
  }
  // Anneau d'accrochage
  crown.push({ geo: place(new THREE.TorusGeometry(RIM_R, 0.09, 8, 72).rotateX(Math.PI / 2), at(tiltM, T(0, 0.0, 0))), mat: "ACIER" })
  // Chapiteau conique (polygonal) + bandeau + lambrequin festonné + épi de faîtage
  const roofR = 7.15
  crown.push({ geo: place(new THREE.CylinderGeometry(0.35, roofR, 2.3, 24, 1), at(tiltM, T(0, 0.33 + 1.15, 0))), mat: "TOIT" })
  const band = new THREE.LatheGeometry([new THREE.Vector2(roofR - 0.12, 0.05), new THREE.Vector2(roofR + 0.08, 0.05), new THREE.Vector2(roofR + 0.08, 0.5), new THREE.Vector2(roofR - 0.12, 0.5), new THREE.Vector2(roofR - 0.12, 0.05)], 48)
  crown.push({ geo: place(band, tiltM), mat: "CAISSE" })
  const SCALLOPS = 36
  for (let i = 0; i < SCALLOPS; i++) {
    const a = (i / SCALLOPS) * Math.PI * 2
    const w = (Math.PI * 2 * (roofR + 0.08)) / SCALLOPS / 2
    const s = new THREE.Shape()
    s.moveTo(-w, 0)
    s.absarc(0, 0, w, Math.PI, 2 * Math.PI, false)
    s.lineTo(-w, 0)
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 6 })
    g.scale(1, 0.85, 1)
    crown.push({ geo: place(g, at(tiltM, new THREE.Matrix4().makeRotationY(Math.PI / 2 - a).setPosition((roofR + 0.06) * Math.cos(a), 0.07, (roofR + 0.06) * Math.sin(a)))), mat: i % 2 ? "ANTHRACITE" : "CAISSE" })
  }
  crown.push({ geo: place(cylUp(0.12, 1.0, 10), at(tiltM, T(0, 3.0, 0))), mat: "ACIER" })
  crown.push({ geo: place(new THREE.SphereGeometry(0.28, 14, 10), at(tiltM, T(0, 3.55, 0))), mat: "CAISSE" })
  return { head, crown }
}

/* ── Sièges ──────────────────────────────────────────────────────────── */

interface SeatOut {
  seat: Item[]
  cables: Item[]
  lap: Item[]
  swivel: Item[]
  hanger: Item[]
}

function swingSeat(a: number): SeatOut {
  const c = onHead(RIM_R, -0.38, a)
  const rho = V(Math.cos(a), 0, Math.sin(a))
  const dir = rho.clone().multiplyScalar(Math.sin(SWING)).add(V(0, -Math.cos(SWING), 0)) // vers le siège
  const up = dir.clone().negate()
  const fwd = V(-Math.sin(a), 0, Math.cos(a))
  const side = new THREE.Vector3().crossVectors(fwd, up)
  const origin = c.clone().addScaledVector(dir, CABLE_L + 0.85)
  const M = new THREE.Matrix4().makeBasis(fwd, up, side).setPosition(origin)
  const P = (g: THREE.BufferGeometry, l: THREE.Matrix4) => place(g, at(M, l))
  const seat: Item[] = [
    { geo: P(box(0.6, 0.07, 0.6, 0.03), local(0, -0.08)), mat: "CAISSE" },
    { geo: P(box(0.07, 0.8, 0.6, 0.03), local(-0.31, 0.32, 0, 0, 0, 0.12)), mat: "CAISSE" },
    { geo: P(box(0.5, 0.09, 0.52, 0.04), local(0.02, 0.0)), mat: "SIEGE" },
    { geo: P(box(0.08, 0.62, 0.52, 0.04), local(-0.25, 0.36, 0, 0, 0, 0.12)), mat: "SIEGE" },
    { geo: P(box(0.08, 0.45, 0.4, 0.02), local(0.3, -0.3)), mat: "CAISSE" },
    { geo: P(box(0.22, 0.05, 0.4, 0.02), local(0.38, -0.52)), mat: "SIEGE" },
  ]
  for (const z of [-0.3, 0.3]) seat.push({ geo: P(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6), local(0, 0.4, z)), mat: "ACIER" })
  const wp = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(M)
  // Barre ventrale : traverse avant + deux bras articulés sur les montants
  const lap: Item[] = [
    { geo: cylBetween(wp(0.34, 0.36, -0.3), wp(0.34, 0.36, 0.3), 0.04, 8), mat: "PIECE_ACIER" },
    { geo: cylBetween(wp(0, 0.5, -0.3), wp(0.34, 0.36, -0.3), 0.035, 6), mat: "PIECE_ACIER" },
    { geo: cylBetween(wp(0, 0.5, 0.3), wp(0.34, 0.36, 0.3), 0.035, 6), mat: "PIECE_ACIER" },
    { geo: P(box(0.1, 0.1, 0.12, 0.02), local(0.34, 0.36, 0)), mat: "PIECE_SOMBRE" },
  ]
  const cables: Item[] = []
  for (const z of [-0.3, 0.3]) cables.push({ geo: cylBetween(wp(0, 0.85, z), c.clone().addScaledVector(side, z), 0.03, 6), mat: "PIECE_SOMBRE" })
  const hanger: Item[] = [
    { geo: cylBetween(c.clone().addScaledVector(side, -0.34), c.clone().addScaledVector(side, 0.34), 0.04, 6), mat: "ACIER" },
    { geo: cylBetween(c.clone().addScaledVector(up, 0.2), onHead(RIM_R, 0, a), 0.035, 6), mat: "ACIER" },
  ]
  const swivel: Item[] = [
    { geo: cylBetween(c, c.clone().addScaledVector(up, 0.22), 0.075, 10), mat: "PIECE_CLAIR" },
    { geo: place(new THREE.SphereGeometry(0.06, 8, 6), new THREE.Matrix4().makeTranslation(c.x, c.y, c.z)), mat: "PIECE_ACIER" },
  ]
  return { seat, cables, lap, swivel, hanger }
}

/* ── Définition ─────────────────────────────────────────────────────── */

export const model: ModelDefinition = {
  code: "TYP-04",
  build() {
    const pieces: PieceSpec[] = []
    const structure: GroupSpec[] = []
    const CROWN_UP = 3

    // Site + tour
    const site: Item[] = [...roundPlatform({ radius: PLAT_R, height: PLAT_H, fenceRadius: FENCE_R, openingAngle: FRONT, openingWidth: 0.3 })]
    site.push(...operatorCabin((FENCE_R + 1.6) * Math.cos(FRONT - 1.15), (FENCE_R + 1.6) * Math.sin(FRONT - 1.15), { rotY: -(FRONT - 1.15), w: 1.8, d: 2.2, h: 2.4 }))
    const tower: Item[] = [
      { geo: place(new THREE.CylinderGeometry(1.7, 1.9, 0.9, 8), T(0, PLAT_H + 0.45, 0)), mat: "ANTHRACITE" },
      { geo: place(new THREE.CylinderGeometry(0.42, 0.62, HEAD_Y - 1.0 - PLAT_H - 0.9, 16), T(0, (HEAD_Y - 1.0 + PLAT_H + 0.9) / 2, 0)), mat: "SUPPORT" },
    ]
    for (const y of [3.2, 5.6, 7.9]) tower.push({ geo: place(cylUp(0.68, 0.18, 16), T(0, y, 0)), mat: "ACIER" })
    // Groupe hydraulique au pied de la tour
    const hpuA = FRONT + 0.75
    const hpu = V(2.6 * Math.cos(hpuA), PLAT_H, 2.6 * Math.sin(hpuA))
    const hpuM = new THREE.Matrix4().makeRotationY(-hpuA).setPosition(hpu)
    tower.push({ geo: place(box(0.9, 0.8, 1.4, 0.06), at(hpuM, T(0, 0.4, 0))), mat: "ANTHRACITE" })
    pieces.push({ name: pieceName("motor", "HYDRAULIQUE"), famille: "motor", libelle: "Moteur du groupe hydraulique", explode: [...radial(hpuA, 2.2, 1.2)] as Vec3, items: motor(at(hpuM, T(0, 0.8, 0)), { radius: 0.27, length: 0.8 }) })
    // Flexibles hydrauliques vers le collier des vérins
    for (const dz of [-0.15, 0.15]) {
      const s = V(0.3, 1.0, dz).applyMatrix4(hpuM)
      tower.push(...cable([s, s.clone().add(V(0, 0.3, 0)), V(0.9 * Math.cos(hpuA), 1.9, 0.9 * Math.sin(hpuA)), V(0.62 * Math.cos(hpuA + dz), 4.5, 0.62 * Math.sin(hpuA + dz)), V(0.7 * Math.cos(hpuA + dz), 5.5, 0.7 * Math.sin(hpuA + dz))], { radius: 0.04, mat: "ANTHRACITE" }))
    }
    structure.push({ name: "S_PLATEFORME", items: site }, { name: "S_TOUR", items: tower })

    const { head, crown } = headStructure()

    // Couronne d'orientation (roulement) + joint
    const ringItems: Item[] = [{ geo: place(new THREE.TorusGeometry(1.4, 0.15, 10, 48).rotateX(Math.PI / 2), at(tiltM, T(0, -0.36, 0))), mat: "PIECE_CLAIR" }]
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2
      ringItems.push({ geo: place(cylUp(0.045, 0.42, 6), at(tiltM, T(1.4 * Math.cos(a), -0.36, 1.4 * Math.sin(a)))), mat: "PIECE_ACIER" })
    }
    pieces.push({ name: pieceName("bearings", "COURONNE"), famille: "bearings", libelle: "Couronne d'orientation de la tête", explode: [0, 1.6, 0], items: ringItems })
    pieces.push({
      name: pieceName("seals", "COURONNE"),
      famille: "seals",
      libelle: "Joint d'étanchéité de la couronne",
      explode: [...radial(FRONT, 1.2, 0.8)] as Vec3,
      items: [{ geo: place(new THREE.TorusGeometry(1.62, 0.05, 8, 48).rotateX(Math.PI / 2), at(tiltM, T(0, -0.44, 0))), mat: "PIECE_SOMBRE" }],
    })

    // Motoréducteurs d'entraînement (sous le plateau, côté accès)
    ;[-0.45, 0.45].forEach((da, k) => {
      const a = FRONT + da
      const g = headFrame(1.78, -0.74 - 0.62, a)
      const n = k + 1
      pieces.push({
        name: pieceName("gearbox", `ROT${n}`),
        famille: "gearbox",
        libelle: `Réducteur d'entraînement ${n}`,
        explode: radial(a, 1.8, -1.2),
        items: [...gearbox(g, { size: 0.62 }), { geo: place(cylUp(0.2, 0.42, 18), at(tiltM, T(1.78 * Math.cos(a), -0.32, 1.78 * Math.sin(a)))), mat: "PIECE_SOMBRE" }],
      })
      const tang = k === 0 ? -1 : 1
      pieces.push({
        name: pieceName("motor", `ROT${n}`),
        famille: "motor",
        libelle: `Moteur d'entraînement ${n}`,
        explode: r3(V(Math.cos(a) * 2.6 - Math.sin(a) * tang * 1.2, -0.6, Math.sin(a) * 2.6 + Math.cos(a) * tang * 1.2)),
        items: motor(at(g, local(0, 0.02, tang * 0.75)), { radius: 0.26, length: 0.75 }),
      })
      head.push({ geo: place(box(0.3, 0.3, 0.9, 0.03), at(g, local(-0.05, 0.75, tang * 0.35))), mat: "ACIER" })
    })

    // Vérins de basculement (tour → plateau) + joints
    const cylSeals: Item[] = []
    ;[Math.PI, 1.3, -1.3].forEach((da, k) => {
      const a = FRONT + da
      const base = V(0.72 * Math.cos(a), 5.6, 0.72 * Math.sin(a))
      const top = onHead(2.0, -0.75, a)
      const cyl = hydraulicCylinder(base, top, { radius: 0.13, bodyRatio: 0.55 })
      cylSeals.push(...cyl.seals)
      pieces.push({ name: pieceName("hydraulic_cylinder", `V${k + 1}`), famille: "hydraulic_cylinder", libelle: `Vérin de basculement ${k + 1}`, explode: radial(a, 1.8, 0), items: cyl.body })
    })
    pieces.push({ name: pieceName("seals", "VERINS"), famille: "seals", libelle: "Joints des vérins de basculement", explode: radial(FRONT, 2.2, -0.6), items: cylSeals })

    // Capteurs : vitesse de couronne (sous le plateau) + cellules d'accès
    pieces.push({
      name: pieceName("sensors", "COURONNE"),
      famille: "sensors",
      libelle: "Capteurs de vitesse de la couronne",
      explode: radial(FRONT, 2.2, -0.4),
      items: [-0.12, 0.12].flatMap((da) => sensorBox(at(headFrame(2.05, -0.92, FRONT + da), new THREE.Matrix4()), { size: 0.26 })),
    })
    const gate: Item[] = []
    const sens: Item[] = []
    for (const s of [-1, 1]) {
      const a = FRONT + s * 0.12
      const p = V(FENCE_R * Math.cos(a), 0, FENCE_R * Math.sin(a))
      gate.push({ geo: place(box(0.18, 1.3, 0.18, 0.03), T(p.x, 0.65, p.z)), mat: "SUPPORT" })
      sens.push(...sensorBox(T(p.x, 1.45, p.z), { size: 0.26 }))
    }
    structure.push({ name: "S_ACCES", items: gate })
    pieces.push({ name: pieceName("sensors", "ACCES"), famille: "sensors", libelle: "Cellules de contrôle d'accès", explode: radial(FRONT, 2, 1.2), items: sens })

    // Sièges
    const seats: Item[] = []
    const hangers: Item[] = []
    const cablesBy: Item[][] = Array.from({ length: SECTORS }, () => [])
    const lapBy: Item[][] = Array.from({ length: SECTORS }, () => [])
    const swivelBy: Item[][] = [[], [], []]
    const per = SEATS / SECTORS
    const a0 = FRONT - (Math.PI * 2) / SECTORS / 2 + Math.PI / SEATS // secteur 1 centré côté accès
    for (let i = 0; i < SEATS; i++) {
      const a = a0 + (i / SEATS) * Math.PI * 2
      const s = swingSeat(a)
      seats.push(...s.seat)
      hangers.push(...s.hanger)
      cablesBy[Math.floor(i / per)]!.push(...s.cables)
      lapBy[Math.floor(i / per)]!.push(...s.lap)
      swivelBy[Math.floor(i / (SEATS / 3))]!.push(...s.swivel)
    }
    crown.push(...hangers)
    structure.push({ name: "S_TETE", items: head }, { name: "S_COURONNE", items: crown, extras: { explode: [0, CROWN_UP, 0] } }, { name: "S_SIEGES", items: seats, extras: { explode: [0, CROWN_UP, 0] } })
    const secMid = (k: number, n: number) => a0 + ((k + 0.5) / n) * Math.PI * 2 - Math.PI / SEATS
    for (let k = 0; k < SECTORS; k++) {
      const a = secMid(k, SECTORS)
      pieces.push({ name: pieceName("cables", `S${k + 1}`), famille: "cables", libelle: `Câbles de suspension – secteur ${k + 1}`, explode: radial(a, 1.6, CROWN_UP), items: cablesBy[k]! })
      pieces.push({ name: pieceName("lap_bar", `S${k + 1}`), famille: "lap_bar", libelle: `Barres de sécurité – secteur ${k + 1}`, explode: radial(a, 2.4, CROWN_UP - 0.8), items: lapBy[k]! })
    }
    for (let k = 0; k < 3; k++) {
      const a = secMid(k, 3)
      pieces.push({ name: pieceName("bearings", `EMERILLONS${k + 1}`), famille: "bearings", libelle: `Émerillons de suspension – tiers ${k + 1}`, explode: radial(a, 2.2, CROWN_UP + 0.2), items: swivelBy[k]! })
    }

    // LOD
    const lod: Item[] = [
      { geo: place(new THREE.CylinderGeometry(PLAT_R, PLAT_R, PLAT_H, 20), T(0, PLAT_H / 2, 0)), mat: "BETON" },
      { geo: place(new THREE.CylinderGeometry(0.45, 0.65, HEAD_Y, 8), T(0, HEAD_Y / 2, 0)), mat: "SUPPORT" },
      { geo: place(new THREE.CylinderGeometry(0.35, 7.15, 2.6, 16), at(tiltM, T(0, 1.3, 0))), mat: "TOIT" },
    ]
    for (let i = 0; i < SEATS; i++) {
      const a = a0 + (i / SEATS) * Math.PI * 2
      const r = RIM_R + (CABLE_L + 0.6) * Math.sin(SWING)
      const p = onHead(RIM_R, 0, a)
      lod.push({ geo: place(box(0.6, 0.7, 0.6, 0), T(r * Math.cos(a), p.y - (CABLE_L + 0.6) * Math.cos(SWING), r * Math.sin(a))), mat: "CAISSE" })
    }

    return {
      structure,
      pieces,
      cameras: [
        { name: "CAM_GLOBAL", position: [-25, 14, 29], target: [0, 5.4, 0] },
        { name: "CAM_COURONNE", position: [-3.9, 9.35, 4.7], target: [0, 8.7, 0] },
        { name: "CAM_SIEGES", position: [-14, 7.5, 16], target: [-6.5, 4.2, 6.5] },
      ],
      lod,
    }
  },
}
