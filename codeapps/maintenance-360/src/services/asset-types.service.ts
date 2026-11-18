import { Tchinnin_vtgmnt_assettypesService } from "@/generated/services/Tchinnin_vtgmnt_assettypesService"
import type {
  Tchinnin_vtgmnt_assettypes,
  Tchinnin_vtgmnt_assettypesFileColumnName,
} from "@/generated/models/Tchinnin_vtgmnt_assettypesModel"
import { unwrap } from "./operation-result"

/** 3D model variant of an asset type → File column holding the .glb. */
export type ModelVariant = "full" | "lod"
const MODEL_COLUMN: Record<ModelVariant, Tchinnin_vtgmnt_assettypesFileColumnName> = {
  full: "tchinnin_modelfile",
  lod: "tchinnin_lodmodelfile",
}

export const assetTypesService = {
  /** Asset type by business code (alternate key `tchinnin_code`, e.g. "TYP-01"). */
  async getByCode(code: string): Promise<Tchinnin_vtgmnt_assettypes> {
    const rows = unwrap(
      await Tchinnin_vtgmnt_assettypesService.getAll({
        select: ["tchinnin_vtgmnt_assettypeid", "tchinnin_code", "tchinnin_name", "tchinnin_modelfile_name", "tchinnin_lodmodelfile_name"],
        filter: `tchinnin_code eq '${code.replace(/'/g, "''")}'`,
        top: 1,
      }),
    )
    const row = rows[0]
    if (!row) throw new Error(`Type d'équipement introuvable : ${code}`)
    return row
  },

  /** Raw .glb bytes from the asset type's File column. */
  async downloadModel(assetTypeId: string, variant: ModelVariant): Promise<Uint8Array> {
    return unwrap(await Tchinnin_vtgmnt_assettypesService.downloadFile(assetTypeId, MODEL_COLUMN[variant]))
  },
}
