/**
 * Loft (« lissage » de sections) : relie des sections fermées de même nombre de points par des quads et
 * ferme les extrémités. Orientation des faces corrigée automatiquement (matériaux simple face).
 * Pour obtenir une arête vive, dupliquer le point concerné dans chaque section.
 * Candidat au kit partagé (src/core/geom.ts).
 */
import * as THREE from "three"

/** Base 2D du plan moyen d'une section (normale de Newell). */
function sectionBasis(pts: THREE.Vector3[]) {
  const n = new THREE.Vector3()
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!
    n.x += (a.y - b.y) * (a.z + b.z)
    n.y += (a.z - b.z) * (a.x + b.x)
    n.z += (a.x - b.x) * (a.y + b.y)
  }
  n.normalize()
  const ref = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const u = new THREE.Vector3().crossVectors(ref, n).normalize()
  const v = new THREE.Vector3().crossVectors(n, u)
  return { n, u, v }
}

function dedupe(pts: THREE.Vector3[]): THREE.Vector3[] {
  const out: THREE.Vector3[] = []
  for (const p of pts) if (!out.length || out[out.length - 1]!.distanceTo(p) > 1e-5) out.push(p)
  while (out.length > 2 && out[0]!.distanceTo(out[out.length - 1]!) < 1e-5) out.pop()
  return out
}

export function loft(sections: THREE.Vector3[][], { caps = true } = {}): THREE.BufferGeometry {
  const n = sections[0]!.length
  const pos: number[] = []
  const idx: number[] = []
  for (const s of sections) for (const p of s) pos.push(p.x, p.y, p.z)
  const side: number[] = []
  for (let i = 0; i < sections.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const a = i * n + j, b = i * n + ((j + 1) % n), c = (i + 1) * n + j, d = (i + 1) * n + ((j + 1) % n)
      side.push(a, c, b, b, c, d)
    }
  // Orientation des flancs : la face la plus éloignée du centre de sa section doit regarder vers l'extérieur.
  const mid = Math.floor((sections.length - 1) / 2)
  const centroid = sections[mid]!.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / n)
  const P = (k: number) => new THREE.Vector3(pos[k * 3]!, pos[k * 3 + 1]!, pos[k * 3 + 2]!)
  let best = -1, flip = false
  for (let j = 0; j < n; j++) {
    const t = (mid * n + j) * 6
    const a = P(side[t]!), b = P(side[t + 1]!), c = P(side[t + 2]!)
    const nrm = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a))
    if (nrm.lengthSq() < 1e-12) continue
    const ctr = a.clone().add(b).add(c).multiplyScalar(1 / 3)
    const d = ctr.distanceTo(centroid)
    if (d > best) {
      best = d
      flip = nrm.dot(ctr.clone().sub(centroid)) < 0
    }
  }
  for (let t = 0; t < side.length; t += 3) idx.push(side[t]!, flip ? side[t + 2]! : side[t + 1]!, flip ? side[t + 1]! : side[t + 2]!)

  if (caps) {
    const first = sections[0]!, last = sections[sections.length - 1]!
    const cFirst = first.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / n)
    const cLast = last.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / n)
    for (const [sec, out] of [[first, cFirst.clone().sub(cLast)], [last, cLast.clone().sub(cFirst)]] as const) {
      const pts = dedupe(sec)
      const { n: nrm, u, v } = sectionBasis(pts)
      const contour = pts.map((p) => new THREE.Vector2(p.dot(u), p.dot(v)))
      const tris = THREE.ShapeUtils.triangulateShape(contour, [])
      const base = pos.length / 3
      for (const p of pts) pos.push(p.x, p.y, p.z)
      for (const [a, b, c] of tris) {
        const pa = pts[a!]!, pb = pts[b!]!, pc = pts[c!]!
        const fn = new THREE.Vector3().crossVectors(pb.clone().sub(pa), pc.clone().sub(pa))
        if (fn.dot(out) >= 0) idx.push(base + a!, base + b!, base + c!)
        else idx.push(base + a!, base + c!, base + b!)
      }
      void nrm
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Section rectangulaire (4 coins dupliqués → arêtes vives) dans le plan (u, v) centrée en c. */
export function rectSection(c: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, hu: number, hv: number): THREE.Vector3[] {
  const pts: THREE.Vector3[] = []
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const p = c.clone().addScaledVector(u, a * hu).addScaledVector(v, b * hv)
    pts.push(p, p.clone())
  }
  return pts
}
