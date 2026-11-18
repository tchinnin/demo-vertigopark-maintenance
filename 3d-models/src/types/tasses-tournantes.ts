/**
 * TYP-11 « Tasses tournantes ».
 * Plateforme ronde Ø 16 m avec garde-corps ; grand plateau tournant (couronne annulaire Ø 15 m) portant
 * 3 petits plateaux, chacun avec 3 grandes tasses (profil tourné, volant central, banquette).
 * Au centre, un puits technique ouvert expose l'entraînement principal (motoréducteur vertical, pignon sur
 * couronne dentée), son frein et la couronne d'orientation ; au-dessus, une théière décorative sur trois
 * colonnes. Chaque petit plateau est entraîné par un galet à motoréducteur posé sur le grand plateau et
 * freiné par un étrier sur sa jante. La jupe du grand plateau est découpée côté caméra (galets porteurs).
 */
import * as THREE from "three"
import { box, cylBetween, cylUp, local, place, tubeThrough } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import type { MatKey } from "../core/materials.ts"
import { pieceName, r3, type ModelDefinition, type PieceSpec, type Vec3 } from "../core/model.ts"
import { gearbox, levelMatrix, motor, pillowBearing, sealRing, sensorBox, slewingRing, wheel } from "../kit/mechanical.ts"
import { operatorCabin, roundPlatform } from "../kit/site.ts"

/* ── Dimensions ─────────────────────────────────────────────────────── */

const PLAT = 0.4 // dessus de la plateforme
const DECK_B = 0.98 // dessous du grand plateau
const DECK = 1.22 // dessus du grand plateau
const R_DECK = 7.5
const R_WELL = 1.9 // bord intérieur (puits technique)
const R_PED = 1.4 // socle central fixe
const PED = 0.78 // dessus du socle
const R_SUB_C = 4.6 // rayon des centres des petits plateaux
const R_SUB = 2.5
const SUB_B = 1.57 // dessous des petits plateaux
const SUB_T = 1.75
const R_CUP_C = 1.35 // rayon des centres des tasses sur le petit plateau
const CUP_B = SUB_T + 0.16 // pied des tasses
const FRONT = 114 // direction (°) de la caméra 3/4 vue du centre (x = cos, z = sin)
const SUBS = [FRONT - 60, FRONT + 60, FRONT + 180]

const deg = (d: number) => (d * Math.PI) / 180
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
const TV = (p: THREE.Vector3) => T(p.x, p.y, p.z)
const dir = (a: number) => V(Math.cos(deg(a)), 0, Math.sin(deg(a)))
const pol = (a: number, r: number, y: number) => V(r * Math.cos(deg(a)), y, r * Math.sin(deg(a)))
const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)
const vec = (...vs: THREE.Vector3[]) => vs.reduce((a, v) => a.add(v), V(0, 0, 0))
/** Repère à niveau dont le +z local pointe vers `out` (horizontal). */
const outward = (p: THREE.Vector3, out: THREE.Vector3) => levelMatrix(p, V(out.z, 0, -out.x))

/** Disque annulaire horizontal (dessous en y0). */
function annulus(rOut: number, rIn: number, y0: number, h: number, seg = 64): THREE.BufferGeometry {
  const s = new THREE.Shape()
  s.absarc(0, 0, rOut, 0, Math.PI * 2, false)
  if (rIn > 0) {
    const hole = new THREE.Path()
    hole.absarc(0, 0, rIn, 0, Math.PI * 2, true)
    s.holes.push(hole)
  }
  return place(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: seg }).rotateX(-Math.PI / 2), T(0, y0, 0))
}

/** Moteur à axe vertical (carcasse ailetée + boîte à bornes), pied en (0, 0, 0) du repère. */
function verticalMotor(m: THREE.Matrix4, { radius = 0.24, height = 0.7 } = {}): Item[] {
  const it: Item[] = [
    { geo: place(cylUp(radius, height, 24), at(m, local(0, height / 2, 0))), mat: "PIECE_SOMBRE" },
    { geo: place(cylUp(radius * 0.7, 0.08, 20), at(m, local(0, height + 0.04, 0))), mat: "PIECE_SOMBRE" },
    { geo: place(box(radius * 0.8, radius * 0.9, radius * 0.6, 0.03), at(m, local(radius * 1.05, height * 0.6, 0))), mat: "PIECE_ACIER" },
  ]
  for (let i = 0; i < 5; i++) it.push({ geo: place(cylUp(radius * 1.08, 0.03, 24), at(m, local(0, height * (0.15 + i * 0.17), 0))), mat: "PIECE_SOMBRE" })
  return it
}

/**
 * Étrier de frein pinçant le bord d'un disque horizontal. Repère : origine sur le bord du disque, au niveau
 * de sa face inférieure ; +z local = vers l'extérieur du disque (le disque occupe z < 0).
 */
function edgeCaliper(m: THREE.Matrix4, thick: number): Item[] {
  const P = (g: THREE.BufferGeometry, x: number, y: number, z: number) => place(g, at(m, local(x, y, z)))
  return [
    { geo: P(box(0.55, 0.17, 0.5, 0.04), 0, -0.15, 0.05), mat: "PIECE_ACIER" },
    { geo: P(box(0.55, 0.17, 0.5, 0.04), 0, thick + 0.15, 0.05), mat: "PIECE_ACIER" },
    { geo: P(box(0.46, 0.035, 0.3, 0.01), 0, -0.035, -0.05), mat: "PIECE_CLAIR" },
    { geo: P(box(0.46, 0.035, 0.3, 0.01), 0, thick + 0.035, -0.05), mat: "PIECE_CLAIR" },
    { geo: P(box(0.55, thick + 0.47, 0.14, 0.03), 0, thick / 2, 0.33), mat: "PIECE_ACIER" },
    { geo: P(cylUp(0.09, 0.14, 12), 0, thick + 0.3, 0.05), mat: "PIECE_SOMBRE" },
  ]
}

/* ── Tasse ──────────────────────────────────────────────────────────── */

const CUP_PROFILE: [number, number][] = [
  [0.0, 0.0], [0.42, 0.0], [0.48, 0.06], [0.44, 0.14], [0.6, 0.2], [0.86, 0.38], [1.0, 0.62], [1.06, 0.88], [1.1, 1.02],
  [1.05, 1.06], [0.98, 0.9], [0.92, 0.62], [0.78, 0.4], [0.5, 0.27], [0.0, 0.26],
]

function cup(c: THREE.Vector3, spin: number): Item[] {
  const m = new THREE.Matrix4().makeRotationY(spin).setPosition(c)
  const P = (g: THREE.BufferGeometry, l: THREE.Matrix4) => place(g, at(m, l))
  const it: Item[] = []
  const lathe = new THREE.LatheGeometry(CUP_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 36)
  it.push({ geo: P(lathe, local()), mat: "CAISSE" })
  // liseré du bord
  it.push({ geo: P(new THREE.TorusGeometry(1.08, 0.045, 6, 48).rotateX(Math.PI / 2), local(0, 1.04, 0)), mat: "RAIL" })
  // anse
  it.push({ geo: P(new THREE.TorusGeometry(0.3, 0.075, 8, 18, Math.PI * 1.25).rotateZ(-Math.PI * 0.62), local(1.08, 0.66, 0)), mat: "CAISSE" })
  // banquette circulaire + dossier
  it.push({ geo: P(annulus(0.86, 0.5, 0, 0.32, 32), local(0, 0.27, 0)), mat: "SIEGE" })
  // volant central
  it.push({ geo: P(cylUp(0.07, 0.5, 10), local(0, 0.52, 0)), mat: "ACIER" })
  it.push({ geo: P(cylUp(0.38, 0.07, 28), local(0, 0.8, 0)), mat: "ANTHRACITE" })
  it.push({ geo: P(new THREE.TorusGeometry(0.38, 0.04, 6, 28).rotateX(Math.PI / 2), local(0, 0.8, 0)), mat: "RAIL" })
  return it
}

/* ── Théière centrale ───────────────────────────────────────────────── */

function teapot(y0: number): Item[] {
  const prof: [number, number][] = [[0, 0], [0.75, 0], [0.85, 0.08], [1.1, 0.3], [1.27, 0.62], [1.28, 0.92], [1.15, 1.22], [0.88, 1.45], [0.6, 1.52], [0, 1.52]]
  const it: Item[] = [
    { geo: place(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 40), T(0, y0, 0)), mat: "RAIL" },
    { geo: place(new THREE.SphereGeometry(0.7, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), T(0, y0 + 1.48, 0)), mat: "TOIT" },
    { geo: place(new THREE.SphereGeometry(0.16, 14, 10), T(0, y0 + 2.22, 0)), mat: "RAIL" },
    { geo: place(new THREE.TorusGeometry(0.62, 0.06, 6, 40).rotateX(Math.PI / 2), T(0, y0 + 1.5, 0)), mat: "ACIER" },
    { geo: place(new THREE.TorusGeometry(1.22, 0.06, 6, 48).rotateX(Math.PI / 2), T(0, y0 + 0.5, 0)), mat: "TOIT" },
  ]
  // bec verseur (vers −x) et anse (vers +x)
  const s = dir(200)
  const spout = [0.9, 1.35, 1.7, 1.85].map((r, i) => vec(s.clone().multiplyScalar(r), V(0, y0 + 0.5 + [0, 0.25, 0.65, 1.0][i]!, 0)))
  it.push({ geo: tubeThrough(spout, 0.14, 24, 10), mat: "RAIL" })
  const hm = new THREE.Matrix4().makeRotationY(-deg(20)).setPosition(1.2 * Math.cos(deg(20)), y0 + 0.82, 1.2 * Math.sin(deg(20)))
  it.push({ geo: place(new THREE.TorusGeometry(0.45, 0.09, 8, 20, Math.PI * 1.1).rotateZ(-Math.PI * 0.55), hm), mat: "RAIL" })
  return it
}

/* ── Définition ─────────────────────────────────────────────────────── */

export const model: ModelDefinition = {
  code: "TYP-11",
  build() {
    const structure: GroupSpec[] = []
    const pieces: PieceSpec[] = []
    const add = (famille: PieceSpec["famille"], suffix: string, libelle: string, explode: Vec3, items: Item[]) =>
      pieces.push({ name: pieceName(famille, suffix), famille, libelle, explode, items })

    /* Site */
    const site: Item[] = roundPlatform({ radius: 8, height: PLAT, fenceRadius: 9.4, openingAngle: deg(FRONT), openingWidth: 0.26 })
    const cabin = pol(FRONT + 95, 11.8, 0)
    site.push(...operatorCabin(cabin.x, cabin.z, { rotY: -deg(FRONT + 95) }))
    for (const a of [FRONT - 7.5, FRONT + 7.5]) site.push({ geo: place(cylUp(0.09, 1.3, 10), TV(pol(a, 9.4, 0.65))), mat: "ANTHRACITE" })
    structure.push({ name: "S_PLATEFORME", items: site })

    /* Grand plateau tournant */
    const deck: Item[] = [
      { geo: annulus(R_DECK, R_WELL, DECK_B, DECK - DECK_B), mat: "TOIT" },
      { geo: place(new THREE.TorusGeometry(R_DECK, 0.07, 6, 96).rotateX(Math.PI / 2), T(0, DECK, 0)), mat: "RAIL" },
      { geo: place(new THREE.TorusGeometry(R_WELL, 0.06, 6, 48).rotateX(Math.PI / 2), T(0, DECK, 0)), mat: "RAIL" },
    ]
    // jupe découpée côté caméra (θ de CylinderGeometry : x = r sin θ, z = r cos θ)
    const gap = 55
    const thetaStart = deg(90 - FRONT + gap)
    deck.push({ geo: place(new THREE.CylinderGeometry(R_DECK, R_DECK, DECK - PLAT - 0.02, 72, 1, true, thetaStart, deg(360 - 2 * gap)), T(0, (DECK + PLAT) / 2, 0)), mat: "ANTHRACITE" })
    // couronne dentée intérieure (bord du puits)
    for (let i = 0; i < 60; i++) {
      const a = i * 6
      deck.push({ geo: place(box(0.1, DECK - DECK_B, 0.12, 0), new THREE.Matrix4().makeRotationY(-deg(a)).setPosition(pol(a, R_WELL - 0.04, (DECK + DECK_B) / 2))), mat: "ACIER" })
    }
    // rails de roulement sous le plateau
    deck.push({ geo: place(new THREE.TorusGeometry(7.12, 0.05, 4, 96).rotateX(Math.PI / 2), T(0, DECK_B - 0.03, 0)), mat: "ACIER" })
    structure.push({ name: "S_PLATEAU_PRINCIPAL", items: deck })

    /* Puits central fixe, théière sur 3 colonnes */
    const centre: Item[] = [
      { geo: place(cylUp(R_PED, PED - PLAT, 40), T(0, (PED + PLAT) / 2, 0)), mat: "BETON" },
      ...[20, 140, 260].map((a) => ({ geo: place(cylUp(0.1, 2.0, 12), TV(pol(a, 1.05, PED + 1.0))), mat: "ACIER" as MatKey })),
      { geo: place(cylUp(1.15, 0.12, 36), T(0, PED + 2.0, 0)), mat: "ANTHRACITE" },
      ...teapot(PED + 2.06),
    ]
    structure.push({ name: "S_THEIERE", items: centre })

    /* Entraînement principal (dans le puits, côté caméra) */
    const aDrive = 80
    const gp = pol(aDrive, 0.82, PED)
    const gm = outward(gp, dir(aDrive))
    add("gearbox", "PRINCIPAL", "Réducteur d'entraînement principal", r3(vec(dir(aDrive + 30).multiplyScalar(1.6), V(0, 1.2, 0))), gearbox(gm, { size: 0.62 }))
    add("motor", "PRINCIPAL", "Moteur d'entraînement principal", r3(vec(dir(FRONT).multiplyScalar(1.4), V(0, 1.8, 0))), verticalMotor(T(gp.x, PED + 0.56, gp.z), { radius: 0.24, height: 0.72 }))
    const pin = pol(aDrive, R_WELL - 0.28, (DECK + DECK_B) / 2)
    const drivePinion: Item[] = [
      { geo: place(cylUp(0.2, DECK - DECK_B - 0.04, 20), TV(pin)), mat: "ACIER" },
      { geo: cylBetween(V(pin.x, PED + 0.1, pin.z), V(pin.x, DECK + 0.1, pin.z), 0.06, 10), mat: "ACIER" },
      { geo: cylBetween(vec(gp.clone(), V(0, 0.34, 0)), V(pin.x, PED + 0.34, pin.z), 0.07, 10), mat: "ACIER" },
    ]
    for (let i = 0; i < 12; i++) drivePinion.push({ geo: place(box(0.08, DECK - DECK_B - 0.04, 0.08, 0), new THREE.Matrix4().makeRotationY(deg(i * 30)).setPosition(vec(pin.clone(), dir(i * 30).multiplyScalar(0.22)))), mat: "ACIER" })
    add("seals", "PRINCIPAL", "Joints du réducteur principal", r3(vec(dir(aDrive - 40).multiplyScalar(1.4), V(0, 1.4, 0))), [
      ...sealRing(at(gm, local(0, 0.62 * 0.55, 0.62 * 0.55 + 0.06)), { radius: 0.12, tube: 0.04 }),
      ...sealRing(at(gm, local(0.12, 0.62 * 0.3, -0.62 * 0.5 - 0.04)), { radius: 0.1, tube: 0.035 }),
      { geo: place(new THREE.TorusGeometry(0.13, 0.04, 8, 20).rotateX(Math.PI / 2), T(pin.x, DECK + 0.02, pin.z)), mat: "PIECE_SOMBRE" },
    ])
    // frein principal sur le bord du puits
    const aBrake = 165
    const bp = pol(aBrake, R_WELL, DECK_B)
    add("friction_brakes", "PRINCIPAL", "Frein à friction du plateau principal", r3(vec(dir(aBrake).multiplyScalar(-0.4), V(0, 2.0, 0), dir(FRONT).multiplyScalar(0.8))), edgeCaliper(outward(bp, dir(aBrake).negate()), DECK - DECK_B))
    drivePinion.push({ geo: place(box(0.5, DECK_B - 0.24 - PED, 0.5, 0.02), TV(pol(aBrake, R_WELL - 0.05, (PED + DECK_B - 0.24) / 2))), mat: "SUPPORT" })
    structure.push({ name: "S_PIGNON_PRINCIPAL", items: drivePinion })
    add("sensors", "PRINCIPAL", "Capteur de vitesse du plateau principal", r3(vec(dir(FRONT).multiplyScalar(1.4), V(0, 1.6, 0))), [
      ...sensorBox(outward(pol(FRONT + 12, R_WELL - 0.35, DECK + 0.1), dir(FRONT + 12).negate()), { size: 0.24 }),
      { geo: place(cylUp(0.05, DECK + 0.1 - PED, 8), TV(pol(FRONT + 12, R_WELL - 0.35, (PED + DECK + 0.1) / 2 - 0.12))), mat: "PIECE_ACIER" },
    ])
    // couronne d'orientation principale, au bord du puits
    add("bearings", "COURONNE", "Couronne d'orientation du plateau principal", [0, 1.7, 0], slewingRing(T(0, DECK + 0.08, 0), { radius: R_WELL + 0.28, height: 0.2 }))
    // galets porteurs sous le plateau (visibles par la découpe de la jupe)
    const rollers: Item[] = []
    for (let i = 0; i < 16; i++) {
      const a = i * 22.5 + 11.25
      const m = outward(pol(a, 7.12, PLAT), dir(a))
      rollers.push(...wheel(at(m, local(0, DECK_B - 0.03 - 0.2 - PLAT, 0)), { radius: 0.2, width: 0.2, mat: "PIECE_CLAIR" }))
      for (const z of [-0.2, 0.2]) rollers.push(...pillowBearing(at(m, local(0, 0, z)), { h: DECK_B - 0.23 - PLAT, r: 0.08 }))
    }
    add("bearings", "GALETS", "Galets porteurs du plateau principal", r3(dir(FRONT).multiplyScalar(2.2).setY(-0.15)), rollers)

    /* Petits plateaux */
    const subSensors: Item[] = []
    const subSeals: Item[] = []
    SUBS.forEach((a, k) => {
      const n = k + 1
      const c = pol(a, R_SUB_C, 0)
      const out = dir(a)
      const t = V(-Math.sin(deg(a)), 0, Math.cos(deg(a))) // tangente (sens croissant)
      const sub: Item[] = [
        { geo: annulus(R_SUB, 0.32, SUB_B, SUB_T - SUB_B, 56), mat: "RAIL" },
        { geo: place(new THREE.TorusGeometry(R_SUB, 0.05, 6, 64).rotateX(Math.PI / 2), T(0, SUB_T, 0)), mat: "ACIER" },
        { geo: place(new THREE.TorusGeometry(R_SUB - 0.35, 0.03, 4, 56).rotateX(Math.PI / 2), T(0, SUB_T, 0)), mat: "TOIT" },
        // colonne fixe du pivot + chapeau
        { geo: place(cylUp(0.22, SUB_T + 0.5 - DECK, 16), T(0, (DECK + SUB_T + 0.5) / 2, 0)), mat: "ACIER" },
        { geo: place(new THREE.SphereGeometry(0.3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), T(0, SUB_T + 0.5, 0)), mat: "TOIT" },
      ]
      for (const it of sub) it.geo.applyMatrix4(T(c.x, 0, c.z))
      structure.push({ name: `S_PLATEAU_${n}`, items: sub })

      // tasses (montent en vue éclatée pour dégager les pivots)
      const cups: Item[] = []
      const cupPivots: Item[] = []
      for (let j = 0; j < 3; j++) {
        const cc = vec(c.clone(), dir(a + 180 + 60 + j * 120).multiplyScalar(R_CUP_C))
        cups.push(...cup(V(cc.x, CUP_B, cc.z), deg(a + 40 * j + 25 * k)))
        cupPivots.push({ geo: place(cylUp(0.36, CUP_B - SUB_T, 24), T(cc.x, (CUP_B + SUB_T) / 2, cc.z)), mat: "PIECE_CLAIR" })
        cupPivots.push({ geo: place(new THREE.TorusGeometry(0.4, 0.035, 6, 24).rotateX(Math.PI / 2), T(cc.x, SUB_T + 0.03, cc.z)), mat: "PIECE_ACIER" })
      }
      structure.push({ name: `S_TASSES_P${n}`, items: cups, extras: { explode: [0, 2.2, 0] } })
      add("bearings", `TASSES_P${n}`, `Roulements de pivot des tasses – plateau ${n}`, r3(vec(out.clone().multiplyScalar(1.6), V(0, 0.9, 0))), cupPivots)
      add("bearings", `PLATEAU_P${n}`, `Couronne de pivot – plateau ${n}`, [0, 3.4, 0], slewingRing(T(c.x, SUB_T + 0.05, c.z), { radius: 0.42, height: 0.14 }))

      // entraînement par galet (côté +t)
      const dp = vec(c.clone(), t.clone().multiplyScalar(R_SUB), V(0, DECK, 0))
      const dm = outward(dp, t)
      const drv: Item[] = [
        { geo: place(cylUp(0.3, 0.17, 24), at(dm, local(0, (SUB_B + SUB_T) / 2 - DECK, 0.3))), mat: "ANTHRACITE" },
        { geo: place(cylUp(0.05, SUB_B - DECK, 8), at(dm, local(0, (SUB_B - DECK) / 2, 0.3))), mat: "ACIER" },
        { geo: place(box(0.7, 0.05, 1.45, 0.02), at(dm, local(0, 0.025, 0.75))), mat: "ANTHRACITE" },
      ]
      structure.push({ name: `S_ENTRAINEMENT_P${n}`, items: drv })
      add("gearbox", `PLATEAU_P${n}`, `Réducteur du plateau ${n}`, r3(vec(t.clone().multiplyScalar(0.9), out.clone().multiplyScalar(0.6), V(0, 1.3, 0))), gearbox(at(dm, local(0, 0.05, 0.32)), { size: 0.4 }))
      add("motor", `PLATEAU_P${n}`, `Moteur du plateau ${n}`, r3(vec(t.clone().multiplyScalar(1.6), out.clone().multiplyScalar(0.8), V(0, 0.6, 0))), motor(at(dm, local(0, 0.05, 0.86)), { radius: 0.2, length: 0.55 }))
      subSeals.push(...sealRing(at(dm, local(0, 0.05 + 0.4 * 0.55, 0.32 + 0.4 * 0.55 + 0.05)), { radius: 0.09, tube: 0.03 }))
      subSensors.push(...sensorBox(at(dm, local(0.5, 0.2, 0.15)), { size: 0.2 }))

      // frein à friction sur la jante (côté −t)
      const bpp = vec(c.clone(), t.clone().multiplyScalar(-R_SUB), V(0, SUB_B, 0))
      const bm = outward(bpp, t.clone().negate())
      add("friction_brakes", `PLATEAU_P${n}`, `Frein à friction du plateau ${n}`, r3(vec(t.clone().multiplyScalar(-1.5), out.clone().multiplyScalar(0.5), V(0, 0.9, 0))), edgeCaliper(bm, SUB_T - SUB_B))
      structure.push({ name: `S_FREIN_P${n}`, items: [{ geo: place(box(0.5, SUB_B - 0.15 - 0.08 - DECK, 0.5, 0.02), at(bm, local(0, -(SUB_B - DECK) / 2 - 0.115, 0.05))), mat: "SUPPORT" }] })
    })
    add("sensors", "PLATEAUX", "Capteurs de vitesse des plateaux", [0, 1.4, 0], subSensors)
    add("seals", "PLATEAUX", "Joints des réducteurs de plateaux", [0, 1.6, 0], subSeals)

    // contact de sécurité du portillon d'accès
    const gate = pol(FRONT + 7.5, 9.4, 0)
    add("sensors", "PORTILLON", "Contact de sécurité du portillon", r3(vec(dir(FRONT).multiplyScalar(1.2), V(0, 1.2, 0))), [
      ...sensorBox(T(gate.x, 1.0, gate.z).multiply(new THREE.Matrix4().makeRotationY(-deg(FRONT))), { size: 0.22 }),
    ])

    /* LOD */
    const lod: Item[] = [
      { geo: place(new THREE.CylinderGeometry(8, 8.2, PLAT, 24), T(0, PLAT / 2, 0)), mat: "BETON" },
      { geo: place(new THREE.CylinderGeometry(R_DECK, R_DECK, DECK - PLAT, 24), T(0, (DECK + PLAT) / 2, 0)), mat: "TOIT" },
      { geo: place(new THREE.SphereGeometry(1.3, 10, 6), T(0, PED + 2.8, 0)), mat: "RAIL" },
    ]
    for (const a of SUBS) {
      const c = pol(a, R_SUB_C, 0)
      lod.push({ geo: place(new THREE.CylinderGeometry(R_SUB, R_SUB, SUB_T - SUB_B, 16), T(c.x, (SUB_B + SUB_T) / 2, c.z)), mat: "RAIL" })
      for (let j = 0; j < 3; j++) {
        const cc = vec(c.clone(), dir(a + 240 + j * 120).multiplyScalar(R_CUP_C))
        lod.push({ geo: place(new THREE.CylinderGeometry(1.05, 0.5, 1.05, 10), T(cc.x, CUP_B + 0.52, cc.z)), mat: "CAISSE" })
      }
    }

    const cam = (a: number, r: number, y: number): Vec3 => r3(pol(a, r, y))
    return {
      structure,
      pieces,
      cameras: [
        { name: "CAM_GLOBAL", position: cam(FRONT - 6, 21, 10.5), target: [0, 1.5, 0] },
        { name: "CAM_TASSES", position: cam(FRONT - 40, 13, 6.5), target: r3(pol(FRONT - 60, R_SUB_C, 1.9)) },
        { name: "CAM_MECANISME", position: cam(FRONT + 8, 7.6, 4.0), target: [0, 1.0, 0] },
      ],
      lod,
    }
  },
}

