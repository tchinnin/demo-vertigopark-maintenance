/**
 * Voie (circuit fermé ou parcours ouvert) : ligne médiane Catmull-Rom passant par des points de contrôle,
 * échantillonnage à pas constant et repères (avant / haut / côté) le long de la voie.
 * Réutilisable pour tout équipement sur rails ou canal (grand huit, train, bûches, rapides…).
 *
 * Repères : hors looping, le « haut » est la verticale projetée sur le plan normal à la voie
 * (voie à plat) puis inclinée par le dévers ; dans le looping, il est transporté parallèlement
 * (les repères de Frenet basculeraient au sommet).
 */
import * as THREE from "three"

/** Point de contrôle : position (m), dévers autorisé (0 = voie à plat, 1 = dévers complet), zone looping. */
export interface ControlPoint {
  p: [number, number, number]
  bank?: number
  loop?: boolean
}

export const cp = (x: number, y: number, z: number, opts: Omit<ControlPoint, "p"> = {}): ControlPoint => ({ p: [x, y, z], ...opts })


export interface TrackSample {
  s: number
  p: THREE.Vector3
  /** Avant (tangente). */
  t: THREE.Vector3
  /** Haut de la voie (normale, dévers inclus). */
  u: THREE.Vector3
  /** Côté droit (t × u). */
  r: THREE.Vector3
  loop: boolean
  bank: number
}

export interface Track {
  length: number
  step: number
  samples: TrackSample[]
  /** Repère interpolé à l'abscisse curviligne s (m). */
  at(s: number): TrackSample
  /** Abscisse curviligne du point de la voie le plus proche. */
  nearestS(x: number, y: number, z: number): number
}

const G = 9.81
const MAX_BANK = (72 * Math.PI) / 180

export interface TrackOptions {
  /** Pas d'échantillonnage (m). */
  step?: number
  /** Vitesse « de dessin » pour calculer le dévers automatique (m/s). Défaut 13. */
  bankSpeed?: number
}

/** Construit une voie fermée (circuit) passant par les points de contrôle. */
export function buildTrack(cps: ControlPoint[], { step = 0.25, bankSpeed = 13 }: TrackOptions = {}): Track {
  const BANK_SPEED = bankSpeed
  const curve = new THREE.CatmullRomCurve3(cps.map((c) => new THREE.Vector3(...c.p)), true, "centripetal")
  const n = cps.length

  // 1. Échantillonnage dense en t, longueur d'arc cumulée.
  const DENSE = 40000
  const dense: { p: THREE.Vector3; bank: number; loop: boolean }[] = []
  const cum: number[] = [0]
  for (let i = 0; i <= DENSE; i++) {
    const t = i / DENSE
    const f = t * n
    const i0 = Math.floor(f) % n
    const i1 = (i0 + 1) % n
    const a = f - Math.floor(f)
    const c0 = cps[i0]!, c1 = cps[i1]!
    dense.push({
      p: curve.getPoint(t),
      bank: (c0.bank ?? 0) * (1 - a) + (c1.bank ?? 0) * a,
      loop: !!(c0.loop || c1.loop),
    })
    if (i > 0) cum.push(cum[i - 1]! + dense[i]!.p.distanceTo(dense[i - 1]!.p))
  }
  const length = cum[DENSE]!

  // 2. Rééchantillonnage à pas constant.
  const count = Math.round(length / step)
  const realStep = length / count
  const pos: THREE.Vector3[] = []
  const bank: number[] = []
  const loop: boolean[] = []
  let j = 0
  for (let i = 0; i < count; i++) {
    const s = i * realStep
    while (j < DENSE - 1 && cum[j + 1]! < s) j++
    const a = (s - cum[j]!) / Math.max(1e-9, cum[j + 1]! - cum[j]!)
    const d0 = dense[j]!, d1 = dense[j + 1]!
    pos.push(d0.p.clone().lerp(d1.p, a))
    bank.push(d0.bank * (1 - a) + d1.bank * a)
    loop.push(d0.loop || d1.loop)
  }
  const idx = (i: number) => ((i % count) + count) % count
  const tangent = pos.map((_, i) => pos[idx(i + 1)]!.clone().sub(pos[idx(i - 1)]!).normalize())

  // 3. Dévers automatique : courbure horizontale signée, lissée.
  const roll: number[] = new Array(count).fill(0)
  const W = Math.round(3 / realStep)
  for (let i = 0; i < count; i++) {
    if (bank[i]! <= 0) continue
    const ta = tangent[idx(i - W)]!, tb = tangent[idx(i + W)]!
    const ha = new THREE.Vector2(ta.x, ta.z), hb = new THREE.Vector2(tb.x, tb.z)
    const cross = ha.x * hb.y - ha.y * hb.x // > 0 : virage à droite (vu de dessus, y vers le haut)
    const ang = Math.asin(THREE.MathUtils.clamp(cross / Math.max(1e-6, ha.length() * hb.length()), -1, 1))
    const k = ang / (2 * W * realStep) // courbure (1/m)
    const r = Math.atan((BANK_SPEED * BANK_SPEED * k) / G)
    roll[i] = THREE.MathUtils.clamp(r, -MAX_BANK, MAX_BANK) * bank[i]!
  }
  const smooth = roll.map((_, i) => {
    let acc = 0
    for (let k = -2 * W; k <= 2 * W; k++) acc += roll[idx(i + k)]!
    return acc / (4 * W + 1)
  })

  // 4. Repères : verticale projetée hors looping, transport parallèle dans le looping.
  const worldUp = new THREE.Vector3(0, 1, 0)
  const base: THREE.Vector3[] = []
  let prev = worldUp.clone()
  for (let i = 0; i < count; i++) {
    const t = tangent[i]!
    // transport : retirer la composante tangente
    const transported = prev.clone().sub(t.clone().multiplyScalar(prev.dot(t))).normalize()
    let u = transported
    if (!loop[i]) {
      const proj = worldUp.clone().sub(t.clone().multiplyScalar(worldUp.dot(t)))
      if (proj.lengthSq() > 1e-4) u = transported.lerp(proj.normalize(), 0.35).normalize()
    }
    base.push(u)
    prev = u
  }

  const samples: TrackSample[] = pos.map((p, i) => {
    const t = tangent[i]!
    const u = base[i]!.clone().applyAxisAngle(t, smooth[i]!)
    const r = new THREE.Vector3().crossVectors(t, u).normalize()
    return { s: i * realStep, p, t, u, r, loop: loop[i]!, bank: smooth[i]! }
  })

  const at = (s: number): TrackSample => {
    const f = (((s % length) + length) % length) / realStep
    const i0 = Math.floor(f) % count
    const i1 = (i0 + 1) % count
    const a = f - Math.floor(f)
    const A = samples[i0]!, B = samples[i1]!
    const t = A.t.clone().lerp(B.t, a).normalize()
    const u = A.u.clone().lerp(B.u, a).normalize()
    const r = new THREE.Vector3().crossVectors(t, u).normalize()
    return { s, p: A.p.clone().lerp(B.p, a), t, u: new THREE.Vector3().crossVectors(r, t).normalize(), r, loop: A.loop, bank: A.bank }
  }
  const nearestS = (x: number, y: number, z: number) => {
    const q = new THREE.Vector3(x, y, z)
    let best = 0, bd = Infinity
    for (const sm of samples) {
      const d = sm.p.distanceToSquared(q)
      if (d < bd) { bd = d; best = sm.s }
    }
    return best
  }
  return { length, step: realStep, samples, at, nearestS }
}
