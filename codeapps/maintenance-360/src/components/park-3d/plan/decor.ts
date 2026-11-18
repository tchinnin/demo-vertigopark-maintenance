/* Copied from 3d-models/src/park/decor.ts — keep in sync (same decor in the review page and the app). */
/**
 * Decor of the park map, derived from a layout (deterministic, not stored): tree clusters inside the
 * zones, a hedge along the boundary, and the surrounding countryside (fields, woods). Deliberately
 * sparse — the map must stay readable under the data pins.
 */
import { type Vec2, add, dist, distToPolyline, pointInPolygon, rng, waves } from "./geo2d"
import type { ParkPlan as ParkLayout, TreeKind } from "./types"

export interface Tree { p: Vec2; kind: TreeKind; size: number; tone: number; inPark: boolean }
export interface Field { poly: Vec2[]; tone: number; wood: boolean }
export interface Decor { trees: Tree[]; fields: Field[] }

export function generateDecor(layout: ParkLayout): Decor {
  const r = rng(`${layout.park}#${layout.variant}#decor`)
  const clusters = waves(r, 170)
  const trees: Tree[] = []
  const { boundary, lake, paths, entrance } = layout
  const blocked = (p: Vec2, margin: number) =>
    (lake && (pointInPolygon(p, lake) || distToPolyline(p, lake, true) < 5)) ||
    distToPolyline(p, paths.loop, true) < 8 ||
    distToPolyline(p, paths.avenue) < 11 ||
    pointInPolygon(p, entrance.plaza) ||
    layout.assets.some((a) => dist(a.position, p) < a.radius + margin) ||
    layout.zones.some((z) => dist(z.center, p) < 18)

  // Tree clusters inside each zone (density from the theme kit).
  for (const z of layout.zones) {
    const xs = z.outline.map((p) => p[0]), zs = z.outline.map((p) => p[1])
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 12)
      for (let y = Math.min(...zs); y <= Math.max(...zs); y += 12) {
        const p: Vec2 = [x + r.range(-5, 5), y + r.range(-5, 5)]
        if (!pointInPolygon(p, z.outline)) continue
        const c = clusters(p[0], p[1]) * 0.5 + 0.5
        if (c * 0.8 + r.next() * 0.35 < 1.05 - z.kit.density) continue
        if (distToPolyline(p, boundary, true) < 6 || blocked(p, 3)) continue
        trees.push({ p, kind: z.kit.trees, size: r.range(0.8, 1.25), tone: r.next(), inPark: true })
      }
  }

  // Hedge along the boundary (gap at the gate).
  const n = boundary.length
  for (let i = 0; i < n; i += 1) {
    const a = boundary[i]!, b = boundary[(i + 1) % n]!
    const steps = Math.max(1, Math.round(dist(a, b) / 9))
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const p: Vec2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      // Inset towards the inside (left normal of a CCW/CW-agnostic test).
      const nrm: Vec2 = [-(b[1] - a[1]), b[0] - a[0]]
      const l = Math.hypot(nrm[0], nrm[1]) || 1
      let q = add(p, [(nrm[0] / l) * 5, (nrm[1] / l) * 5])
      if (!pointInPolygon(q, boundary)) q = add(p, [(-nrm[0] / l) * 5, (-nrm[1] / l) * 5])
      // Irregular tree belt: gaps where the cluster field is low, varied sizes.
      if (clusters(q[0] * 1.7, q[1] * 1.7) < -0.25 || r.next() < 0.3) continue
      if (dist(q, entrance.gate) < 30 || blocked(q, 2)) continue
      q = add(q, [r.range(-3, 3), r.range(-3, 3)])
      trees.push({ p: q, kind: r.next() < 0.25 ? "conifer" : "broadleaf", size: r.range(0.75, 1.2), tone: r.next(), inPark: true })
    }
  }

  // Countryside: a jittered lattice of fields (irregular quads sharing their corners — no gaps,
  // no grid look); some cells are woods. Rendered dark and fading out: it only situates the park.
  const fields: Field[] = []
  const rot = r.range(-0.3, 0.3), cr = Math.cos(rot), sr = Math.sin(rot)
  const tr = (x: number, z: number): Vec2 => [x * cr - z * sr, x * sr + z * cr]
  const NX = 22, NZ = 20, X0 = -1650, Z0 = -1500
  const xs: number[] = [X0], zs: number[] = [Z0]
  for (let i = 0; i < NX; i++) xs.push(xs[i]! + r.range(100, 200))
  for (let j = 0; j < NZ; j++) zs.push(zs[j]! + r.range(80, 170))
  const lattice: Vec2[][] = xs.map((x) => zs.map((z) => tr(x + r.range(-25, 25), z + r.range(-20, 20))))
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NZ; j++) {
      const poly: Vec2[] = [lattice[i]![j]!, lattice[i + 1]![j]!, lattice[i + 1]![j + 1]!, lattice[i]![j + 1]!]
      const c: Vec2 = [(poly[0]![0] + poly[2]![0]) / 2, (poly[0]![1] + poly[2]![1]) / 2]
      const near = pointInPolygon(c, boundary) || distToPolyline(c, boundary, true) < 90
      const wood = !near && r.next() < 0.12 && Math.hypot(c[0], c[1] * 1.3) < 1250 && distToPolyline(c, layout.road) > 90
      fields.push({ poly, tone: r.next(), wood })
      if (!wood) continue
      const [a, b, d, e] = poly as [Vec2, Vec2, Vec2, Vec2]
      for (let u = 0.07; u < 0.95; u += 0.12)
        for (let v = 0.07; v < 0.95; v += 0.14) {
          if (r.next() < 0.25) continue
          const top: Vec2 = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
          const bot: Vec2 = [e[0] + (d[0] - e[0]) * u, e[1] + (d[1] - e[1]) * u]
          const p: Vec2 = [top[0] + (bot[0] - top[0]) * v + r.range(-4, 4), top[1] + (bot[1] - top[1]) * v + r.range(-4, 4)]
          if (pointInPolygon(p, layout.parking) || distToPolyline(p, layout.road) < 12) continue
          if (pointInPolygon(p, boundary) || distToPolyline(p, boundary, true) < 10) continue
          trees.push({ p, kind: r.next() < 0.5 ? "conifer" : "broadleaf", size: r.range(0.9, 1.3), tone: r.next() * 0.4, inPark: false })
        }
    }

  return { trees, fields }
}
