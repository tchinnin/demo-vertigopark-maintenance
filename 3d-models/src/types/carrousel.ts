/**
 * TYP-06 « Carrousel ».
 * Manège classique Ø 14 m : socle bas à marches, plancher tournant, colonne centrale, chapiteau conique
 * polygonal à lambrequin festonné. 14 balanciers (sweeps) portent chacun deux vilebrequins (manivelles) d'où
 * pendent les barres des chevaux (2 couronnes, hauteurs variées) ; 2 chariots fixes sur la couronne extérieure.
 * Entraînement (motoréducteurs, couronne dentée, frein à disque, pivot) au pied de la colonne, sur l'îlot central.
 */
import * as THREE from "three"
import { box, cylBetween, cylUp, local, place } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import { pieceName, r3, type ModelDefinition, type PieceSpec, type Vec3 } from "../core/model.ts"
import { frictionBrake, gearbox, motor, pillowBearing, sensorBox } from "../kit/mechanical.ts"
import { roundPlatform } from "../kit/site.ts"

const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)
const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Côté accès / caméra : direction (−x, +z). */
const FRONT = (3 * Math.PI) / 4
const BASE_H = 0.45
const DECK_Y = 0.6
const DECK_R = 7.2
const ISLAND_R = 2.3
const COL_R = 0.5
/** Sous-face des balanciers, axe des vilebrequins, plafond du chapiteau. */
const SWEEP_Y = 5.15
const CRANK_Y = 4.82
const CEIL_Y = 5.5
const ROOF_R = 7.75
const SWEEPS = 14
const RINGS = [3.9, 5.75]
const THROW = 0.26
/** Positions de la couronne extérieure occupées par les chariots (pas de manivelle). */
const CHARIOTS = [1, 8]
const SECTORS = 7
/** Levée du chapiteau (et des vilebrequins) en vue éclatée. */
const ROOF_UP = 2.6

const radial = (a: number, k: number, dy = 0): Vec3 => r3(V(Math.cos(a) * k, dy, Math.sin(a) * k))
/** Repère à l'angle a et au rayon r : +x radial, +y haut, +z tangent (sens de rotation). */
const polar = (r: number, y: number, a: number) => new THREE.Matrix4().makeRotationY(-a).setPosition(r * Math.cos(a), y, r * Math.sin(a))
/** Repère « cheval » : +x tangent (avant), +y haut, +z vers l'extérieur. */
const tangentFrame = (p: THREE.Vector3, a: number) => {
  const t = V(-Math.sin(a), 0, Math.cos(a))
  const u = V(0, 1, 0)
  return new THREE.Matrix4().makeBasis(t, u, new THREE.Vector3().crossVectors(t, u)).setPosition(p)
}
const sweepAngle = (i: number) => FRONT + (i + 0.5) * ((Math.PI * 2) / SWEEPS)

/* ── Chevaux et chariots ─────────────────────────────────────────────── */

const HORSE_PTS: [number, number][] = [
  [-0.5, 0.08], [-0.2, 0.12], [0.25, 0.14], [0.45, 0.3], [0.6, 0.58], [0.68, 0.74], [0.7, 0.84], [0.76, 0.74], [0.88, 0.66], [1.06, 0.42],
  [1.08, 0.33], [0.96, 0.3], [0.82, 0.42], [0.72, 0.38], [0.6, 0.12], [0.58, -0.12], [0.7, -0.2], [0.82, -0.36], [0.72, -0.5], [0.66, -0.47],
  [0.74, -0.36], [0.62, -0.26], [0.5, -0.3], [0.48, -0.66], [0.4, -0.66], [0.4, -0.28], [-0.25, -0.26], [-0.3, -0.62], [-0.38, -0.64],
  [-0.42, -0.36], [-0.55, -0.42], [-0.82, -0.5], [-0.86, -0.42], [-0.6, -0.24], [-0.62, -0.06], [-0.82, -0.22], [-0.9, -0.18], [-0.68, 0.06],
]
let horseGeo: THREE.BufferGeometry | null = null
function horseSilhouette(): THREE.BufferGeometry {
  if (!horseGeo) {
    const s = new THREE.Shape(HORSE_PTS.map(([x, y]) => new THREE.Vector2(x, y)))
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 1 })
    g.translate(-0.05, 0, -0.1)
    g.scale(1.15, 1.15, 1)
    horseGeo = g
  }
  return horseGeo
}

function horse(p: THREE.Vector3, a: number, light: boolean): Item[] {
  const m = tangentFrame(p, a)
  const P = (g: THREE.BufferGeometry, l: THREE.Matrix4) => place(g, at(m, l))
  return [
    { geo: P(horseSilhouette(), new THREE.Matrix4()), mat: light ? "BETON" : "CAISSE" },
    { geo: P(box(0.42, 0.07, 0.36, 0.03), local(0.02, 0.15)), mat: "SIEGE" },
    { geo: P(box(0.06, 0.12, 0.2, 0.02), local(0.22, 0.2)), mat: "SIEGE" },
    { geo: P(box(0.04, 0.2, 0.36, 0.01), local(0.0, 0.0)), mat: light ? "CAISSE" : "ANTHRACITE" },
  ]
}

function chariot(a: number, r: number): Item[] {
  const m = tangentFrame(V(r * Math.cos(a), DECK_Y, r * Math.sin(a)), a)
  const P = (g: THREE.BufferGeometry, l: THREE.Matrix4) => place(g, at(m, l))
  const s = new THREE.Shape()
  s.moveTo(-0.8, 0)
  s.lineTo(0.7, 0)
  s.quadraticCurveTo(1.0, 0.1, 0.95, 0.45)
  s.quadraticCurveTo(0.9, 0.8, 1.05, 0.95)
  s.quadraticCurveTo(0.8, 1.0, 0.7, 0.6)
  s.lineTo(-0.45, 0.62)
  s.quadraticCurveTo(-0.6, 1.25, -0.9, 1.3)
  s.quadraticCurveTo(-0.95, 0.6, -0.8, 0)
  const side = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1, curveSegments: 8 })
  const it: Item[] = []
  for (const z of [-0.5, 0.42]) it.push({ geo: P(side, local(0, 0.02, z)), mat: "CAISSE" })
  it.push({ geo: P(box(1.65, 0.3, 0.9, 0.05), local(-0.05, 0.17)), mat: "CAISSE" })
  it.push({ geo: P(box(0.55, 0.1, 0.84, 0.04), local(-0.45, 0.5)), mat: "SIEGE" })
  it.push({ geo: P(box(0.1, 0.6, 0.84, 0.04), local(-0.75, 0.82, 0, 0, 0, 0.12)), mat: "SIEGE" })
  it.push({ geo: P(box(0.06, 0.08, 0.92, 0.02), local(0.62, 0.62)), mat: "ANTHRACITE" })
  return it
}

/* ── Définition ─────────────────────────────────────────────────────── */

export const model: ModelDefinition = {
  code: "TYP-06",
  build() {
    const pieces: PieceSpec[] = []
    const structure: GroupSpec[] = []

    // Socle + garde-corps (kit), plancher tournant, îlot central fixe
    const base: Item[] = roundPlatform({ radius: 7.6, height: BASE_H, fenceRadius: 9.6, openingAngle: FRONT, openingWidth: 0.26 })
    const deckRing = new THREE.LatheGeometry([new THREE.Vector2(ISLAND_R + 0.08, BASE_H), new THREE.Vector2(DECK_R, BASE_H), new THREE.Vector2(DECK_R, DECK_Y), new THREE.Vector2(ISLAND_R + 0.08, DECK_Y), new THREE.Vector2(ISLAND_R + 0.08, BASE_H)], 64)
    base.push({ geo: place(deckRing, new THREE.Matrix4()), mat: "ANTHRACITE" })
    base.push({ geo: place(new THREE.TorusGeometry(DECK_R, 0.06, 6, 64).rotateX(Math.PI / 2), T(0, DECK_Y - 0.02, 0)), mat: "CAISSE" })
    base.push({ geo: place(new THREE.CylinderGeometry(ISLAND_R, ISLAND_R, DECK_Y + 0.02 - BASE_H, 40), T(0, (DECK_Y + 0.02 + BASE_H) / 2, 0)), mat: "BETON" })
    // Marches d'accès supplémentaires
    for (let i = 0; i < 2; i++) {
      const r = 8.45 + i * 0.4
      base.push({ geo: place(box(0.4, 0.2 - i * 0.1, 2.6, 0.02), at(polar(r, (0.2 - i * 0.1) / 2, FRONT), new THREE.Matrix4())), mat: "BETON" })
    }
    structure.push({ name: "S_SOCLE", items: base })

    // Colonne centrale (tournante) : fût, habillage décoré, couronne dentée, disque de frein
    const col: Item[] = [
      { geo: place(cylUp(COL_R, CEIL_Y - DECK_Y, 20), T(0, (CEIL_Y + DECK_Y) / 2, 0)), mat: "ACIER" },
      { geo: place(new THREE.CylinderGeometry(0.95, 0.95, 0.12, 24), T(0, 0.92, 0)), mat: "ACIER" },
      { geo: place(new THREE.CylinderGeometry(0.98, 0.98, 2.3, 12), T(0, 3.4, 0)), mat: "CAISSE" },
      { geo: place(new THREE.CylinderGeometry(1.06, 1.06, 0.14, 12), T(0, 2.25, 0)), mat: "ANTHRACITE" },
      { geo: place(new THREE.CylinderGeometry(1.06, 1.06, 0.14, 12), T(0, 4.55, 0)), mat: "ANTHRACITE" },
      // couronne dentée
      { geo: place(new THREE.CylinderGeometry(1.02, 1.02, 0.16, 40), T(0, 1.95, 0)), mat: "ACIER" },
      // disque de frein
      { geo: place(new THREE.CylinderGeometry(0.98, 0.98, 0.05, 48), T(0, 1.5, 0)), mat: "RAIL" },
      { geo: place(new THREE.CylinderGeometry(0.6, 0.72, 0.25, 20), T(0, 1.36, 0)), mat: "ACIER" },
    ]
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2
      col.push({ geo: place(box(0.08, 0.16, 0.06, 0), at(polar(1.06, 1.95, a), new THREE.Matrix4())), mat: "ACIER" })
    }
    // médaillons décoratifs sur l'habillage
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * Math.PI * 2
      col.push({ geo: place(box(0.06, 1.5, 0.32, 0.03), at(polar(0.95, 3.4, a), new THREE.Matrix4())), mat: i % 2 ? "ANTHRACITE" : "TOIT" })
    }
    structure.push({ name: "S_COLONNE", items: col })

    // Chapiteau : balanciers, plafond, cône polygonal, bandeau + lambrequin festonné, épi
    const roof: Item[] = []
    roof.push({ geo: place(new THREE.CylinderGeometry(0.35, ROOF_R, 2.1, 16, 1), T(0, CEIL_Y + 1.05, 0)), mat: "TOIT" })
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      roof.push({ geo: cylBetween(V(0.35 * Math.cos(a), CEIL_Y + 2.12, 0.35 * Math.sin(a)), V(ROOF_R * 1.002 * Math.cos(a), CEIL_Y + 0.02, ROOF_R * 1.002 * Math.sin(a)), 0.05, 5), mat: "CAISSE" })
    }
    const band = new THREE.LatheGeometry([new THREE.Vector2(ROOF_R - 0.12, 4.82), new THREE.Vector2(ROOF_R + 0.06, 4.82), new THREE.Vector2(ROOF_R + 0.06, CEIL_Y + 0.1), new THREE.Vector2(ROOF_R - 0.12, CEIL_Y + 0.1), new THREE.Vector2(ROOF_R - 0.12, 4.82)], 64)
    roof.push({ geo: place(band, new THREE.Matrix4()), mat: "CAISSE" })
    roof.push({ geo: place(new THREE.TorusGeometry(ROOF_R + 0.06, 0.05, 6, 64).rotateX(Math.PI / 2), T(0, CEIL_Y + 0.1, 0)), mat: "ANTHRACITE" })
    roof.push({ geo: place(new THREE.TorusGeometry(ROOF_R + 0.06, 0.05, 6, 64).rotateX(Math.PI / 2), T(0, 4.84, 0)), mat: "ANTHRACITE" })
    const SCALLOPS = 40
    for (let i = 0; i < SCALLOPS; i++) {
      const a = (i / SCALLOPS) * Math.PI * 2
      const w = (Math.PI * 2 * (ROOF_R + 0.06)) / SCALLOPS / 2
      const s = new THREE.Shape()
      s.moveTo(-w, 0)
      s.absarc(0, 0, w, Math.PI, 2 * Math.PI, false)
      s.lineTo(-w, 0)
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 6 })
      g.scale(1, 0.75, 1)
      roof.push({ geo: place(g, new THREE.Matrix4().makeRotationY(Math.PI / 2 - a).setPosition((ROOF_R + 0.02) * Math.cos(a), 4.84, (ROOF_R + 0.02) * Math.sin(a))), mat: i % 2 ? "TOIT" : "ANTHRACITE" })
      // perles du bandeau
      roof.push({ geo: place(new THREE.SphereGeometry(0.07, 8, 6), T((ROOF_R + 0.08) * Math.cos(a + Math.PI / SCALLOPS), 5.17, (ROOF_R + 0.08) * Math.sin(a + Math.PI / SCALLOPS))), mat: "BETON" })
    }
    roof.push({ geo: place(cylUp(0.1, 0.9, 10), T(0, CEIL_Y + 2.45, 0)), mat: "ACIER" })
    roof.push({ geo: place(new THREE.SphereGeometry(0.25, 14, 10), T(0, CEIL_Y + 2.95, 0)), mat: "CAISSE" })
    // Balanciers + anneau extérieur
    for (let i = 0; i < SWEEPS; i++) {
      const a = sweepAngle(i)
      const L = ROOF_R - 0.3 - COL_R
      roof.push({ geo: place(box(L, 0.28, 0.16, 0.03), at(polar(COL_R + L / 2, SWEEP_Y + 0.14, a), new THREE.Matrix4())), mat: "ANTHRACITE" })
      roof.push({ geo: cylBetween(V(0.6 * Math.cos(a), CEIL_Y - 0.05, 0.6 * Math.sin(a)), V(2.6 * Math.cos(a), SWEEP_Y, 2.6 * Math.sin(a)), 0.04, 6), mat: "ACIER" })
    }
    roof.push({ geo: place(new THREE.TorusGeometry(ROOF_R - 0.35, 0.07, 6, 64).rotateX(Math.PI / 2), T(0, SWEEP_Y + 0.12, 0)), mat: "ANTHRACITE" })
    roof.push({ geo: place(new THREE.TorusGeometry(RINGS[0]! + 0.55, 0.05, 6, 48).rotateX(Math.PI / 2), T(0, SWEEP_Y + 0.12, 0)), mat: "ACIER" })

    // Vilebrequins, barres, chevaux, chariots
    const cranks: Item[] = []
    const rides: Item[] = []
    const bearingsBy: Item[][] = Array.from({ length: SECTORS }, () => [])
    let n = 0
    for (let i = 0; i < SWEEPS; i++) {
      const a = sweepAngle(i)
      RINGS.forEach((r, k) => {
        if (k === 1 && CHARIOTS.includes(i)) {
          rides.push(...chariot(a, r))
          return
        }
        const phase = (i * 1.7 + k * 2.3) % (Math.PI * 2)
        const t = V(-Math.sin(a), 0, Math.cos(a))
        const rho = V(Math.cos(a), 0, Math.sin(a))
        const c = rho.clone().multiplyScalar(r).setY(CRANK_Y)
        const pin = c.clone().addScaledVector(t, THROW * Math.sin(phase)).add(V(0, THROW * Math.cos(phase), 0))
        // vilebrequin : arbre, deux flasques, maneton
        cranks.push({ geo: cylBetween(c.clone().addScaledVector(rho, -0.45), c.clone().addScaledVector(rho, 0.45), 0.045, 8), mat: "ACIER" })
        for (const d of [-0.11, 0.11]) cranks.push({ geo: cylBetween(c.clone().addScaledVector(rho, d), pin.clone().addScaledVector(rho, d), 0.04, 6), mat: "ACIER" })
        cranks.push({ geo: cylBetween(pin.clone().addScaledVector(rho, -0.13), pin.clone().addScaledVector(rho, 0.13), 0.04, 8), mat: "ACIER" })
        // paliers suspendus sous le balancier (axe radial)
        const tm = new THREE.Matrix4().makeBasis(t, V(0, -1, 0), rho)
        for (const d of [-0.34, 0.34]) {
          const o = c.clone().addScaledVector(rho, d).setY(SWEEP_Y)
          bearingsBy[Math.floor(i / (SWEEPS / SECTORS))]!.push(...pillowBearing(tm.clone().setPosition(o), { h: SWEEP_Y - CRANK_Y, r: 0.1 }))
        }
        // barre (laiton) + cheval
        const hy = 1.85 + (k === 0 ? 0.25 : 0) + THROW * Math.cos(phase)
        const foot = V(pin.x, DECK_Y, pin.z)
        rides.push({ geo: cylBetween(foot, pin, 0.045, 8), mat: "ACIER" })
        rides.push({ geo: place(cylUp(0.08, 0.06, 10), T(pin.x, hy + 0.35, pin.z)), mat: "ACIER" })
        rides.push(...horse(V(pin.x, hy, pin.z), a, n++ % 3 === 1))
      })
    }
    roof.push(...cranks)
    structure.push({ name: "S_CHAPITEAU", items: roof, extras: { explode: [0, ROOF_UP, 0] } }, { name: "S_CHEVAUX", items: rides })

    for (let k = 0; k < SECTORS; k++) {
      const a = sweepAngle(k * 2 + 0.5)
      pieces.push({ name: pieceName("bearings", `MANIV_S${k + 1}`), famille: "bearings", libelle: `Paliers des vilebrequins – secteur ${k + 1}`, explode: radial(a, 1.2, ROOF_UP - 1.2), items: bearingsBy[k]! })
    }

    // Tête de colonne : roulement supérieur, joint, renvoi d'angle, capteur de position
    const headRing: Item[] = [{ geo: place(new THREE.TorusGeometry(0.7, 0.11, 10, 36).rotateX(Math.PI / 2), T(0, 4.85, 0)), mat: "PIECE_CLAIR" }]
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      headRing.push({ geo: place(cylUp(0.035, 0.3, 6), T(0.7 * Math.cos(a), 4.85, 0.7 * Math.sin(a))), mat: "PIECE_ACIER" })
    }
    pieces.push({ name: pieceName("bearings", "TETE"), famille: "bearings", libelle: "Roulement supérieur de la colonne", explode: [0, 1.2, 0], focus: [0, 4.85, 0], items: headRing })
    pieces.push({ name: pieceName("seals", "TETE"), famille: "seals", libelle: "Joint du roulement supérieur", explode: radial(FRONT, 0.4, 0.5), items: [{ geo: place(new THREE.TorusGeometry(0.86, 0.04, 8, 36).rotateX(Math.PI / 2), T(0, 4.72, 0)), mat: "PIECE_SOMBRE" }] })
    const hg = polar(1.12, 4.62 - 0.55 * 0.9, FRONT)
    pieces.push({
      name: pieceName("gearbox", "MANIVELLES"),
      famille: "gearbox",
      libelle: "Renvoi d'angle des vilebrequins",
      explode: radial(FRONT, 1.6, 0.4),
      items: [...gearbox(at(hg, T(0, 0, 0)), { size: 0.55 }), { geo: cylBetween(V(1.12 * Math.cos(FRONT), 4.62, 1.12 * Math.sin(FRONT)), V(1.12 * Math.cos(FRONT), SWEEP_Y, 1.12 * Math.sin(FRONT)), 0.08, 10), mat: "PIECE_SOMBRE" }],
    })
    structure[1]!.items.push({ geo: place(box(0.7, 0.08, 0.7, 0.02), at(hg, T(0, -0.04, 0))), mat: "ACIER" }, { geo: cylBetween(V(0.5 * Math.cos(FRONT), 4.2, 0.5 * Math.sin(FRONT)), V(1.0 * Math.cos(FRONT), hg.elements[13]! - 0.05, 1.0 * Math.sin(FRONT)), 0.05, 6), mat: "ACIER" })
    pieces.push({ name: pieceName("sensors", "MANIVELLES"), famille: "sensors", libelle: "Capteur de position des vilebrequins", explode: radial(FRONT + 0.6, 1.5, 0.6), items: sensorBox(polar(1.1, 4.62, FRONT + 0.6), { size: 0.24 }) })
    structure[1]!.items.push({ geo: cylBetween(V(0.9 * Math.cos(FRONT + 0.6), 4.62, 0.9 * Math.sin(FRONT + 0.6)), V(0.98 * Math.cos(FRONT + 0.6), 4.62, 0.98 * Math.sin(FRONT + 0.6)), 0.04, 6), mat: "ACIER" })

    // Pied de colonne : pivot, joints, motoréducteurs, freins, capteur de vitesse
    const pivot: Item[] = [{ geo: place(new THREE.TorusGeometry(1.1, 0.14, 10, 44).rotateX(Math.PI / 2), T(0, DECK_Y + 0.2, 0)), mat: "PIECE_CLAIR" }]
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      pivot.push({ geo: place(cylUp(0.04, 0.34, 6), T(1.1 * Math.cos(a), DECK_Y + 0.2, 1.1 * Math.sin(a))), mat: "PIECE_ACIER" })
    }
    pieces.push({ name: pieceName("bearings", "PIVOT"), famille: "bearings", libelle: "Pivot central (roulement de base)", explode: radial(FRONT + 0.3, 2.6, 0.2), focus: [0, DECK_Y + 0.2, 0], items: pivot })
    pieces.push({ name: pieceName("seals", "PIVOT"), famille: "seals", libelle: "Joint du pivot central", explode: radial(FRONT - 0.3, 2.2, 0.6), items: [{ geo: place(new THREE.TorusGeometry(1.1, 0.05, 8, 44).rotateX(Math.PI / 2), T(0, DECK_Y + 0.38, 0)), mat: "PIECE_SOMBRE" }] })

    const island: Item[] = []
    const gearSeals: Item[] = []
    ;[-0.5, 0.5].forEach((da, k) => {
      const a = FRONT + da
      const g = polar(1.52, DECK_Y + 0.02, a)
      const tang = k === 0 ? -1 : 1
      const nn = k + 1
      const shaftTop = V(1.3 * Math.cos(a), 1.95, 1.3 * Math.sin(a))
      pieces.push({
        name: pieceName("gearbox", `ENTR${nn}`),
        famille: "gearbox",
        libelle: `Réducteur d'entraînement ${nn}`,
        explode: radial(a, 2.0, 0.4),
        items: [...gearbox(g, { size: 0.42 }), { geo: place(cylUp(0.2, 0.16, 16), T(shaftTop.x, 1.95, shaftTop.z)), mat: "PIECE_SOMBRE" }, { geo: cylBetween(V(1.3 * Math.cos(a), 0.95, 1.3 * Math.sin(a)), shaftTop, 0.05, 8), mat: "PIECE_ACIER" }],
      })
      gearSeals.push({ geo: place(new THREE.TorusGeometry(0.07, 0.025, 6, 16).rotateX(Math.PI / 2), T(1.3 * Math.cos(a), 1.06, 1.3 * Math.sin(a))), mat: "PIECE_SOMBRE" })
      pieces.push({ name: pieceName("motor", `ENTR${nn}`), famille: "motor", libelle: `Moteur d'entraînement ${nn}`, explode: r3(V(Math.cos(a) * 2.2 - Math.sin(a) * tang * 1.4, 0.6, Math.sin(a) * 2.2 + Math.cos(a) * tang * 1.4)), items: motor(at(g, local(0.05, 0, tang * 0.58)), { radius: 0.2, length: 0.55 }) })
      island.push({ geo: place(box(0.55, 0.06, 1.3, 0.02), at(g, local(0, 0.01, tang * 0.3))), mat: "ACIER" })
    })
    pieces.push({ name: pieceName("seals", "REDUCTEURS"), famille: "seals", libelle: "Joints des arbres de sortie des réducteurs", explode: radial(FRONT, 2.0, 1.4), items: gearSeals })

    ;[-1.25, 1.25].forEach((da, k) => {
      const a = FRONT + da
      const t = V(-Math.sin(a), 0, Math.cos(a))
      const u = V(-Math.cos(a), 0, -Math.sin(a)) // vers l'axe
      const side = new THREE.Vector3().crossVectors(t, u)
      const p = V(0.9 * Math.cos(a), 1.5, 0.9 * Math.sin(a))
      const m = new THREE.Matrix4().makeBasis(t, u, side).setPosition(p)
      pieces.push({ name: pieceName("friction_brakes", `E${k + 1}`), famille: "friction_brakes", libelle: `Étrier de frein de rotation ${k + 1}`, explode: radial(a, 2.0, 0.5), items: frictionBrake(m, { length: 0.6, y: 0.05, gap: 0.07, calipers: 1 }) })
      island.push({ geo: cylBetween(V(1.25 * Math.cos(a), DECK_Y, 1.25 * Math.sin(a)), V(1.25 * Math.cos(a), 1.4, 1.25 * Math.sin(a)), 0.07, 8), mat: "ACIER" })
    })
    const sp = polar(1.3, 1.95, FRONT)
    pieces.push({ name: pieceName("sensors", "VITESSE"), famille: "sensors", libelle: "Capteur de vitesse de rotation", explode: radial(FRONT, 2.4, 0.9), items: sensorBox(sp, { size: 0.2 }) })
    island.push({ geo: cylBetween(V(1.3 * Math.cos(FRONT), DECK_Y, 1.3 * Math.sin(FRONT)), V(1.3 * Math.cos(FRONT), 1.84, 1.3 * Math.sin(FRONT)), 0.04, 6), mat: "ACIER" })
    structure.push({ name: "S_MACHINERIE", items: island })

    // Cellules d'accès (portillon)
    const gate: Item[] = []
    const sens: Item[] = []
    for (const s of [-1, 1]) {
      const a = FRONT + s * 0.15
      const p = V(9.6 * Math.cos(a), 0, 9.6 * Math.sin(a))
      gate.push({ geo: place(box(0.18, 1.3, 0.18, 0.03), T(p.x, 0.65, p.z)), mat: "SUPPORT" })
      sens.push(...sensorBox(T(p.x, 1.45, p.z), { size: 0.26 }))
    }
    structure.push({ name: "S_ACCES", items: gate })
    pieces.push({ name: pieceName("sensors", "ACCES"), famille: "sensors", libelle: "Cellules de contrôle d'accès", explode: radial(FRONT, 2, 1.2), items: sens })

    // LOD
    const lod: Item[] = [
      { geo: place(new THREE.CylinderGeometry(7.6, 7.6, BASE_H, 20), T(0, BASE_H / 2, 0)), mat: "BETON" },
      { geo: place(new THREE.CylinderGeometry(0.98, 0.98, CEIL_Y - DECK_Y, 10), T(0, (CEIL_Y + DECK_Y) / 2, 0)), mat: "CAISSE" },
      { geo: place(new THREE.CylinderGeometry(0.35, ROOF_R, 2.1, 16), T(0, CEIL_Y + 1.05, 0)), mat: "TOIT" },
      { geo: place(new THREE.CylinderGeometry(ROOF_R, ROOF_R, 0.7, 16, 1, true), T(0, 5.15, 0)), mat: "CAISSE" },
    ]
    for (let i = 0; i < SWEEPS; i++)
      for (const r of RINGS) {
        const a = sweepAngle(i)
        lod.push({ geo: place(box(0.3, 1.0, 0.3, 0), T(r * Math.cos(a), 1.9, r * Math.sin(a))), mat: "CAISSE" })
      }

    return {
      structure,
      pieces,
      cameras: [
        { name: "CAM_GLOBAL", position: [-17, 8.6, 20.5], target: [0, 2.7, 0] },
        { name: "CAM_MECANISME", position: [-2.4, 3.4, 2.4], target: [0, 1.3, 0] },
        { name: "CAM_MANIVELLES", position: [-2.6, 4.75, 2.8], target: [3.0, 4.35, -3.2] },
        { name: "CAM_CHEVAUX", position: [-9.5, 4.2, 12], target: [-4.2, 1.9, 4.6] },
      ],
      lod,
    }
  },
}
