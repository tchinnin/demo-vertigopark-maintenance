import { queryOptions, useQuery } from "@tanstack/react-query"
import type * as THREE from "three"
import { GLTFLoader } from "three-stdlib"
import { assetTypesService, type ModelVariant } from "@/services/asset-types.service"

export const assetTypeModelKeys = {
  all: ["asset-type-model"] as const,
  model: (code: string, variant: ModelVariant) => [...assetTypeModelKeys.all, code, variant] as const,
}

/**
 * Parses the .glb bytes in memory. No URL (not even a Blob URL): the Power Apps host enforces
 * CSP `connect-src 'none'`, so any fetch — `useGLTF(url)` included — is blocked. Its `script-src` also
 * forbids WebAssembly, so the models are not meshopt-compressed (3d-models/src/build.ts): only
 * KHR_mesh_quantization, decoded natively. They have no images either (nothing else to fetch).
 */
function parseGlb(bytes: Uint8Array): Promise<THREE.Group> {
  const loader = new GLTFLoader()
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  return new Promise((resolve, reject) => loader.parse(buffer, "", (gltf) => resolve(gltf.scene), reject))
}

/**
 * Downloads an asset type's .glb from its Dataverse File column and parses it into a three.js scene.
 * Models only change on re-upload: cached for the whole session (one download per type, shared by
 * every asset of that type — same sharing as the `useGLTF` cache).
 */
export const assetTypeModelOptions = (code: string, variant: ModelVariant = "full") =>
  queryOptions({
    queryKey: assetTypeModelKeys.model(code, variant),
    queryFn: async () => {
      const type = await assetTypesService.getByCode(code)
      const bytes = await assetTypesService.downloadModel(type.tchinnin_vtgmnt_assettypeid, variant)
      return { scene: await parseGlb(bytes), size: bytes.byteLength, name: type.tchinnin_name }
    },
    staleTime: Infinity,
    gcTime: Infinity,
    structuralSharing: false,
  })

/** 3D model of an asset type (by code, e.g. "TYP-01"), loaded from Dataverse. */
export function useAssetTypeModel(code: string | null, variant: ModelVariant = "full") {
  return useQuery({ ...assetTypeModelOptions(code ?? "", variant), enabled: !!code })
}
