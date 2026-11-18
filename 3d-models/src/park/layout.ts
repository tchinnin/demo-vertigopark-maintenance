/**
 * Park layout generator — PROTOTYPE of the "Parcs (3D)" map (see README.md § Park map prototype).
 *
 * From a park's zones and assets (Dataverse data), builds a plausible amusement-park plan:
 * irregular site boundary, entrance + car park on the road side, a main walking loop, an optional
 * lake inside the loop, contiguous themed zones with soft borders along the loop, rides set back
 * from the path, technical assets in the back-of-house band along the boundary.
 *
 * Deterministic: same park code + variant → same layout. Plan coordinates in metres, centred on
 * the site, x → east, z → south (the entrance is on the south side, towards the default camera).
 */
import {
  type Rng, type Vec2,
  add, arcLengths, catmullRomClosed, centroid, chaikin, clipHalfPlane, dedupe, densify, dist,
  distToPolyline, lerp, nearestOnPolyline, norm, pointAtLength, pointInPolygon, rayToPolygon,
  rng, round1, scale, sub, waves,
} from "./geo2d.ts"

// ---- Input (from Dataverse) ---------------------------------------------------------------------

export interface ZoneInput { code: string; name: string; color: string }
export interface AssetInput { code: string; name: string; type: string; status: number; zone: string }
export interface ParkInput { code: string; name: string; city: string; zones: ZoneInput[]; assets: AssetInput[] }

// ---- Catalogue: footprint and theme kits --------------------------------------------------------

/** Collision radius (m) of each asset type on the plan. Rides TYP-01…15, technical TYP-16…20. */
export const TYPE_RADIUS: Record<string, number> = {
  "TYP-01": 44, "TYP-02": 30, "TYP-03": 9, "TYP-04": 12, "TYP-05": 15, "TYP-06": 10, "TYP-07": 13,
  "TYP-08": 28, "TYP-09": 28, "TYP-10": 17, "TYP-11": 10, "TYP-12": 13, "TYP-13": 15, "TYP-14": 24,
  "TYP-15": 10, "TYP-16": 4, "TYP-17": 4, "TYP-18": 7, "TYP-19": 4, "TYP-20": 4,
}
export const isRide = (type: string) => Number(type.slice(4)) <= 15
/** Rides whose long axis follows the path (coasters, flumes, trains). */
const ELONGATED = new Set(["TYP-01", "TYP-02", "TYP-08", "TYP-09", "TYP-14"])

export type Landmark =
  | "arch" | "mesa" | "dome" | "castle" | "pyramid" | "lighthouse" | "bigtree" | "chalet"
  | "volcano" | "ship" | "pagoda" | "tower" | "longhouse" | "bazaar"
export type TreeKind = "broadleaf" | "conifer" | "palm"
export interface ThemeKit { landmark: Landmark; trees: TreeKind; density: number }

/** Theme kit by zone name (16 themes in the reference data). One landmark per zone, no props. */
export const THEME_KITS: Record<string, ThemeKit> = {
  "Les Abysses": { landmark: "arch", trees: "broadleaf", density: 0.35 },
  "Far West": { landmark: "mesa", trees: "conifer", density: 0.12 },
  "Cité du Futur": { landmark: "dome", trees: "broadleaf", density: 0.2 },
  "Royaume des Petits": { landmark: "castle", trees: "broadleaf", density: 0.4 },
  "Jungle Perdue": { landmark: "pyramid", trees: "palm", density: 0.75 },
  "Vieux Port": { landmark: "lighthouse", trees: "broadleaf", density: 0.25 },
  "Forêt Enchantée": { landmark: "bigtree", trees: "broadleaf", density: 0.7 },
  "Village Alpin": { landmark: "chalet", trees: "conifer", density: 0.55 },
  "Contrées Nordiques": { landmark: "longhouse", trees: "conifer", density: 0.6 },
  "Terres Volcaniques": { landmark: "volcano", trees: "conifer", density: 0.15 },
  "Île aux Pirates": { landmark: "ship", trees: "palm", density: 0.4 },
  "Empire Céleste": { landmark: "pagoda", trees: "broadleaf", density: 0.4 },
  "Cité Médiévale": { landmark: "castle", trees: "broadleaf", density: 0.35 },
  "Désert des Pharaons": { landmark: "pyramid", trees: "palm", density: 0.1 },
  "Grand Bazar": { landmark: "bazaar", trees: "palm", density: 0.2 },
  "Planète Mécanique": { landmark: "tower", trees: "broadleaf", density: 0.15 },
}
const DEFAULT_KIT: ThemeKit = { landmark: "tower", trees: "broadleaf", density: 0.35 }

// ---- Output --------------------------------------------------------------------------------------

export interface ZoneLayout {
  code: string
  name: string
  color: string
  kit: ThemeKit
  /** Soft outline — would replace tchinnin_vtgmnt_themedzone.tchinnin_outline. */
  outline: Vec2[]
  /** Label / landmark anchor, away from paths and water. */
  center: Vec2
}
export interface AssetLayout extends AssetInput {
  ride: boolean
  radius: number
  position: Vec2
  /** Degrees around the vertical axis (local +x → direction). */
  rotation: number
}
export interface ParkLayout {
  park: string
  name: string
  variant: number
  boundary: Vec2[]
  entrance: { gate: Vec2; inward: Vec2; plaza: Vec2[] }
  parking: Vec2[]
  road: Vec2[]
  lake: Vec2[] | null
  paths: { loop: Vec2[]; avenue: Vec2[]; access: Vec2[] }
  zones: ZoneLayout[]
  assets: AssetLayout[]
  /** Assets that could not satisfy every placement constraint (should stay 0). */
  forced: number
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// ---- Generator -----------------------------------------------------------------------------------

export function generateLayout(park: ParkInput, variant = 0): ParkLayout {
  const r = rng(`${park.code}#${variant}`)

  // 1. Site boundary: a rounded, irregular parcel (not a blob, not a polygon) — 11 jittered points on
  //    a superellipse, one of them pulled in (a neighbouring field / road cuts the parcel), then smoothed.
  const W = r.range(820, 940), D = r.range(560, 660)
  const K = 11
  const off = r.range(0, (Math.PI * 2) / K)
  const angles = Array.from({ length: K }, (_, i) => off + (i * Math.PI * 2) / K + r.range(-0.12, 0.12))
  const notchCandidates = angles.map((a, i) => ({ a, i })).filter(({ a }) => Math.abs(Math.sin(a) - 1) > 0.35)
  const notch = r.pick(notchCandidates).i
  const ctrl: Vec2[] = angles.map((a, i) => {
    const c = Math.cos(a), s = Math.sin(a), n = 4
    const rr = Math.pow(Math.pow(Math.abs(c / (W / 2)), n) + Math.pow(Math.abs(s / (D / 2)), n), -1 / n)
    const k = r.range(0.86, 1.06) * (i === notch ? 0.72 : 1)
    return [c * rr * k, s * rr * k]
  })
  const boundary = dedupe(chaikin(ctrl, 2))

  // 2. Entrance on the south side (road side), plaza just inside, car park outside.
  const gx = r.range(-W * 0.15, W * 0.15)
  const gate = boundary.reduce((best, p) => (p[1] - 0.6 * Math.abs(p[0] - gx) > best[1] - 0.6 * Math.abs(best[0] - gx) ? p : best))
  const inward = norm([-gate[0] * 0.15, -1])
  const plazaC = add(gate, scale(inward, 30))
  const plaza: Vec2[] = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2
    return [plazaC[0] + Math.cos(a) * 38, plazaC[1] + Math.sin(a) * 26]
  })
  const pw = 170, pd = 70
  const pc: Vec2 = [gate[0] + r.range(-110, 110), gate[1] + 30 + pd / 2]
  const parking: Vec2[] = [[pc[0] - pw / 2, pc[1] - pd / 2], [pc[0] + pw / 2, pc[1] - pd / 2], [pc[0] + pw / 2, pc[1] + pd / 2], [pc[0] - pw / 2, pc[1] + pd / 2]]
  while (parking.some((p) => pointInPolygon(p, boundary) || distToPolyline(p, boundary, true) < 12)) for (const p of parking) p[1] += 6
  const roadZ = parking[2]![1] + 45
  const roadPh = r.range(0, Math.PI * 2)
  const road: Vec2[] = Array.from({ length: 57 }, (_, i) => {
    const x = -1400 + i * 50
    return [x, roadZ + 30 * Math.sin(x / 420 + roadPh) * smoothstep(0, 500, Math.abs(x - pc[0]))]
  })
  const access: Vec2[] = [gate, [gate[0], parking[0]![1]]]

  // 3. Main walking loop: smooth closed curve at ~55 % of the site, shifted north (entrance side is busy).
  const c0 = add(centroid(boundary), [0, -20])
  const off2 = r.range(0, Math.PI / 4)
  const loopCtrl: Vec2[] = Array.from({ length: 8 }, (_, i) => {
    const a = off2 + (i * Math.PI * 2) / 8 + r.range(-0.15, 0.15)
    const R = rayToPolygon(c0, a, boundary)
    return add(c0, scale([Math.cos(a), Math.sin(a)], R * r.range(0.5, 0.62)))
  })
  const loop = catmullRomClosed(loopCtrl, 24)

  // 4. Lake (most parks): noisy ellipse inside the loop, at least 28 m from the path.
  let lake: Vec2[] | null = null
  if (r.next() < 0.85) {
    const lc = add(c0, [r.range(-60, 60), r.range(-40, 40)])
    const R = Math.min(distToPolyline(lc, loop, true) - 40, 120)
    if (R >= 45) {
      const e = r.range(1, 1.5), rot = r.range(0, Math.PI), n = waves(r, 2.2, 3)
      let pts: Vec2[] = Array.from({ length: 48 }, (_, i) => {
        const a = (i / 48) * Math.PI * 2
        const rad = R * (0.8 + 0.2 * n(Math.cos(a), Math.sin(a)))
        const x = Math.cos(a) * rad * e, z = Math.sin(a) * rad / e
        return add(lc, [x * Math.cos(rot) - z * Math.sin(rot), x * Math.sin(rot) + z * Math.cos(rot)])
      })
      for (let k = 0; k < 12 && pts.some((p) => distToPolyline(p, loop, true) < 28 || !pointInPolygon(p, boundary)); k++)
        pts = pts.map((p) => lerp(lc, p, 0.92))
      lake = pts
    }
  }

  // 5. Avenue: plaza → nearest point of the loop ("main street").
  const junction = nearestOnPolyline(plazaC, loop, true)
  const mid = add(lerp(plazaC, junction.point, 0.5), [r.range(-12, 12), 0])
  const avenue: Vec2[] = [gate, plazaC, mid, junction.point]

  // 6. Zones: one seed per zone along the loop (the avenue junction falls on a border), pushed outwards;
  //    Voronoi cells clipped to the site, then borders bent by a smooth displacement field that fades
  //    to zero at the site boundary (shared borders stay shared: the field depends on position only).
  const acc = arcLengths(loop)
  const L = acc[acc.length - 1]!
  const sj = acc[junction.index]!
  const N = park.zones.length
  const seeds: Vec2[] = park.zones.map((_, i) => {
    const { point, tangent } = pointAtLength(loop, acc, sj + (i + 0.5 + r.range(-0.12, 0.12)) * (L / N))
    let nrm: Vec2 = [tangent[1], -tangent[0]]
    if ((point[0] - c0[0]) * nrm[0] + (point[1] - c0[1]) * nrm[1] < 0) nrm = scale(nrm, -1)
    return add(point, scale(nrm, r.range(25, 55)))
  })
  const fx = waves(r, 240), fz = waves(r, 240)
  const A = 28
  const bend = (p: Vec2): Vec2 => {
    const f = smoothstep(0, 50, distToPolyline(p, boundary, true))
    return f ? add(p, [fx(p[0], p[1]) * A * f, fz(p[0], p[1]) * A * f]) : p
  }
  const zones: ZoneLayout[] = park.zones.map((z, i) => {
    let cell = boundary
    seeds.forEach((s, j) => {
      if (j !== i) cell = clipHalfPlane(cell, lerp(seeds[i]!, s, 0.5), sub(s, seeds[i]!))
    })
    const outline = dedupe(densify(cell, 8).map(bend), 1).map(round1)
    return { code: z.code, name: z.name, color: z.color, kit: THEME_KITS[z.name] ?? DEFAULT_KIT, outline, center: [0, 0] }
  })

  // Obstacles shared by every placement step.
  type Circle = { p: Vec2; r: number }
  const obstacles: Circle[] = [{ p: plazaC, r: 42 }]
  const inLake = (p: Vec2, margin: number) => !!lake && (pointInPolygon(p, lake) || distToPolyline(p, lake, true) < margin)
  const clear = (p: Vec2, rad: number, margin: number) => obstacles.every((o) => dist(o.p, p) >= rad + o.r + margin)

  // Zone anchor (label + landmark): the point farthest from borders, paths and water.
  for (const z of zones) {
    let best: { p: Vec2; s: number } = { p: centroid(z.outline), s: -Infinity }
    const xs = z.outline.map((p) => p[0]), zs = z.outline.map((p) => p[1])
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 8)
      for (let y = Math.min(...zs); y <= Math.max(...zs); y += 8) {
        const p: Vec2 = [x, y]
        if (!pointInPolygon(p, z.outline) || inLake(p, 18) || distToPolyline(p, loop, true) < 24 || distToPolyline(p, avenue) < 24 || !clear(p, 14, 4)) continue
        const s = Math.min(distToPolyline(p, z.outline, true), 70) - 0.15 * Math.max(0, distToPolyline(p, loop, true) - 60) + r.range(0, 4)
        if (s > best.s) best = { p, s }
      }
    z.center = round1(best.p)
    obstacles.push({ p: z.center, r: 16 })
  }

  // 7. Assets: rides close to the loop (biggest first), technical assets along the boundary.
  let forced = 0
  const assets: AssetLayout[] = []
  const place = (a: AssetInput, zone: ZoneLayout) => {
    const ride = isRide(a.type)
    const rad = TYPE_RADIUS[a.type] ?? 6
    const xs = zone.outline.map((p) => p[0]), zs = zone.outline.map((p) => p[1])
    const box = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
    for (const relax of [1, 0.6, 0.3]) {
      let best: { p: Vec2; s: number } | null = null
      for (let t = 0; t < (ride ? 500 : 300); t++) {
        const p: Vec2 = [r.range(box.x0, box.x1), r.range(box.z0, box.z1)]
        if (!pointInPolygon(p, zone.outline)) continue
        const dZone = distToPolyline(p, zone.outline, true)
        const dEdge = distToPolyline(p, boundary, true)
        const dLoop = distToPolyline(p, loop, true)
        if (inLake(p, rad + 5 * relax) || distToPolyline(p, avenue) < rad + 10 * relax || !clear(p, rad, (ride ? 6 : 3) * relax)) continue
        let s: number
        if (ride) {
          if (dZone < rad * 0.8 * relax || dEdge < rad + 10 * relax || dLoop < rad + 9 * relax) continue
          s = -Math.abs(dLoop - (rad + 16)) + r.range(0, 8)
        } else {
          if (dZone < rad || dEdge < rad + 6 || dEdge > 60 / relax || dLoop < rad + 18 * relax) continue
          s = -dEdge + r.range(0, 6)
        }
        if (!best || s > best.s) best = { p, s }
      }
      if (best) return finish(best.p)
    }
    forced++
    return finish(add(zone.center, [r.range(-30, 30), r.range(-30, 30)]))

    function finish(p: Vec2) {
      const ref = ride ? nearestOnPolyline(p, loop, true) : nearestOnPolyline(p, boundary, true)
      const line = ride ? loop : boundary
      const tangent = norm(sub(line[(ref.index + 1) % line.length]!, line[ref.index]!))
      const facing = norm(sub(ref.point, p))
      const dir = !ride || ELONGATED.has(a.type) ? tangent : facing
      const rotation = ((Math.atan2(-dir[1], dir[0]) * 180) / Math.PI + 360) % 360
      obstacles.push({ p, r: rad })
      assets.push({ ...a, ride, radius: rad, position: round1(p), rotation: Math.round(rotation * 10) / 10 })
    }
  }
  const order = [...park.assets].sort((a, b) => Number(isRide(b.type)) - Number(isRide(a.type)) || (TYPE_RADIUS[b.type] ?? 0) - (TYPE_RADIUS[a.type] ?? 0))
  for (const a of order) place(a, zones.find((z) => z.code === a.zone) ?? zones[0]!)

  return {
    park: park.code, name: park.name, variant,
    boundary: boundary.map(round1),
    entrance: { gate: round1(gate), inward, plaza: plaza.map(round1) },
    parking: parking.map(round1), road: road.map(round1),
    lake: lake?.map(round1) ?? null,
    paths: { loop: loop.map(round1), avenue: avenue.map(round1), access: access.map(round1) },
    zones,
    assets: park.assets.map((a) => assets.find((x) => x.code === a.code)!),
    forced,
  }
}

export type { Rng, Vec2 }
