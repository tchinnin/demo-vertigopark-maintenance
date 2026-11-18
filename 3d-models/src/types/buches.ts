/**
 * TYP-08 « Bûches » (log flume).
 * Emprise ≈ 50 × 30 m. Canal en U balayé le long d'un circuit fermé : gare à convoyeur à pneus (avant gauche),
 * méandre au sol, lift à chaîne ≈ 12 m (fond), canal haut sur palées, grande chute (droite, vers l'avant)
 * dans un bassin de réception, retour au sol le long de l'avant. Station de pompage (2 pompes) qui
 * remonte l'eau au canal haut. Bûches : coques évidées extrudées, bancs.
 */
import * as THREE from "three"
import { buildTrack, cp, type ControlPoint, type Track } from "../core/track.ts"
import { box, cylBetween, cylSide, cylUp, frameMatrix, local, place, sweep } from "../core/geom.ts"
import type { GroupSpec, Item } from "../core/gltf.ts"
import { pieceName, r3, type ModelDefinition, type PieceSpec } from "../core/model.ts"
import { lodTrack } from "../kit/track.ts"
import { cable, gearbox, levelMatrix, motor, pillowBearing, sealRing, sensorBox, sprocket } from "../kit/mechanical.ts"
import { stationPlatform } from "../kit/site.ts"

/** Niveau d'eau (ligne médiane du canal) au sol. */
const WY = 0.9
const STATION_Z = 10
const STATION_X0 = -19.5
const STATION_X1 = -6.5
/** Bassin de réception (rectangle x, z). */
const POOL = { x0: 16.6, x1: 24, z0: 7.2, z1: 13.2, y: 0.85 }
const TOP = 13

const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
const at = (m: THREE.Matrix4, l: THREE.Matrix4) => m.clone().multiply(l)
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

function controlPoints(): ControlPoint[] {
  const P: [number, number, number][] = [
    // Gare (sens +x)
    [-21.5, WY, 10.2], [-17, WY, STATION_Z], [-12, WY, STATION_Z], [-7, WY, STATION_Z],
    // Méandre au sol
    [-3.2, WY, 10.2], [0.4, WY, 8.4], [1.6, WY, 4.4], [-0.6, WY, 0.8], [-6, WY, -1.4], [-12, WY, -2.4], [-17.5, WY, -3.6], [-20.6, WY, -6.6],
    [-19.4, WY, -10.2], [-16, WY, -11],
    // Lift (≈ 34°)
    [-12.5, WY + 0.15, -11], [-10, 1.9, -11], [-6, 4.6, -11], [-1, 8, -11], [3, 10.7, -11], [5.8, 12.3, -11], [8.4, TOP, -11],
    // Canal haut, virage à droite vers l'avant
    [12, TOP, -11.3], [16, TOP, -10.6], [19.2, TOP, -8.2], [20.4, TOP, -5], [20.4, TOP - 0.05, -2.8],
    // Grande chute (vers +z)
    [20.4, TOP - 0.45, -0.6], [20.4, 10.6, 1.6], [20.4, 6.6, 4.8], [20.4, 3.1, 7.4], [20.4, 1.3, 9.2], [20.4, WY - 0.1, 10.8], [20.4, WY - 0.1, 12.2],
    // Retour au sol le long de l'avant
    [19, WY, 14], [15, WY, 14.6], [6, WY, 14.6], [-4, WY, 14.6], [-14, WY, 14.6], [-21, WY, 14.4], [-24, WY, 12.8],
  ]
  return P.map(([x, y, z]) => cp(x, y, z))
}

/* ── Canal ──────────────────────────────────────────────────────────── */

/** Duplique chaque sommet du profil pour des arêtes vives (normales par face). */
const crisp = (p: [number, number][]): [number, number][] => p.flatMap((v) => [v, v])

const W_IN = 0.8, W_OUT = 0.96, LIP = 0.35
const U_PROFILE = (bottom: number, lip = LIP): [number, number][] =>
  crisp([[-W_OUT, lip], [-W_OUT, bottom], [W_OUT, bottom], [W_OUT, lip], [W_IN, lip], [W_IN, -0.55], [-W_IN, -0.55], [-W_IN, lip]])
/** Lift : parois basses (pas d'eau) pour laisser voir la chaîne et l'anti-recul. */
const LIP_LIFT = -0.08
const WATER: [number, number][] = crisp([[-W_IN + 0.01, -0.54], [W_IN - 0.01, -0.54], [W_IN - 0.01, -0.06], [-W_IN + 0.01, -0.06]])

type Zone = "sol" | "haut" | "lift" | "bassin"

function inPool(p: THREE.Vector3) {
  return p.x > POOL.x0 + 0.3 && p.x < POOL.x1 - 0.3 && p.z > POOL.z0 + 0.3 && p.z < POOL.z1 - 0.3
}

function channel(track: Track, lift: [number, number]): { sol: Item[]; haut: Item[]; eau: Item[] } {
  const n = track.samples.length
  const zone = (i: number): Zone => {
    const sm = track.samples[i]!
    if (inPool(sm.p)) return "bassin"
    if (sm.s >= lift[0] - 1 && sm.s <= lift[1] + 0.5) return "lift"
    return sm.p.y < 1.4 ? "sol" : "haut"
  }
  // démarrer sur une frontière de zone
  let start = 0
  while (start < n && zone(start) === zone((start - 1 + n) % n)) start++
  const sol: Item[] = [], haut: Item[] = [], eau: Item[] = []
  const step = track.step
  let i0 = start
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n
    if (k < n && zone(i) === zone(i0)) continue
    const z = zone(i0)
    const s0 = track.samples[i0]!.s
    let s1 = s0 + ((i - i0 + n) % n || n) * step
    s1 += step * 0.5 // léger recouvrement
    if (z === "sol") {
      sol.push({ geo: sweep(track, s0, s1, U_PROFILE(-0.9), 0.6), mat: "BETON" })
      eau.push({ geo: sweep(track, s0, s1, WATER, 0.6), mat: "RAIL" })
    } else if (z === "haut") {
      haut.push({ geo: sweep(track, s0, s1, U_PROFILE(-0.72), 0.5), mat: "ACIER" })
      eau.push({ geo: sweep(track, s0, s1, WATER, 0.5), mat: "RAIL" })
    } else if (z === "lift") {
      haut.push({ geo: sweep(track, s0, s1, U_PROFILE(-0.72, LIP_LIFT), 0.5), mat: "ACIER" })
    }
    i0 = i
  }
  return { sol, haut, eau }
}

/** Palées (portiques) sous les sections hautes : deux poteaux, traverse, contreventement. */
function supports(track: Track): Item[] {
  const it: Item[] = []
  const feet: THREE.Vector3[] = []
  for (let s = 0; s < track.length; s += 0.5) {
    const f = track.at(s)
    const yb = f.p.y - 0.75
    if (yb < 1.0) continue
    const c = V(f.p.x, 0, f.p.z)
    if (feet.some((q) => q.distanceTo(c) < (yb > 8 ? 4.2 : 3.4))) continue
    if (inPool(f.p)) continue
    feet.push(c)
    const side = V(f.r.x, 0, f.r.z).normalize()
    const top: THREE.Vector3[] = []
    for (const sd of [-1, 1]) {
      const base = c.clone().addScaledVector(side, sd * 1.05)
      const tp = base.clone().setY(yb)
      top.push(tp)
      it.push({ geo: cylBetween(base, tp, 0.13, 8), mat: "SUPPORT" })
      it.push({ geo: place(cylUp(0.26, 0.25, 8), T(base.x, 0.12, base.z)), mat: "BETON" })
    }
    it.push({ geo: place(box(0.3, 0.22, 2.4, 0.03), frameMatrix(f).multiply(local(0, -0.86))), mat: "SUPPORT" })
    if (yb > 4) {
      const lo = 0.6, hi = yb - 0.4
      const a0 = top[0]!.clone().setY(lo), a1 = top[0]!.clone().setY(hi), b0 = top[1]!.clone().setY(lo), b1 = top[1]!.clone().setY(hi)
      it.push({ geo: cylBetween(a0, b1, 0.06, 6), mat: "SUPPORT" })
      it.push({ geo: cylBetween(b0, a1, 0.06, 6), mat: "SUPPORT" })
      const mid = yb * 0.5
      it.push({ geo: cylBetween(top[0]!.clone().setY(mid), top[1]!.clone().setY(mid), 0.08, 6), mat: "SUPPORT" })
    }
  }
  return it
}

/* ── Bûches ─────────────────────────────────────────────────────────── */

const LOG_L = 3.3
const LOG_R = 0.5

function logHull(): THREE.BufferGeometry {
  // section en U (coque évidée) dans le plan (côté, haut), extrudée le long de l'avant
  const s = new THREE.Shape()
  const cy = -0.02
  s.moveTo(-LOG_R, 0.2)
  s.lineTo(-LOG_R, cy)
  s.absarc(0, cy, LOG_R, Math.PI, 2 * Math.PI, false)
  s.lineTo(LOG_R, 0.2)
  s.lineTo(LOG_R - 0.09, 0.2)
  s.lineTo(LOG_R - 0.09, cy)
  s.absarc(0, cy, LOG_R - 0.09, 2 * Math.PI, Math.PI, true)
  s.lineTo(-LOG_R + 0.09, 0.2)
  const g = new THREE.ExtrudeGeometry(s, { depth: LOG_L, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 14 })
  g.translate(0, 0, -LOG_L / 2)
  g.rotateY(Math.PI / 2)
  return g
}

function logEnd(): THREE.BufferGeometry {
  const s = new THREE.Shape()
  s.moveTo(-LOG_R, 0.2)
  s.lineTo(-LOG_R, -0.02)
  s.absarc(0, -0.02, LOG_R, Math.PI, 2 * Math.PI, false)
  s.lineTo(LOG_R, 0.2)
  s.lineTo(-LOG_R, 0.2)
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 14 })
  g.translate(0, 0, -0.08)
  g.rotateY(Math.PI / 2)
  return g
}

function logBoat(m: THREE.Matrix4): Item[] {
  const P = (g: THREE.BufferGeometry, l: THREE.Matrix4) => place(g, at(m, l))
  const it: Item[] = [
    { geo: P(logHull(), local(0, -0.05)), mat: "CAISSE" },
    { geo: P(logEnd(), local(-LOG_L / 2 + 0.05, -0.05)), mat: "CAISSE" },
    { geo: P(logEnd(), local(LOG_L / 2 - 0.05, -0.05)), mat: "CAISSE" },
    // proue relevée (bout de tronc)
    { geo: P(new THREE.CylinderGeometry(0.36, 0.42, 0.5, 14).rotateZ(Math.PI / 2 - 0.35), local(LOG_L / 2 + 0.12, 0.12)), mat: "CAISSE" },
    { geo: P(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 14).rotateZ(Math.PI / 2 - 0.35), local(LOG_L / 2 + 0.36, 0.2)), mat: "SIEGE" },
  ]
  // bancs + dossiers
  for (const x of [-1.05, -0.2, 0.65]) {
    it.push({ geo: P(box(0.42, 0.1, 0.84, 0.03), local(x, -0.12)), mat: "SIEGE" })
    it.push({ geo: P(box(0.08, 0.36, 0.84, 0.03), local(x - 0.22, 0.04, 0, 0, 0, 0.12)), mat: "SIEGE" })
  }
  // anneaux d'écorce
  for (const x of [-1.3, 1.3]) it.push({ geo: P(new THREE.TorusGeometry(LOG_R + 0.02, 0.035, 6, 20, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI), local(x, -0.07)), mat: "SIEGE" })
  return it
}

/* ── Équipements ────────────────────────────────────────────────────── */

function buildParts(track: Track, lift: [number, number]): { structure: Item[]; pieces: PieceSpec[] } {
  const structure: Item[] = []
  const pieces: PieceSpec[] = []
  const F = (s: number) => frameMatrix(track.at(s))
  const [L0, L1] = lift
  const Lm = (L0 + L1) / 2

  // Convoyeur à pneus (gare + transfert au pied du lift) : pneus d'axe vertical côté +r, arbre vertical
  const tyres = (ss: number[]): Item[] =>
    ss.flatMap((s) => {
      const m = F(s)
      return [
        { geo: place(cylUp(0.26, 0.22, 18), at(m, local(0, 0.04, 0.68))), mat: "PIECE_SOMBRE" as const },
        { geo: place(cylUp(0.1, 0.26, 10), at(m, local(0, 0.04, 0.68))), mat: "PIECE_ACIER" as const },
        { geo: place(cylUp(0.04, 0.42, 8), at(m, local(0, 0.3, 0.68))), mat: "PIECE_ACIER" as const },
        { geo: place(box(0.24, 0.16, 0.24, 0.03), at(m, local(0, LIP + 0.1, 0.84))), mat: "PIECE_ACIER" as const },
      ]
    })
  const sx = (x: number) => track.nearestS(x, WY, STATION_Z)
  pieces.push({ name: pieceName("wheels", "GARE1"), famille: "wheels", libelle: "Pneus d'entraînement – gare, section d'arrivée", explode: [0, 1.4, 1.6], items: tyres([-18.6, -17.2, -15.8, -14.4].map(sx)) })
  pieces.push({ name: pieceName("wheels", "GARE2"), famille: "wheels", libelle: "Pneus d'entraînement – gare, section de départ", explode: [0, 1.4, 1.6], items: tyres([-11.6, -10.2, -8.8, -7.4].map(sx)) })
  pieces.push({ name: pieceName("wheels", "TRANSFERT"), famille: "wheels", libelle: "Pneus de transfert – pied du lift", explode: [0, 1.6, 1.8], items: tyres([L0 - 3.6, L0 - 2.4, L0 - 1.2]) })

  // Ligne d'arbre de la gare sur le muret côté +z, paliers, groupe moto-réducteur en bout de quai
  const shaftY = WY + LIP + 0.2, shaftZ = STATION_Z + 0.88
  structure.push({ geo: place(cylSide(0.05, 1, 8).rotateY(Math.PI / 2).scale(STATION_X1 - STATION_X0 + 1, 1, 1), T((STATION_X0 + STATION_X1) / 2, shaftY, shaftZ)), mat: "ACIER" })
  const bear: Item[] = []
  for (let x = STATION_X0 + 0.6; x <= STATION_X1 + 0.2; x += 2.6) bear.push(...pillowBearing(levelMatrix(V(x, shaftY - 0.2, shaftZ), V(0, 0, 1)), { h: 0.2, r: 0.1 }))
  pieces.push({ name: pieceName("bearings", "GARE"), famille: "bearings", libelle: "Paliers de la ligne d'arbre – gare", explode: [0, 2.0, 0.6], items: bear })
  const dPos = V(STATION_X1 + 1.3, 0, shaftZ + 0.9)
  structure.push({ geo: place(box(2.2, shaftY - 0.25, 1.8, 0.04), T(dPos.x, (shaftY - 0.25) / 2, dPos.z)), mat: "BETON" })
  const dm = levelMatrix(V(dPos.x, shaftY - 0.25, dPos.z), V(0, 0, 1))
  pieces.push({ name: pieceName("motor", "GARE"), famille: "motor", libelle: "Moteur du convoyeur de gare", explode: [1.2, 1.6, 2.0], items: motor(at(dm, local(0.35, 0, -0.5)), { radius: 0.28, length: 0.75 }) })
  pieces.push({ name: pieceName("gearbox", "GARE"), famille: "gearbox", libelle: "Réducteur du convoyeur de gare", explode: [0.2, 1.8, 2.6], items: gearbox(at(dm, local(0.35, 0, 0.45)), { size: 0.55 }) })

  // Lift : chaîne en deux moitiés, anti-recul (paroi gauche intérieure), roulements de tête et de pied
  const fm = track.at(Lm)
  const up = (k: number) => fm.u.clone().multiplyScalar(k)
  const left = (k: number) => fm.r.clone().multiplyScalar(-k)
  const chain = (a: number, b: number): Item[] => {
    const it: Item[] = []
    let k = 0
    for (let s = a; s <= b; s += 0.26, k++) it.push({ geo: place(k % 2 ? box(0.24, 0.08, 0.5, 0) : box(0.24, 0.2, 0.16, 0), at(F(s), local(0, -0.44))), mat: "PIECE_ACIER" })
    return it
  }
  pieces.push({ name: pieceName("lift_chain", "BAS"), famille: "lift_chain", libelle: "Chaîne du lift – moitié basse", explode: r3(up(1.8)), items: chain(L0, Lm - 0.1) })
  pieces.push({ name: pieceName("lift_chain", "HAUT"), famille: "lift_chain", libelle: "Chaîne du lift – moitié haute", explode: r3(up(1.8)), items: chain(Lm + 0.1, L1) })
  const ratchet = (a: number, b: number): Item[] => {
    const it: Item[] = [{ geo: sweep(track, a, b, crisp([[-W_IN, -0.34], [-W_IN + 0.12, -0.34], [-W_IN + 0.12, -0.2], [-W_IN, -0.2]]), 0.6), mat: "PIECE_ACIER" }]
    for (let s = a + 0.25; s < b; s += 0.5) it.push({ geo: place(box(0.32, 0.06, 0.16, 0), at(F(s), local(0, -0.18, -W_IN + 0.14, 0, 0, 0.5))), mat: "PIECE_CLAIR" })
    return it
  }
  pieces.push({ name: pieceName("anti_rollback", "BAS"), famille: "anti_rollback", libelle: "Crémaillère anti-recul – moitié basse", explode: r3(up(1.2).add(left(1.6))), items: ratchet(L0 + 0.5, Lm - 0.2) })
  pieces.push({ name: pieceName("anti_rollback", "HAUT"), famille: "anti_rollback", libelle: "Crémaillère anti-recul – moitié haute", explode: r3(up(1.2).add(left(1.6))), items: ratchet(Lm + 0.2, L1 - 0.3) })

  const shaftBearings = (s: number): Item[] => {
    const m = F(s)
    const it: Item[] = [...sprocket(at(m, local(0, -0.75)), { radius: 0.36, teeth: 14 })]
    for (const sd of [-1, 1]) it.push(...pillowBearing(at(m, local(0, -0.95, sd * 1.2)), { h: 0.2, r: 0.12 }))
    return it
  }
  for (const s of [L0, L1]) {
    const m = F(s)
    structure.push({ geo: place(cylSide(0.07, 2.7, 10), at(m, local(0, -0.75))), mat: "ACIER" })
    for (const sd of [-1, 1]) structure.push({ geo: place(box(0.5, 0.12, 0.45, 0.02), at(m, local(0, -1.01, sd * 1.2))), mat: "SUPPORT" })
  }
  pieces.push({ name: pieceName("bearings", "LIFT_PIED"), famille: "bearings", libelle: "Roulements de l'arbre de pied du lift", explode: [-0.6, -0.2, 2.2], items: shaftBearings(L0 + 0.3) })
  const ft = track.at(L1)
  pieces.push({ name: pieceName("bearings", "LIFT_TETE"), famille: "bearings", libelle: "Roulements de l'arbre de tête du lift", explode: r3(V(0, 1.4, 0).add(ft.r.clone().multiplyScalar(-2))), items: shaftBearings(L1 - 0.3) })

  // Groupe d'entraînement du lift : plateforme latérale (+z) en tête de lift
  const dp = ft.p.clone().addScaledVector(ft.r, 2.4).setY(ft.p.y - 1.05)
  const lm = levelMatrix(dp, ft.t)
  structure.push({ geo: place(box(2.8, 0.14, 2.0, 0.03), at(lm, local(0, -0.07))), mat: "ACIER" })
  for (const [x, z] of [[-1.2, -0.8], [1.2, -0.8], [-1.2, 0.8], [1.2, 0.8]] as const) {
    const p = V(x, 0, z).applyMatrix4(lm)
    structure.push({ geo: cylBetween(V(p.x, 0, p.z), V(p.x, p.y - 0.1, p.z), 0.12, 8), mat: "SUPPORT" })
  }
  for (const sd of [-1, 1]) {
    const a = V(sd * 1.3, 0.1, 1.0).applyMatrix4(lm)
    structure.push({ geo: cylBetween(a, a.clone().setY(a.y + 1.0), 0.03, 6), mat: "SUPPORT" })
  }
  structure.push({ geo: place(box(2.6, 0.05, 0.05, 0), at(lm, local(0, 1.1, 1.0))), mat: "SUPPORT" })
  pieces.push({ name: pieceName("motor", "LIFT"), famille: "motor", libelle: "Moteur du lift", explode: [0, 2.2, 2.4], items: motor(at(lm, local(0.55, 0, 0.35)), { radius: 0.38, length: 0.95 }) })
  pieces.push({ name: pieceName("gearbox", "LIFT"), famille: "gearbox", libelle: "Réducteur du lift", explode: [0, 2.6, 1.0], items: gearbox(at(lm, local(-0.65, 0, -0.35)), { size: 0.8 }) })
  // transmission réducteur → arbre de tête
  const g0 = V(-0.65, 0.45, -0.75).applyMatrix4(lm)
  const g1 = ft.p.clone().addScaledVector(ft.u, -0.75).addScaledVector(ft.r, 1.35)
  structure.push({ geo: cylBetween(g0, g1, 0.07, 8), mat: "ANTHRACITE" })

  // Capteurs
  const sensorsAt = (ss: number[], lip = LIP): Item[] => ss.flatMap((s) => sensorBox(at(F(s), local(0, lip + 0.17, W_OUT - 0.05)), { size: 0.28 }))
  pieces.push({ name: pieceName("sensors", "GARE"), famille: "sensors", libelle: "Capteurs de présence – gare", explode: [0, 1.6, 1.2], items: sensorsAt([sx(STATION_X0 + 0.3), sx(STATION_X1 - 0.6)]) })
  pieces.push({ name: pieceName("sensors", "LIFT"), famille: "sensors", libelle: "Capteurs de passage – lift", explode: r3(up(1.6).add(V(0, 0, 1.2))), items: sensorsAt([L0 + 1.2, L1 - 1.6], LIP_LIFT) })
  const sDrop = track.nearestS(20.4, TOP, -3.6)
  pieces.push({ name: pieceName("sensors", "CHUTE"), famille: "sensors", libelle: "Capteurs de sommet de chute", explode: [-1.6, 1.6, 0], items: sensorsAt([sDrop - 1.5, sDrop + 0.5]) })

  // Bassin de réception : capteur de niveau (flotteur) sur la margelle
  const lvl: Item[] = [
    ...sensorBox(T(POOL.x0 + 0.9, POOL.y + 0.75, POOL.z1 - 0.15), { size: 0.3 }),
    { geo: place(cylUp(0.03, 0.9, 6), T(POOL.x0 + 0.9, POOL.y + 0.2, POOL.z1 - 0.4)), mat: "PIECE_ACIER" },
    { geo: place(new THREE.SphereGeometry(0.16, 12, 8), T(POOL.x0 + 0.9, POOL.y - 0.05, POOL.z1 - 0.4)), mat: "PIECE_CLAIR" },
  ]
  pieces.push({ name: pieceName("sensors", "BASSIN"), famille: "sensors", libelle: "Capteur de niveau – bassin de réception", explode: [-0.6, 1.8, 1.4], items: lvl })

  return { structure, pieces }
}

/** Station de pompage : 2 pompes (moteur + volute), collecteur d'aspiration avec vanne, colonne de refoulement vers le canal haut. */
function pumps(track: Track): { structure: Item[]; pieces: PieceSpec[] } {
  const structure: Item[] = []
  const pieces: PieceSpec[] = []
  const PZ = 5.4
  const PX = [11.4, 14.2]
  structure.push({ geo: place(box(6.6, 0.3, 4.2, 0.05), T(12.8, 0.15, PZ + 0.9)), mat: "BETON" })
  // abri léger (toit sur poteaux, côté arrière)
  for (const [x, z] of [[9.8, 4.3], [15.8, 4.3]] as const) structure.push({ geo: place(cylUp(0.1, 3.2, 8), T(x, 1.9, z)), mat: "ANTHRACITE" })
  structure.push({ geo: place(box(6.8, 0.15, 1.6, 0.04), T(12.8, 3.5, 4.6)), mat: "TOIT" })
  const header = 7.7
  PX.forEach((x, i) => {
    const n = i + 1
    const lm = levelMatrix(V(x, 0.3, PZ), V(1, 0, 0)) // axe moteur (+z local) = +z monde
    structure.push({ geo: place(box(1.0, 0.25, 2.3, 0.03), at(lm, local(0, 0.12, 0.5))), mat: "SUPPORT" })
    pieces.push({ name: pieceName("motor", `POMPE${n}`), famille: "motor", libelle: `Moteur de pompe ${n}`, explode: [0, 1.4, -2.0], items: motor(at(lm, local(0, 0.25, 0)), { radius: 0.34, length: 0.85 }) })
    // volute (structure) + bride d'aspiration
    const vc = V(x, 0.3 + 0.25 + 0.34, PZ + 1.15)
    structure.push({ geo: place(cylSide(0.5, 0.42, 22), T(vc.x, vc.y, vc.z)), mat: "ACIER" })
    structure.push({ geo: cylBetween(vc.clone().setZ(vc.z + 0.2), V(x, vc.y, header), 0.16, 10), mat: "ACIER" })
    // refoulement vertical
    structure.push({ geo: cylBetween(V(x, vc.y + 0.4, vc.z), V(x, 2.4, vc.z), 0.14, 10), mat: "ACIER" })
    structure.push({ geo: cylBetween(V(x, 2.4, vc.z), V(x, 2.4, 4.8), 0.14, 10), mat: "ACIER" })
    // joints : garniture d'arbre (côté moteur) + joint de bride d'aspiration
    const seals: Item[] = [
      ...sealRing(T(vc.x, vc.y, vc.z - 0.26), { radius: 0.17, tube: 0.05 }),
      ...sealRing(T(vc.x, vc.y, vc.z - 0.36), { radius: 0.13, tube: 0.04 }),
      ...sealRing(T(vc.x, vc.y, vc.z + 0.3), { radius: 0.2, tube: 0.05 }),
    ]
    pieces.push({ name: pieceName("seals", `POMPE${n}`), famille: "seals", libelle: `Garniture et joints de pompe ${n}`, explode: [0, 2.2, 0.6], items: seals })
  })
  // collecteur de refoulement + colonne montante jusqu'au canal haut
  const top = track.at(track.nearestS(13.2, TOP, -11.2))
  const outlet = top.p.clone().addScaledVector(top.r, W_OUT + 0.25).setY(TOP + 0.75)
  const riserFoot = V(13.2, 2.4, outlet.z + 2)
  structure.push({ geo: cylBetween(V(PX[0]! - 0.1, 2.4, 4.8), V(PX[1]! + 0.1, 2.4, 4.8), 0.18, 10), mat: "ACIER" })
  structure.push(...cable([V(13.2, 2.4, 4.8), V(13.2, 2.4, 0), V(13.2, 2.4, riserFoot.z + 0.6), riserFoot, V(13.2, 6, riserFoot.z), V(13.2, TOP + 0.75, riserFoot.z), outlet], { radius: 0.2, mat: "ACIER", segments: 120 }))
  for (const z of [1.5, -2, riserFoot.z]) structure.push({ geo: place(cylUp(0.08, 2.3, 8), T(13.2, 1.15, z)), mat: "SUPPORT" })
  structure.push({ geo: place(box(0.8, 0.12, 0.8, 0.02), T(13.2, 0.06, riserFoot.z)), mat: "BETON" })
  // collecteur d'aspiration depuis le bassin + vanne
  const vx = 16.0
  structure.push({ geo: cylBetween(V(PX[0]! - 0.1, 0.89, header), V(POOL.x0 + 0.4, 0.89, header), 0.2, 12), mat: "ACIER" })
  structure.push({ geo: place(box(0.5, 0.75, 0.6, 0.05), T(vx, 0.95, header)), mat: "ACIER" })
  structure.push({ geo: place(cylUp(0.04, 0.6, 6), T(vx, 1.55, header)), mat: "ACIER" })
  structure.push({ geo: place(new THREE.TorusGeometry(0.26, 0.035, 6, 20).rotateX(Math.PI / 2), T(vx, 1.86, header)), mat: "ANTHRACITE" })
  const gx = new THREE.TorusGeometry(0.27, 0.06, 8, 22).rotateY(Math.PI / 2)
  pieces.push({
    name: pieceName("seals", "VANNE"),
    famille: "seals",
    libelle: "Joints de la vanne d'aspiration",
    explode: [0, 1.6, 1.6],
    items: [{ geo: place(gx, T(vx - 0.33, 0.89, header)), mat: "PIECE_SOMBRE" }, { geo: place(gx, T(vx + 0.33, 0.89, header)), mat: "PIECE_SOMBRE" }],
  })
  return { structure, pieces }
}

function pool(): { walls: Item[]; water: Item[] } {
  const { x0, x1, z0, z1, y } = POOL
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0
  const H = y + 0.35, t = 0.35
  const walls: Item[] = [
    { geo: place(box(w, 0.2, d, 0.03), T(cx, 0.1, cz)), mat: "BETON" },
    { geo: place(box(t, H, d, 0.05), T(x0 + t / 2, H / 2, cz)), mat: "BETON" },
    { geo: place(box(t, H, d, 0.05), T(x1 - t / 2, H / 2, cz)), mat: "BETON" },
    // côté arrière : ouverture pour la chute ; côté avant : ouverture pour la sortie
    { geo: place(box(w / 2 - 1.2, H, t, 0.05), T(x0 + (w / 2 - 1.2) / 2, H / 2, z0 + t / 2)), mat: "BETON" },
    { geo: place(box(w / 2 - 1.2, H, t, 0.05), T(x1 - (w / 2 - 1.2) / 2, H / 2, z0 + t / 2)), mat: "BETON" },
    { geo: place(box(w / 2 - 1.2, H, t, 0.05), T(x0 + (w / 2 - 1.2) / 2, H / 2, z1 - t / 2)), mat: "BETON" },
    { geo: place(box(w / 2 - 1.2, H, t, 0.05), T(x1 - (w / 2 - 1.2) / 2, H / 2, z1 - t / 2)), mat: "BETON" },
  ]
  const water: Item[] = [{ geo: place(box(w - 2 * t, y - 0.2, d - 0.1, 0.02), T(cx, 0.2 + (y - 0.2) / 2, cz)), mat: "RAIL" }]
  return { walls, water }
}

/* ── Définition ─────────────────────────────────────────────────────── */

export const model: ModelDefinition = {
  code: "TYP-08",
  build() {
    const track = buildTrack(controlPoints(), { step: 0.25 })
    const L0 = track.nearestS(-11.5, 1.4, -11)
    const L1 = track.nearestS(7, 12.7, -11)
    const ch = channel(track, [L0, L1])
    const parts = buildParts(track, [L0, L1])
    const pump = pumps(track)
    const basin = pool()
    const boats: { name: string; s: number }[] = [
      { name: "S_BUCHE_GARE1", s: track.nearestS(-16.2, WY, STATION_Z) },
      { name: "S_BUCHE_GARE2", s: track.nearestS(-10.6, WY, STATION_Z) },
      { name: "S_BUCHE_LIFT", s: track.nearestS(-2.5, 7, -11) },
      { name: "S_BUCHE_CHUTE", s: track.nearestS(20.4, 7.5, 4.1) },
      { name: "S_BUCHE_RETOUR", s: track.nearestS(4, WY, 14.6) },
    ]
    const boatGroups: GroupSpec[] = boats.map((b) => {
      const f = track.at(b.s)
      // sur le lift, la bûche repose sur la chaîne (pas d'eau) : légèrement plus haut
      return { name: b.name, items: logBoat(frameMatrix(f).multiply(local(0, 0.12))), extras: { explode: r3(f.u.clone().multiplyScalar(1.2)) } }
    })
    const station: GroupSpec = { name: "S_GARE", items: stationPlatform({ x0: STATION_X0, x1: STATION_X1, trackZ: STATION_Z, trackY: WY + LIP + 0.05, side: -1, depth: 3.6, roofHeight: 3.2 }) }
    return {
      structure: [
        { name: "S_CANAL_SOL", items: ch.sol },
        { name: "S_CANAL_HAUT", items: ch.haut },
        { name: "S_EAU", items: [...ch.eau, ...basin.water] },
        { name: "S_PALEES", items: supports(track) },
        { name: "S_BASSIN", items: basin.walls },
        { name: "S_POMPAGE", items: pump.structure },
        { name: "S_ENTRAINEMENTS", items: parts.structure },
        station,
        ...boatGroups,
      ],
      pieces: [...parts.pieces, ...pump.pieces],
      cameras: [
        { name: "CAM_GLOBAL", position: [-39, 32, 44], target: [0, 3.5, 0] },
        { name: "CAM_LIFT", position: [-6, 20, 8], target: [0, 8, -11] },
        { name: "CAM_GARE", position: [-18, 11, 19.5], target: [-12, 0.8, 9.6] },
        { name: "CAM_CHUTE", position: [-1, 9, 23], target: [16, 4.5, 5] },
      ],
      lod: [
        ...lodTrack(track, { radius: 0.9, step: 2.5, columnSpacing: 7 }),
        { geo: place(box(POOL.x1 - POOL.x0, 1.2, POOL.z1 - POOL.z0, 0), T((POOL.x0 + POOL.x1) / 2, 0.6, (POOL.z0 + POOL.z1) / 2)), mat: "BETON" },
        { geo: place(box(STATION_X1 - STATION_X0, 1.1, 3.6, 0), T((STATION_X0 + STATION_X1) / 2, 0.55, STATION_Z - 2.75)), mat: "BETON" },
        { geo: place(box(STATION_X1 - STATION_X0, 0.2, 4.2, 0), T((STATION_X0 + STATION_X1) / 2, 4.3, STATION_Z - 2.75)), mat: "TOIT" },
        { geo: place(box(6.6, 0.3, 4.2, 0), T(12.8, 0.15, 6.3)), mat: "BETON" },
      ],
    }
  },
}
