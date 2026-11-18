/* Adapted from 3d-models/preview/park-scene.ts — keep in sync (palette, silhouettes, landmarks). */
/**
 * Builds the low-poly three.js scene of a park map from a generated layout (prototype).
 * Flat-shaded, few materials, no textures. Plan (x, z) → world (x, y up, z).
 */
import * as THREE from "three"
import type { Decor } from "./decor"
import type { Vec2 } from "./geo2d"
import type { Landmark, ParkPlan as ParkLayout, TreeKind } from "./types"

// ---- Palette (daylight, muted — sits on the Vertigo dark UI; data colours stay the only vivid ones) ----
export const PALETTE = {
  background: "#0C0B11",
  grass: "#7E9A66",
  fields: ["#3F4A37", "#46503A", "#4B4C3A", "#3C4636", "#434D3B", "#4A5240"],
  woodFloor: "#33402F",
  earth: "#5B4E44",
  path: "#E6DECF",
  plaza: "#EDE6D8",
  water: "#5E77B8",
  shore: "#D8CDB4",
  parking: "#45434F",
  road: "#3B3947",
  white: "#EEEBF5",
  steel: "#B7B1C9",
  dark: "#4A4658",
  infra: "#9893A8",
  stone: "#C9B48E",
  rock: "#7D7686",
  terracotta: "#B9764E",
  leaf: ["#5E8C4C", "#6E9A55", "#4F7E46", "#7AA35C"],
  conifer: ["#3F6E50", "#4A7A57", "#36624A"],
  palm: ["#6FA35A", "#5C9450"],
  trunk: "#6B5446",
}

const Y = { field: 0, road: 0.15, parking: 0.2, zone: 2.4, lake: 2.5, shore: 2.46, path: 2.56, plaza: 2.6 }

const matCache = new Map<string, THREE.MeshStandardMaterial>()
export function mat(color: string, opts: { emissive?: boolean } = {}) {
  const key = color + (opts.emissive ? "e" : "")
  let m = matCache.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1, metalness: 0 })
    matCache.set(key, m)
  }
  return m
}

const shapeOf = (poly: Vec2[]) => new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)))

/** Polygon slab from y0 to y0 + h. */
function slab(poly: Vec2[], y0: number, h: number, material: THREE.Material | THREE.Material[]) {
  const g = h > 0 ? new THREE.ExtrudeGeometry(shapeOf(poly), { depth: h, bevelEnabled: false, curveSegments: 1 }) : new THREE.ShapeGeometry(shapeOf(poly))
  g.rotateX(-Math.PI / 2)
  g.translate(0, y0, 0)
  const m = new THREE.Mesh(g, material)
  m.receiveShadow = true
  return m
}

/** Flat ribbon along a polyline. */
function ribbon(line: Vec2[], width: number, y: number, color: string, closed = false) {
  const pos: number[] = []
  const idx: number[] = []
  const n = line.length
  for (let i = 0; i < n; i++) {
    const prev = line[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]!
    const next = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!
    const dx = next[0] - prev[0], dz = next[1] - prev[1]
    const l = Math.hypot(dx, dz) || 1
    const nx = -dz / l, nz = dx / l
    const p = line[i]!
    pos.push(p[0] + (nx * width) / 2, y, p[1] + (nz * width) / 2, p[0] - (nx * width) / 2, y, p[1] - (nz * width) / 2)
  }
  const segs = closed ? n : n - 1
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = ((i + 1) % n) * 2
    idx.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // Ribbons are built in world XZ: make sure they face up.
  const nrm = g.getAttribute("normal")
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0)
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide }))
  m.receiveShadow = true
  return m
}

/** Polygon grown/shrunk around its centroid (approximation, good enough for a shore ring). */
const grow = (poly: Vec2[], d: number): Vec2[] => {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cz = poly.reduce((s, p) => s + p[1], 0) / poly.length
  return poly.map(([x, z]) => {
    const l = Math.hypot(x - cx, z - cz) || 1
    return [x + ((x - cx) / l) * d, z + ((z - cz) / l) * d]
  })
}

export function zoneGroundColor(zoneColor: string) {
  // Keep the zone hue, tame saturation, lift lightness: distinct tints that never compete with the data colours.
  const hsl = { h: 0, s: 0, l: 0 }
  new THREE.Color(zoneColor).getHSL(hsl)
  return new THREE.Color().setHSL(hsl.h, Math.min(0.42, hsl.s * 0.7), 0.52).lerp(new THREE.Color(PALETTE.grass), 0.2)
}

// ---- Primitive helpers (local frame: +x = rotation direction, y up) -----------------------------

const mesh = (g: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(g, mat(color))
  m.position.set(x, y, z)
  m.castShadow = true
  m.receiveShadow = true
  return m
}
const box = (w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z)
const cyl = (rt: number, rb: number, h: number, color: string, x = 0, y = 0, z = 0, seg = 8) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y + h / 2, z)
const cone = (r: number, h: number, color: string, x = 0, y = 0, z = 0, seg = 6) => mesh(new THREE.ConeGeometry(r, h, seg), color, x, y + h / 2, z)
const tube = (pts: THREE.Vector3[], r: number, color: string, closed = true, seg = 80) =>
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, 4, closed), color)
const roof = (w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0) => {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)])
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false })
  g.translate(0, 0, -d / 2)
  return mesh(g, color, x, y, z)
}
const ovalPath = (a: number, b: number, height: (t: number) => number, n = 40, wobble = 0) =>
  Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2
    return new THREE.Vector3(Math.cos(t) * a, height(t), Math.sin(t) * b + Math.sin(t * 3) * wobble)
  })
const supports = (pts: THREE.Vector3[], every: number, color: string) => {
  const g = new THREE.Group()
  pts.forEach((p, i) => {
    if (i % every === 0 && p.y > 3) g.add(box(0.8, p.y, 0.8, color, p.x, 0, p.z))
  })
  return g
}

// ---- Ride silhouettes (one per asset type) ------------------------------------------------------

export function buildAsset(type: string, accent: string): THREE.Group {
  const g = new THREE.Group()
  const P = PALETTE
  switch (type) {
    case "TYP-01": { // looping coaster
      const pts = ovalPath(38, 13, (t) => 3 + 26 * Math.max(0, Math.cos(t - Math.PI)) ** 2 + 6 * Math.max(0, Math.sin(2 * t)), 48)
      g.add(tube(pts, 1.1, accent), supports(pts, 2, P.steel))
      const loop = mesh(new THREE.TorusGeometry(9, 1.1, 4, 18), accent, 14, 11, 13)
      g.add(loop, box(1, 2, 1, P.steel, 14, 0, 13))
      g.add(box(14, 4, 7, P.white, -6, 0, -13))
      break
    }
    case "TYP-02": { // family coaster
      const pts = ovalPath(26, 11, (t) => 3 + 10 * Math.max(0, Math.cos(t - Math.PI)) + 3 * Math.sin(3 * t) ** 2, 40, 2)
      g.add(tube(pts, 0.9, accent), supports(pts, 2, P.steel), box(10, 3.5, 6, P.white, 0, 0, -11))
      break
    }
    case "TYP-03": // drop tower
      g.add(cyl(6, 7, 2, P.dark), box(4, 56, 4, P.white), cyl(5.5, 5.5, 3, accent, 0, 18), cone(3.2, 4, accent, 0, 56, 0, 4))
      break
    case "TYP-04": // swing ride
      g.add(cyl(7, 7, 1.2, P.dark), cyl(1.2, 1.4, 16, P.white), cone(9, 4, accent, 0, 15), mesh(new THREE.TorusGeometry(9, 0.5, 4, 16).rotateX(Math.PI / 2), P.steel, 0, 9, 0))
      break
    case "TYP-05": { // ferris wheel
      const w = mesh(new THREE.TorusGeometry(14, 0.9, 4, 20), P.white, 0, 18, 0)
      w.rotation.y = Math.PI / 2
      g.add(w, cyl(1.5, 1.5, 3, accent, 0, 16.5, 0, 6))
      for (const s of [-1, 1]) {
        const leg = box(1.2, 19, 1.2, P.steel, 0, 0, s * 5)
        leg.rotation.x = s * 0.25
        g.add(leg)
      }
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2
        g.add(box(2.2, 2.2, 2.2, accent, 0, 18 + Math.sin(a) * 14 - 1.1, Math.cos(a) * 14))
      }
      g.add(box(8, 2, 10, P.dark))
      break
    }
    case "TYP-06": // carousel
      g.add(cyl(8.5, 8.5, 1, P.dark, 0, 0, 0, 8), cyl(7.5, 7.5, 4, P.white, 0, 1, 0, 8), cone(9.5, 5, accent, 0, 5, 0, 8))
      break
    case "TYP-07": { // pirate ship
      for (const x of [-5, 5]) {
        const leg = box(1, 14, 1, P.steel, x, 0, 0)
        g.add(leg)
      }
      g.add(box(12, 1, 1, P.steel, 0, 13.5, 0), box(16, 3.5, 5, P.terracotta, 0, 4, 0), box(0.6, 7, 0.6, P.white, 0, 7.5, 0))
      break
    }
    case "TYP-08": { // log flume
      const pts = ovalPath(24, 10, (t) => 1 + 13 * Math.max(0, Math.cos(t)) ** 3, 40, 2)
      g.add(tube(pts, 1.8, P.water), supports(pts, 2, P.steel), box(8, 3, 5, P.terracotta, -10, 0, -10))
      break
    }
    case "TYP-09": { // river rapids
      const pts = ovalPath(24, 12, () => 1, 40, 4)
      g.add(tube(pts, 2.6, P.water), box(8, 3, 6, P.white, 14, 0, -12), cone(3, 4, accent, 14, 3, -12, 4))
      break
    }
    case "TYP-10": // dark ride
      g.add(box(26, 9, 16, P.dark), roof(27, 5, 17, accent, 0, 9, 0))
      break
    case "TYP-11": // teacups
      g.add(cyl(8, 8, 1, P.white, 0, 0, 0, 10))
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2
        g.add(cyl(1.8, 1.3, 1.8, accent, Math.cos(a) * 5, 1, Math.sin(a) * 5, 7))
      }
      break
    case "TYP-12": // bumper cars pavilion
      g.add(box(22, 1, 16, P.dark))
      for (const [x, z] of [[-10, -7], [10, -7], [-10, 7], [10, 7]] as const) g.add(box(0.8, 6, 0.8, P.steel, x, 1, z))
      g.add(box(24, 1.2, 18, accent, 0, 7, 0))
      break
    case "TYP-13": // simulator
      g.add(box(22, 9, 18, P.white), mesh(new THREE.SphereGeometry(7, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), accent, 0, 9, 0))
      break
    case "TYP-14": { // kiddie train
      const pts = ovalPath(22, 10, () => 0.5, 40, 3)
      g.add(tube(pts, 0.5, P.dark), box(8, 3, 5, P.white, 0, 0, -12), roof(9, 2.5, 6, accent, 0, 3, -12))
      break
    }
    case "TYP-15": { // kamikaze
      for (const z of [-3, 3]) {
        const leg = box(1.2, 22, 1.2, P.steel, 0, 0, z)
        g.add(leg)
      }
      const arm = box(1.6, 28, 1.6, accent, 0, 7, 0)
      arm.rotation.z = 0.5
      g.add(arm, box(10, 1, 9, P.dark))
      break
    }
    // Technical assets: small neutral blocks.
    case "TYP-16": g.add(box(5, 3, 4, P.infra)); break
    case "TYP-17": g.add(box(6, 3, 3, P.infra), cyl(0.5, 0.5, 2, P.dark, 2, 3, 0, 5)); break
    case "TYP-18": g.add(cyl(3, 3, 4, P.infra, -3.2, 0, 0, 8), cyl(3, 3, 4, P.infra, 3.2, 0, 0, 8)); break
    case "TYP-19": g.add(box(6, 2.5, 3, P.steel), cyl(1, 1, 0.3, P.dark, 1.5, 2.5, 0, 8)); break
    default: g.add(box(4, 2.5, 4, P.infra), cyl(0.8, 0.8, 1.5, P.dark, 0, 2.5, 0, 6))
  }
  return g
}

// ---- Theme landmarks (one per zone) -------------------------------------------------------------

export function buildLandmark(kind: Landmark, accent: string): THREE.Group {
  const g = new THREE.Group()
  const P = PALETTE
  switch (kind) {
    case "arch": {
      const a = mesh(new THREE.TorusGeometry(10, 3, 4, 8, Math.PI), P.rock)
      g.add(a, cone(5, 9, P.rock, -13, 0, 4, 5), cone(4, 6, P.rock, 12, 0, -5, 5))
      break
    }
    case "mesa": g.add(cyl(10, 15, 14, P.terracotta, 0, 0, 0, 6), cyl(5, 7, 9, P.terracotta, 16, 0, 6, 5)); break
    case "dome": g.add(cyl(13, 13, 3, P.white, 0, 0, 0, 10), mesh(new THREE.SphereGeometry(12, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), P.white, 0, 3, 0), cone(1.5, 16, accent, 0, 14, 0, 4)); break
    case "castle":
      g.add(box(18, 12, 14, P.white))
      for (const [x, z] of [[-9, -7], [9, -7], [-9, 7], [9, 7]] as const) g.add(cyl(3, 3, 17, P.white, x, 0, z, 6), cone(3.8, 7, accent, x, 17, z, 6))
      g.add(cyl(3.5, 3.5, 24, P.white, 0, 0, 0, 6), cone(4.5, 9, accent, 0, 24, 0, 6))
      break
    case "pyramid": g.add(cone(18, 20, P.stone, 0, 0, 0, 4)); break
    case "lighthouse": g.add(cyl(4, 5, 4, P.rock, 0, 0, 0, 6), cyl(2.4, 3.2, 22, P.white, 0, 4, 0, 8), cyl(2.6, 2.6, 3, "#D9554C", 0, 14, 0, 8), cone(3, 4, "#D9554C", 0, 26, 0, 8)); break
    case "bigtree": g.add(cyl(2, 3, 12, P.trunk, 0, 0, 0, 6), mesh(new THREE.IcosahedronGeometry(13, 0), "#4E8A5A", 0, 22, 0)); break
    case "chalet": g.add(cone(26, 34, P.rock, 0, 0, -10, 6), cone(10, 12, P.white, 0, 22, -10, 6), box(12, 6, 9, P.terracotta, 6, 0, 12), roof(14, 5, 11, P.dark, 6, 6, 12)); break
    case "volcano": g.add(cyl(7, 24, 20, "#5B4A4A", 0, 0, 0, 7), cyl(6.5, 6.5, 0.4, "#E0623E", 0, 20, 0, 7)); break
    case "ship": g.add(box(26, 5, 8, P.terracotta, 0, 0, 0), cyl(0.8, 0.8, 22, P.trunk, 0, 5, 0, 5), box(0.5, 11, 12, P.white, 0, 11, 0)); break
    case "pagoda":
      for (let i = 0; i < 4; i++) g.add(box(14 - i * 3, 4, 14 - i * 3, P.white, 0, i * 6, 0), box(18 - i * 3, 1.2, 18 - i * 3, accent, 0, i * 6 + 4, 0))
      break
    case "tower": g.add(cyl(3, 5, 36, P.steel, 0, 0, 0, 6), mesh(new THREE.TorusGeometry(7, 1, 4, 12).rotateX(Math.PI / 2), accent, 0, 26, 0), mesh(new THREE.IcosahedronGeometry(4, 0), accent, 0, 38, 0)); break
    case "longhouse": g.add(box(28, 6, 10, P.trunk), roof(12, 7, 30, P.dark, 0, 6, 0)); break
    case "bazaar": g.add(box(18, 9, 14, P.stone), mesh(new THREE.SphereGeometry(6, 8, 6), accent, 0, 12, 0), cone(1.5, 6, accent, 0, 16, 0, 5)); break
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true
  })
  return g
}

// ---- Trees (instanced) --------------------------------------------------------------------------

function treeLayer(trees: Decor["trees"], kind: TreeKind): THREE.Object3D[] {
  const list = trees.filter((t) => t.kind === kind)
  if (!list.length) return []
  const crownGeo =
    kind === "conifer" ? new THREE.ConeGeometry(3.6, 11, 6).translate(0, 7.5, 0)
    : kind === "palm" ? new THREE.ConeGeometry(5, 2.2, 5).translate(0, 9.5, 0)
    : new THREE.IcosahedronGeometry(4.2, 0).translate(0, 7, 0)
  const trunkGeo = new THREE.CylinderGeometry(0.45, 0.6, kind === "palm" ? 9 : 4, 3, 1, true).translate(0, kind === "palm" ? 4.5 : 2, 0)
  const crown = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1 }), list.length)
  const trunk = new THREE.InstancedMesh(trunkGeo, mat(PALETTE.trunk), list.length)
  const tones = kind === "conifer" ? PALETTE.conifer : kind === "palm" ? PALETTE.palm : PALETTE.leaf
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3()
  list.forEach((t, i) => {
    p.set(t.p[0], t.inPark ? Y.zone : 0, t.p[1])
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.tone * Math.PI * 2)
    s.setScalar(t.size)
    m.compose(p, q, s)
    crown.setMatrixAt(i, m)
    trunk.setMatrixAt(i, m)
    crown.setColorAt(i, new THREE.Color(tones[Math.floor(t.tone * tones.length) % tones.length]!))
  })
  crown.castShadow = trunk.castShadow = true
  crown.receiveShadow = true
  return [crown, trunk]
}

// ---- Scene ---------------------------------------------------------------------------------------

export interface ParkScene {
  root: THREE.Group
  /** Zone ground meshes, by zone code (for hover / selection). */
  zoneMeshes: Map<string, THREE.Mesh>
  /** Top of each asset silhouette (pin anchor), by asset code. */
  assetTops: Map<string, THREE.Vector3>
  triangles: number
}

/** `background`: colour the countryside fades into (the scene panel background of the current theme). */
export function buildParkScene(layout: ParkLayout, decor: Decor, background: string = PALETTE.background): ParkScene {
  const root = new THREE.Group()
  const P = PALETTE

  // Countryside fields (one merged mesh with vertex colours).
  {
    const pos: number[] = [], col: number[] = []
    const c = new THREE.Color()
    const bg = new THREE.Color(background)
    for (const f of decor.fields) {
      c.set(f.wood ? P.woodFloor : P.fields[Math.floor(f.tone * P.fields.length)]!)
      const [a, b, d, e] = f.poly as [Vec2, Vec2, Vec2, Vec2]
      for (const v of [a, d, b, a, e, d]) {
        // Fade to the background with the distance to the park centre.
        const k = Math.min(1, Math.max(0, (Math.hypot(v[0], v[1] * 1.3) - 650) / 900))
        const cv = c.clone().lerp(bg, k)
        pos.push(v[0], Y.field, v[1])
        col.push(cv.r, cv.g, cv.b)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    const nrm = g.getAttribute("normal")
    for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0)
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }))
    m.receiveShadow = true
    root.add(m)
  }
  root.add(ribbon(layout.road, 9, Y.road, P.road))
  root.add(slab(layout.parking, Y.parking, 0, mat(P.parking)))
  root.add(ribbon(layout.paths.access, 8, Y.parking + 0.05, P.path))
  // Parking bays: a few light stripes, no cars.
  {
    const [p0, p1, , p3] = layout.parking as [Vec2, Vec2, Vec2, Vec2]
    for (let k = 1; k < 4; k++) {
      const z = p0[1] + ((p3[1] - p0[1]) * k) / 4
      root.add(ribbon([[p0[0] + 10, z], [p1[0] - 10, z]], 1.2, Y.parking + 0.04, "#77748A"))
    }
  }

  // Park base (earth sides) + zones.
  root.add(slab(layout.boundary, 0, Y.zone - 0.3, mat(P.earth)))
  const zoneMeshes = new Map<string, THREE.Mesh>()
  for (const z of layout.zones) {
    const m = slab(z.outline, Y.zone - 0.3, 0.3, new THREE.MeshStandardMaterial({ color: zoneGroundColor(z.color), roughness: 1, flatShading: true }))
    m.userData.zone = z.code
    zoneMeshes.set(z.code, m)
    root.add(m)
  }

  // Lake, paths, plaza.
  if (layout.lake) {
    root.add(slab(grow(layout.lake, 4), Y.shore, 0, mat(P.shore)))
    root.add(slab(layout.lake, Y.lake, 0, new THREE.MeshStandardMaterial({ color: P.water, roughness: 0.35, metalness: 0.1 })))
  }
  root.add(ribbon(layout.paths.loop, 9, Y.path, P.path, true))
  root.add(ribbon(layout.paths.avenue, 13, Y.path, P.path))
  root.add(slab(layout.entrance.plaza, Y.plaza, 0, mat(P.plaza)))
  // Entrance gate: two pylons and a lintel across the avenue.
  {
    const g = new THREE.Group()
    const { gate, inward } = layout.entrance
    g.add(box(2.5, 10, 2.5, P.white, -9, 0, 0), box(2.5, 10, 2.5, P.white, 9, 0, 0), box(21, 2.5, 3, "#A592FF", 0, 10, 0))
    g.position.set(gate[0] + inward[0] * 6, Y.zone, gate[1] + inward[1] * 6)
    g.rotation.y = Math.atan2(inward[0], inward[1])
    root.add(g)
  }

  // Landmarks and assets.
  for (const z of layout.zones) {
    const lm = buildLandmark(z.kit.landmark, z.color)
    lm.position.set(z.center[0], Y.zone, z.center[1])
    lm.rotation.y = (z.center[0] * 0.013) % (Math.PI * 2)
    root.add(lm)
  }
  const assetTops = new Map<string, THREE.Vector3>()
  const zoneColor = new Map(layout.zones.map((z) => [z.code, z.color]))
  for (const a of layout.assets) {
    const accent = new THREE.Color(zoneColor.get(a.zone) ?? "#A592FF").offsetHSL(0, 0.05, 0.12).getStyle()
    const g = buildAsset(a.type, accent)
    g.position.set(a.position[0], Y.zone, a.position[1])
    g.rotation.y = (a.rotation * Math.PI) / 180
    g.userData.asset = a.code
    root.add(g)
    const bb = new THREE.Box3().setFromObject(g)
    assetTops.set(a.code, new THREE.Vector3(a.position[0], bb.max.y + (a.ride ? 3 : 2), a.position[1]))
  }

  for (const kind of ["broadleaf", "conifer", "palm"] as const) for (const o of treeLayer(decor.trees, kind)) root.add(o)

  let triangles = 0
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const g = o.geometry as THREE.BufferGeometry
      const n = g.index ? g.index.count / 3 : g.getAttribute("position").count / 3
      triangles += n * (o instanceof THREE.InstancedMesh ? o.count : 1)
    }
  })
  return { root, zoneMeshes, assetTops, triangles }
}
