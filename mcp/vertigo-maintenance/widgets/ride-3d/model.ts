/**
 * Modèle 3D d'une attraction : téléchargement par morceaux via l'outil get_ride_model, lecture glTF,
 * index des pièces (nœuds P_* marqués userData.vtgPiece), nœuds éclatables et caméras CAM_*.
 * Porté de codeapps/maintenance-360/src/components/ride-3d/ride-model.ts.
 */
import * as THREE from "three";
import { GLTFLoader } from "three-stdlib";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { WEAR_THRESHOLDS, type RideModelChunk } from "../../src/contracts";
import type { Bridge } from "@shared/bridge";

export interface RidePart {
  name: string;
  libelle: string;
  object: THREE.Object3D;
  materials: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
  explode: THREE.Vector3;
  focus: THREE.Vector3;
  size: number;
}
export interface Explodable { object: THREE.Object3D; base: THREE.Vector3; explode: THREE.Vector3 }
export interface CameraPreset { name: string; position: THREE.Vector3; target: THREE.Vector3 }
export interface RideModelIndex { parts: RidePart[]; explodables: Explodable[]; cameras: CameraPreset[] }
export type CamGoal = { position: THREE.Vector3; target: THREE.Vector3 };

const v3 = (a: unknown) => (Array.isArray(a) && a.length === 3 ? new THREE.Vector3(a[0], a[1], a[2]) : new THREE.Vector3());

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Lit le .glb en mémoire, sans URL (le bac à sable de l'hôte interdit fetch) ; les modèles n'utilisent
 * ni meshopt (WebAssembly) ni textures (3d-models/src/build.ts), seulement KHR_mesh_quantization.
 */
export function parseGlb(bytes: Uint8Array): Promise<THREE.Group> {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new Promise((resolve, reject) => new GLTFLoader().parse(buffer, "", (gltf) => resolve(gltf.scene), reject));
}

const scenes = new Map<string, Promise<THREE.Group>>();

/** Télécharge (une fois par type d'équipement) puis lit le modèle. */
export function loadRideModel(
  bridge: Pick<Bridge<unknown>, "callTool">,
  assetTypeId: string,
  onProgress?: (loaded: number, total: number) => void,
): Promise<THREE.Group> {
  const hit = scenes.get(assetTypeId);
  if (hit) return hit;
  const p = (async () => {
    const parts: Uint8Array[] = [];
    let chunks = 1;
    let total = 0;
    for (let i = 0; i < chunks; i++) {
      const res = await bridge.callTool<RideModelChunk>("get_ride_model", { assetTypeId, chunk: i });
      if (!res.ok) throw new Error(res.error);
      chunks = res.data.chunks;
      total = res.data.totalBytes;
      parts.push(base64ToBytes(res.data.data));
      onProgress?.(parts.reduce((s, b) => s + b.byteLength, 0), total);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const b of parts) {
      bytes.set(b, offset);
      offset += b.byteLength;
    }
    return parseGlb(bytes);
  })();
  scenes.set(assetTypeId, p);
  p.catch(() => scenes.delete(assetTypeId));
  return p;
}

const indexes = new WeakMap<THREE.Object3D, RideModelIndex>();

/** Indexe la scène et clone les matériaux de chaque pièce, une seule fois par scène. */
export function indexRideModel(scene: THREE.Object3D): RideModelIndex {
  const hit = indexes.get(scene);
  if (hit) return hit;
  const parts: RidePart[] = [];
  const explodables: Explodable[] = [];
  const cameras: CameraPreset[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const ud = o.userData as Record<string, unknown>;
    if (ud.explode) explodables.push({ object: o, base: o.position.clone(), explode: v3(ud.explode) });
    if (o.name.startsWith("CAM_")) cameras.push({ name: o.name, position: o.getWorldPosition(new THREE.Vector3()), target: v3(ud.target) });
    if (ud.vtgPiece !== true) return;
    const materials: THREE.MeshStandardMaterial[] = [];
    o.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return;
      const list = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[];
      const clones = list.map((mat) => mat.clone());
      m.material = Array.isArray(m.material) ? clones : clones[0]!;
      m.castShadow = true;
      materials.push(...clones);
    });
    const box = new THREE.Box3().setFromObject(o);
    parts.push({
      name: o.name,
      libelle: String(ud.libelle ?? o.name),
      object: o,
      materials,
      baseColors: materials.map((m) => m.color.clone()),
      explode: v3(ud.explode),
      focus: v3(ud.focus),
      size: box.getSize(new THREE.Vector3()).length(),
    });
  });
  const index = { parts, explodables, cameras };
  indexes.set(scene, index);
  return index;
}

/** Remonte jusqu'au nœud de pièce (userData.vtgPiece) d'un objet touché par le rayon. */
export function findPartObject(o: THREE.Object3D | null): THREE.Object3D | null {
  for (let cur = o; cur; cur = cur.parent) if (cur.userData?.vtgPiece === true) return cur;
  return null;
}

/** Couleurs d'usure (tokens wear-1…4, thème sombre) : la scène 3D ne lit pas les variables CSS. */
export const WEAR_HEX = ["#4CC98A", "#F5D547", "#FF9A3D", "#FF5A5F"] as const;
export const wearIndex = (pct: number) =>
  pct > WEAR_THRESHOLDS.critical ? 3 : pct >= WEAR_THRESHOLDS.warn ? 2 : pct >= WEAR_THRESHOLDS.watch ? 1 : 0;
export const wearHex = (pct: number) => WEAR_HEX[wearIndex(pct)]!;
export const wearVar = (pct: number) => `var(--wear-${wearIndex(pct) + 1})`;
export const WEAR_LEGEND = [
  { c: "var(--wear-1)", label: `< ${WEAR_THRESHOLDS.watch} %` },
  { c: "var(--wear-2)", label: `${WEAR_THRESHOLDS.watch}–${WEAR_THRESHOLDS.warn} %` },
  { c: "var(--wear-3)", label: `${WEAR_THRESHOLDS.warn}–${WEAR_THRESHOLDS.critical} %` },
  { c: "var(--wear-4)", label: `> ${WEAR_THRESHOLDS.critical} %` },
] as const;

/** Cadrage d'une pièce : son point focal déplacé par l'éclatement courant, angle de vue conservé. */
export function partGoal(part: RidePart, controls: OrbitControlsImpl, factor: number): CamGoal {
  const target = part.focus.clone().addScaledVector(part.explode, factor);
  const dir = controls.object.position.clone().sub(controls.target).normalize();
  const dist = THREE.MathUtils.clamp(part.size * 2.6, 7, 40);
  return { position: target.clone().addScaledVector(dir, dist), target };
}
