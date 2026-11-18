/**
 * Conversion de la scène (géométries three.js en coordonnées monde) vers un document glTF
 * gltf-transform. Chaque groupe devient un nœud sans mesh (pivot = centre de sa boîte englobante,
 * extras = métadonnées) avec un nœud enfant `geo_<NOM>` qui porte le mesh (une primitive par matériau).
 */
import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { Document, type Material, type Node, type Scene } from "@gltf-transform/core"
import { MATERIALS, type MatKey } from "./materials.ts"

export interface Item {
  geo: THREE.BufferGeometry
  mat: MatKey
}

export interface GroupSpec {
  name: string
  items: Item[]
  extras?: Record<string, unknown>
}

export interface CameraSpec {
  name: string
  position: [number, number, number]
  target: [number, number, number]
}

export function bboxCenter(items: Item[]): THREE.Vector3 {
  const box = new THREE.Box3()
  for (const it of items) {
    it.geo.computeBoundingBox()
    box.union(it.geo.boundingBox!)
  }
  return box.getCenter(new THREE.Vector3())
}

const round = (v: number) => Math.round(v * 1000) / 1000

function srgbToLinear(hex: string): [number, number, number, number] {
  const c = new THREE.Color(hex) // three convertit l'hexadécimal sRGB en linéaire
  return [c.r, c.g, c.b, 1]
}

export class GltfBuilder {
  readonly doc = new Document()
  readonly scene: Scene
  private readonly buffer = this.doc.createBuffer()
  private readonly materials = new Map<MatKey, Material>()

  constructor(rootName: string) {
    this.scene = this.doc.createScene(rootName)
    this.doc.getRoot().getAsset().generator = "VertigoPark build-grand-huit-looping"
  }

  private material(key: MatKey): Material {
    let m = this.materials.get(key)
    if (!m) {
      const d = MATERIALS[key]
      m = this.doc.createMaterial(`M_${key}`).setBaseColorFactor(srgbToLinear(d.color)).setMetallicFactor(d.metallic).setRoughnessFactor(d.roughness)
      this.materials.set(key, m)
    }
    return m
  }

  group(name: string, parent?: Node): Node {
    const n = this.doc.createNode(name)
    if (parent) parent.addChild(n)
    else this.scene.addChild(n)
    return n
  }

  /** Ajoute un groupe (pièce ou structure) sous `parent`. Retourne le nœud et son pivot monde. */
  add(spec: GroupSpec, parent: Node): { node: Node; center: THREE.Vector3; triangles: number } {
    const center = bboxCenter(spec.items)
    const byMat = new Map<MatKey, THREE.BufferGeometry[]>()
    for (const it of spec.items) {
      const g = it.geo.index ? it.geo.toNonIndexed() : it.geo
      for (const a of Object.keys(g.attributes)) if (a !== "position" && a !== "normal") g.deleteAttribute(a)
      const list = byMat.get(it.mat) ?? []
      list.push(g)
      byMat.set(it.mat, list)
    }
    const mesh = this.doc.createMesh(`mesh_${spec.name}`)
    let triangles = 0
    for (const [key, geos] of byMat) {
      const merged = mergeGeometries(geos, false)
      if (!merged) throw new Error(`Fusion impossible pour ${spec.name}/${key}`)
      merged.translate(-center.x, -center.y, -center.z)
      const pos = merged.getAttribute("position").array as Float32Array
      const nor = merged.getAttribute("normal").array as Float32Array
      const count = pos.length / 3
      triangles += count / 3
      const indices = count > 65535 ? new Uint32Array(count) : new Uint16Array(count)
      for (let i = 0; i < count; i++) indices[i] = i
      const prim = this.doc
        .createPrimitive()
        .setAttribute("POSITION", this.doc.createAccessor().setType("VEC3").setArray(new Float32Array(pos)).setBuffer(this.buffer))
        .setAttribute("NORMAL", this.doc.createAccessor().setType("VEC3").setArray(new Float32Array(nor)).setBuffer(this.buffer))
        .setIndices(this.doc.createAccessor().setType("SCALAR").setArray(indices).setBuffer(this.buffer))
        .setMaterial(this.material(key))
      mesh.addPrimitive(prim)
    }
    const node = this.doc.createNode(spec.name).setTranslation([round(center.x), round(center.y), round(center.z)])
    if (spec.extras) node.setExtras(spec.extras)
    node.addChild(this.doc.createNode(`geo_${spec.name}`).setMesh(mesh))
    parent.addChild(node)
    return { node, center, triangles }
  }

  camera(spec: CameraSpec, parent: Node): void {
    parent.addChild(this.doc.createNode(spec.name).setTranslation(spec.position).setExtras({ target: spec.target }))
  }
}

export const vec = (v: THREE.Vector3): [number, number, number] => [round(v.x), round(v.y), round(v.z)]
