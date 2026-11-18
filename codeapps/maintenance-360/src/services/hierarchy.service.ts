import { Tchinnin_vtgmnt_parksService } from "@/generated/services/Tchinnin_vtgmnt_parksService"
import { Tchinnin_vtgmnt_themedzonesService } from "@/generated/services/Tchinnin_vtgmnt_themedzonesService"
import { Tchinnin_vtgmnt_assetsService } from "@/generated/services/Tchinnin_vtgmnt_assetsService"
import { Tchinnin_vtgmnt_assettypesService } from "@/generated/services/Tchinnin_vtgmnt_assettypesService"
import type { Tchinnin_vtgmnt_parks } from "@/generated/models/Tchinnin_vtgmnt_parksModel"
import type { Tchinnin_vtgmnt_themedzones } from "@/generated/models/Tchinnin_vtgmnt_themedzonesModel"
import type { Tchinnin_vtgmnt_assets } from "@/generated/models/Tchinnin_vtgmnt_assetsModel"
import type { Tchinnin_vtgmnt_assettypes } from "@/generated/models/Tchinnin_vtgmnt_assettypesModel"
import { unwrap } from "./operation-result"

/** Raw rows of the Groupe › Parc › Zone › Équipement hierarchy (mapped by lib/hierarchy.ts). */
export type HierarchyRows = {
  parks: Tchinnin_vtgmnt_parks[]
  zones: Tchinnin_vtgmnt_themedzones[]
  assets: Tchinnin_vtgmnt_assets[]
  types: Tchinnin_vtgmnt_assettypes[]
}

const ACTIVE = "statecode eq 0"

export const hierarchyService = {
  /**
   * All active parks, zones, assets and asset types (12 / 72 / 1 200 / 20 rows): light columns only,
   * shared by the breadcrumb, the Parcs screen and the indicator aggregation.
   */
  async getAll(): Promise<HierarchyRows> {
    const [parks, zones, assets, types] = await Promise.all([
      Tchinnin_vtgmnt_parksService.getAll({
        select: ["tchinnin_vtgmnt_parkid", "tchinnin_code", "tchinnin_name", "tchinnin_city", "tchinnin_country", "tchinnin_latitude", "tchinnin_longitude"],
        filter: ACTIVE,
        orderBy: ["tchinnin_code asc"],
      }).then(unwrap),
      Tchinnin_vtgmnt_themedzonesService.getAll({
        select: ["tchinnin_vtgmnt_themedzoneid", "tchinnin_code", "tchinnin_name", "_tchinnin_parkid_value"],
        filter: ACTIVE,
        orderBy: ["tchinnin_code asc"],
      }).then(unwrap),
      Tchinnin_vtgmnt_assetsService.getAll({
        select: [
          "tchinnin_vtgmnt_assetid", "tchinnin_code", "tchinnin_name", "tchinnin_statuscode", "tchinnin_commissioningdate", "tchinnin_dailycycles",
          "_tchinnin_parkid_value", "_tchinnin_themedzoneid_value", "_tchinnin_assettypeid_value",
        ],
        filter: ACTIVE,
        orderBy: ["tchinnin_name asc"],
        maxPageSize: 5000,
      }).then(unwrap),
      Tchinnin_vtgmnt_assettypesService.getAll({
        select: ["tchinnin_vtgmnt_assettypeid", "tchinnin_code", "tchinnin_name", "tchinnin_categorycode"],
        filter: ACTIVE,
      }).then(unwrap),
    ])
    return { parks, zones, assets, types }
  },
}
