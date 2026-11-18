/* Copied from 3d-models/src/park/geo2d.ts — keep in sync (the generator and the Code App share it). */
/** 2D helpers for the park layout (plan coordinates in metres: x → east, z → south). */
export type Vec2 = [number, number]

export const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]]
export const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]]
export const scale = (a: Vec2, k: number): Vec2 => [a[0] * k, a[1] * k]
export const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1]
export const len = (a: Vec2) => Math.hypot(a[0], a[1])
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
export const norm = (a: Vec2): Vec2 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l]
}
export const round1 = (p: Vec2): Vec2 => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]

/** Deterministic PRNG (mulberry32) seeded by a string (FNV-1a). */
export function rng(seed: string) {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  let s = h >>> 0
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    range: (a: number, b: number) => a + (b - a) * next(),
    pick: <T,>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)]!,
  }
}
export type Rng = ReturnType<typeof rng>

/** Smooth 2D noise as a sum of oriented sinusoids — cheap, deterministic, no lattice artefacts. */
export function waves(r: Rng, wavelength: number, octaves = 4) {
  const comps = Array.from({ length: octaves }, (_, i) => {
    const a = r.range(0, Math.PI * 2)
    const k = (Math.PI * 2) / (wavelength / (1 + i * 0.7))
    return { dx: Math.cos(a) * k, dz: Math.sin(a) * k, ph: r.range(0, Math.PI * 2), amp: 1 / (1 + i) }
  })
  const total = comps.reduce((s, c) => s + c.amp, 0)
  return (x: number, z: number) => comps.reduce((s, c) => s + c.amp * Math.sin(x * c.dx + z * c.dz + c.ph), 0) / total
}

export function polygonArea(poly: Vec2[]) {
  let a = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!, q = poly[(i + 1) % poly.length]!
    a += p[0] * q[1] - q[0] * p[1]
  }
  return a / 2
}

export function centroid(poly: Vec2[]): Vec2 {
  let cx = 0, cz = 0, a = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!, q = poly[(i + 1) % poly.length]!
    const f = p[0] * q[1] - q[0] * p[1]
    cx += (p[0] + q[0]) * f
    cz += (p[1] + q[1]) * f
    a += f
  }
  return a ? [cx / (3 * a), cz / (3 * a)] : poly[0]!
}

export function pointInPolygon(p: Vec2, poly: Vec2[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside
  }
  return inside
}

export function distToSegment(p: Vec2, a: Vec2, b: Vec2) {
  const ab = sub(b, a)
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
  return dist(p, lerp(a, b, t))
}

/** Distance to a polyline (closed = polygon outline). */
export function distToPolyline(p: Vec2, line: Vec2[], closed = false) {
  let d = Infinity
  const n = closed ? line.length : line.length - 1
  for (let i = 0; i < n; i++) d = Math.min(d, distToSegment(p, line[i]!, line[(i + 1) % line.length]!))
  return d
}

/** Nearest point of a polyline, with its index (segment start). */
export function nearestOnPolyline(p: Vec2, line: Vec2[], closed = false) {
  let best = { d: Infinity, point: line[0]!, index: 0 }
  const n = closed ? line.length : line.length - 1
  for (let i = 0; i < n; i++) {
    const a = line[i]!, b = line[(i + 1) % line.length]!
    const ab = sub(b, a)
    const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
    const q = lerp(a, b, t)
    const d = dist(p, q)
    if (d < best.d) best = { d, point: q, index: i }
  }
  return best
}

/** Chaikin corner cutting (closed polygon). */
export function chaikin(poly: Vec2[], iterations: number): Vec2[] {
  let pts = poly
  for (let k = 0; k < iterations; k++) {
    const out: Vec2[] = []
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!, b = pts[(i + 1) % pts.length]!
      out.push(lerp(a, b, 0.25), lerp(a, b, 0.75))
    }
    pts = out
  }
  return pts
}

/** Closed Catmull-Rom spline through control points, `perSegment` samples per span. */
export function catmullRomClosed(ctrl: Vec2[], perSegment: number): Vec2[] {
  const out: Vec2[] = []
  const n = ctrl.length
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n]!, p1 = ctrl[i]!, p2 = ctrl[(i + 1) % n]!, p3 = ctrl[(i + 2) % n]!
    for (let s = 0; s < perSegment; s++) {
      const t = s / perSegment, t2 = t * t, t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  return out
}

/** Keeps the side of the half-plane where dot(p - origin, normal) <= 0 (Sutherland–Hodgman step). */
export function clipHalfPlane(poly: Vec2[], origin: Vec2, normal: Vec2): Vec2[] {
  const out: Vec2[] = []
  const side = (p: Vec2) => dot(sub(p, origin), normal)
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!
    const sa = side(a), sb = side(b)
    if (sa <= 0) out.push(a)
    if (sa <= 0 !== sb <= 0) out.push(lerp(a, b, sa / (sa - sb)))
  }
  return out
}

/** Inserts points so that no edge is longer than `step`. */
export function densify(poly: Vec2[], step: number, closed = true): Vec2[] {
  const out: Vec2[] = []
  const n = closed ? poly.length : poly.length - 1
  for (let i = 0; i < n; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!
    const k = Math.max(1, Math.ceil(dist(a, b) / step))
    for (let s = 0; s < k; s++) out.push(lerp(a, b, s / k))
  }
  if (!closed) out.push(poly[poly.length - 1]!)
  return out
}

/** Removes consecutive points closer than `eps`. */
export function dedupe(poly: Vec2[], eps = 0.5): Vec2[] {
  const out: Vec2[] = []
  for (const p of poly) if (!out.length || dist(out[out.length - 1]!, p) > eps) out.push(p)
  while (out.length > 2 && dist(out[0]!, out[out.length - 1]!) <= eps) out.pop()
  return out
}

/** Arc-length parametrisation of a closed polyline. */
export function arcLengths(line: Vec2[]) {
  const acc = [0]
  for (let i = 1; i <= line.length; i++) acc.push(acc[i - 1]! + dist(line[i - 1]!, line[i % line.length]!))
  return acc
}

export function pointAtLength(line: Vec2[], acc: number[], s: number): { point: Vec2; tangent: Vec2 } {
  const total = acc[acc.length - 1]!
  s = ((s % total) + total) % total
  let i = 0
  while (i < line.length - 1 && acc[i + 1]! < s) i++
  const a = line[i]!, b = line[(i + 1) % line.length]!
  const t = (s - acc[i]!) / ((acc[i + 1]! - acc[i]!) || 1)
  return { point: lerp(a, b, t), tangent: norm(sub(b, a)) }
}

/** Ray from `origin` in direction `angle`: distance to the first crossing of a closed polygon. */
export function rayToPolygon(origin: Vec2, angle: number, poly: Vec2[]) {
  const d: Vec2 = [Math.cos(angle), Math.sin(angle)]
  let best = Infinity
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!
    const e = sub(b, a)
    const den = d[0] * e[1] - d[1] * e[0]
    if (Math.abs(den) < 1e-9) continue
    const ao = sub(a, origin)
    const t = (ao[0] * e[1] - ao[1] * e[0]) / den
    const u = (ao[0] * d[1] - ao[1] * d[0]) / den
    if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t)
  }
  return best
}
