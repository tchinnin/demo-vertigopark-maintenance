import { Tchinnin_vtgmnt_parksService } from "@/generated/services/Tchinnin_vtgmnt_parksService"
import { Tchinnin_vtgmnt_themedzonesService } from "@/generated/services/Tchinnin_vtgmnt_themedzonesService"
import { Tchinnin_vtgmnt_assetsService } from "@/generated/services/Tchinnin_vtgmnt_assetsService"
import { Tchinnin_vtgmnt_assettypesService } from "@/generated/services/Tchinnin_vtgmnt_assettypesService"
import type { Tchinnin_vtgmnt_parks } from "@/generated/models/Tchinnin_vtgmnt_parksModel"
import type { Tchinnin_vtgmnt_themedzones } from "@/generated/models/Tchinnin_vtgmnt_themedzonesModel"
import type { Tchinnin_vtgmnt_assets } from "@/generated/models/Tchinnin_vtgmnt_assetsModel"
import type { Tchinnin_vtgmnt_assettypes } from "@/generated/models/Tchinnin_vtgmnt_assettypesModel"
import { unwrap } from "./operation-result"

const odataString = (value: string) => `'${value.replace(/'/g, "''")}'`

/** Raw Dataverse rows of one park's 3D map (mapped by components/park-3d/park-plan.mappers.ts). */
export type ParkPlanRows = {
  park: Tchinnin_vtgmnt_parks
  zones: Tchinnin_vtgmnt_themedzones[]
  assets: Tchinnin_vtgmnt_assets[]
  types: Tchinnin_vtgmnt_assettypes[]
}

export const parkPlanService = {
  /** Park (by code) with its site plan, its zones, its assets and the asset types. */
  async getByCode(code: string): Promise<ParkPlanRows> {
    const parks = unwrap(
      await Tchinnin_vtgmnt_parksService.getAll({
        select: ["tchinnin_vtgmnt_parkid", "tchinnin_code", "tchinnin_name", "tchinnin_city", "tchinnin_country", "tchinnin_sitelayout"],
        filter: `tchinnin_code eq ${odataString(code)}`,
        top: 1,
      }),
    )
    const park = parks[0]
    if (!park) throw new Error(`Parc introuvable : ${code}`)
    const byPark = `_tchinnin_parkid_value eq ${park.tchinnin_vtgmnt_parkid} and statecode eq 0`
    const [zones, assets, types] = await Promise.all([
      Tchinnin_vtgmnt_themedzonesService.getAll({
        select: ["tchinnin_vtgmnt_themedzoneid", "tchinnin_code", "tchinnin_name", "tchinnin_color", "tchinnin_outline", "tchinnin_positionx", "tchinnin_positionz"],
        filter: byPark,
        orderBy: ["tchinnin_code asc"],
      }).then(unwrap),
      Tchinnin_vtgmnt_assetsService.getAll({
        select: [
          "tchinnin_vtgmnt_assetid", "tchinnin_code", "tchinnin_name", "tchinnin_statuscode", "tchinnin_positionx", "tchinnin_positionz",
          "tchinnin_rotationdegrees", "tchinnin_maxwearpercent", "_tchinnin_assettypeid_value", "_tchinnin_themedzoneid_value",
        ],
        filter: byPark,
        orderBy: ["tchinnin_name asc"],
      }).then(unwrap),
      Tchinnin_vtgmnt_assettypesService.getAll({
        select: ["tchinnin_vtgmnt_assettypeid", "tchinnin_code", "tchinnin_name", "tchinnin_categorycode"],
        filter: "statecode eq 0",
      }).then(unwrap),
    ])
    return { park, zones, assets, types }
  },
}
