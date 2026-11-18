/** Primitives géométriques (three.js) : profils balayés le long de la voie, boîtes biseautées, repères. */
import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import type { Track, TrackSample } from "./track.ts"

/** Matrice monde d'un repère (avant = +x local, haut = +y local, droite = +z local). */
export function frameMatrix(f: { p: THREE.Vector3; t: THREE.Vector3; u: THREE.Vector3; r: THREE.Vector3 }): THREE.Matrix4 {
  return new THREE.Matrix4().makeBasis(f.t, f.u, f.r).setPosition(f.p)
}

/** Repère rigide simple (pour le train en gare). */
export interface Frame {
  p: THREE.Vector3
  t: THREE.Vector3
  u: THREE.Vector3
  r: THREE.Vector3
}

export function offsetFrame(f: Frame, fwd: number, up: number, side: number): Frame {
  return {
    p: f.p.clone().addScaledVector(f.t, fwd).addScaledVector(f.u, up).addScaledVector(f.r, side),
    t: f.t.clone(),
    u: f.u.clone(),
    r: f.r.clone(),
  }
}

/** Applique une matrice et ne garde que position + normale (pas d'UV : aucun textures). */
export function place(geo: THREE.BufferGeometry, m: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone()
  for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name)
  if (!g.getAttribute("normal")) g.computeVertexNormals()
  g.applyMatrix4(m)
  return g
}

/** Matrice locale : translation (fwd, up, side) + rotation Euler (rad) + échelle. */
export function local(fwd = 0, up = 0, side = 0, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(fwd, up, side), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))
}

export const box = (lx: number, ly: number, lz: number, radius = 0.03) =>
  radius > 0 ? new RoundedBoxGeometry(lx, ly, lz, 1, Math.min(radius, lx / 2.01, ly / 2.01, lz / 2.01)) : new THREE.BoxGeometry(lx, ly, lz)

/** Cylindre dont l'axe est le côté (+z local) — roues porteuses / anti-soulèvement. */
export const cylSide = (radius: number, width: number, seg = 16) => new THREE.CylinderGeometry(radius, radius, width, seg).rotateX(Math.PI / 2)
/** Cylindre dont l'axe est l'avant (+x local). */
export const cylFwd = (radius: number, length: number, seg = 12) => new THREE.CylinderGeometry(radius, radius, length, seg).rotateZ(Math.PI / 2)
/** Cylindre vertical (axe +y local). */
export const cylUp = (radius: number, height: number, seg = 12) => new THREE.CylinderGeometry(radius, radius, height, seg)

/** Cylindre entre deux points monde. */
export function cylBetween(a: THREE.Vector3, b: THREE.Vector3, radius: number, seg = 10): THREE.BufferGeometry {
  const len = a.distanceTo(b)
  const g = new THREE.CylinderGeometry(radius, radius, len, seg)
  const dir = b.clone().sub(a).normalize()
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
  const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1))
  return place(g, m)
}

/** Tube le long d'une polyligne monde (câbles). */
export function tubeThrough(points: THREE.Vector3[], radius: number, tubular = 64, radial = 8): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, "centripetal")
  return place(new THREE.TubeGeometry(curve, tubular, radius, radial, false), new THREE.Matrix4())
}

/**
 * Balaye un profil fermé (en coordonnées (côté, haut) du repère de voie) entre s0 et s1.
 * `profile` : points 2D dans l'ordre trigonométrique ; sommets dupliqués pour des normales lisses par anneau.
 */
export function sweep(track: Track, s0: number, s1: number, profile: [number, number][], step = 0.75, closed = false): THREE.BufferGeometry {
  const len = closed ? track.length : s1 - s0
  const rings = Math.max(2, Math.round(len / step) + (closed ? 0 : 1))
  const ds = len / (closed ? rings : rings - 1)
  const k = profile.length
  // normales 2D du profil (moyenne des arêtes adjacentes)
  const n2 = profile.map((_, i) => {
    const a = profile[(i - 1 + k) % k]!, b = profile[(i + 1) % k]!
    const ex = b[0] - a[0], ey = b[1] - a[1]
    const l = Math.hypot(ex, ey) || 1
    return [ey / l, -ex / l] as [number, number]
  })
  const pos: number[] = [], nor: number[] = [], idx: number[] = []
  for (let i = 0; i < rings; i++) {
    const f: TrackSample = track.at(s0 + i * ds)
    for (let j = 0; j < k; j++) {
      const [x, y] = profile[j]!
      const [nx, ny] = n2[j]!
      const p = f.p.clone().addScaledVector(f.r, x).addScaledVector(f.u, y)
      const n = f.r.clone().multiplyScalar(nx).addScaledVector(f.u, ny).normalize()
      pos.push(p.x, p.y, p.z)
      nor.push(n.x, n.y, n.z)
    }
  }
  const ringCount = closed ? rings : rings - 1
  for (let i = 0; i < ringCount; i++) {
    const a = i * k, b = ((i + 1) % rings) * k
    for (let j = 0; j < k; j++) {
      const j1 = (j + 1) % k
      idx.push(a + j, b + j, a + j1, a + j1, b + j, b + j1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3))
  g.setIndex(idx)
  return g.toNonIndexed()
}

/** Profil circulaire (côté, haut) centré en (cx, cy). */
export function circleProfile(cx: number, cy: number, r: number, seg = 8): [number, number][] {
  return Array.from({ length: seg }, (_, i) => {
    const a = (i / seg) * Math.PI * 2
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as [number, number]
  })
}

export function triangleCount(geos: THREE.BufferGeometry[]): number {
  return geos.reduce((n, g) => n + (g.index ? g.index.count : g.getAttribute("position").count) / 3, 0)
}
