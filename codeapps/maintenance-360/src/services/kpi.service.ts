import type { Kpi } from "@/lib/health"
import { kpiFixture, workOrderFixtures, type WorkOrder } from "./kpi.fixtures"
import { partFamiliesFixture, type PartFamilyWear } from "./parts.fixtures"

export type { WorkOrder, WorkOrderType } from "./kpi.fixtures"
export type { PartFamilyWear } from "./parts.fixtures"

/** Equipment reference needed to compute its indicators. */
export type KpiAsset = { code: string; ride: boolean }

/**
 * Indicator values and planned interventions of the equipment — single seam between the screens
 * and the data. TEMPORARY: reads kpi.fixtures.ts until WorkOrder / InstalledPart / Incident rows
 * exist in Dataverse; the signatures stay when the Dataverse queries replace the fixtures.
 */
export const kpiService = {
  /** Availability, wear and late work orders per asset code. */
  async getAssetKpis(assets: ReadonlyArray<KpiAsset>): Promise<Map<string, Kpi>> {
    return new Map(assets.map((a) => [a.code, kpiFixture(a.code, a.ride)]))
  },

  /** Work orders planned over the next 14 days on the given assets. */
  async listWorkOrders(assetCodes: ReadonlyArray<string>): Promise<WorkOrder[]> {
    return assetCodes.flatMap(workOrderFixtures)
  },

  /** Wear per part family of one attraction (worst first), consistent with its wear indicator. */
  async listPartFamilies(asset: KpiAsset & { type: string }): Promise<PartFamilyWear[]> {
    return partFamiliesFixture(asset.code, asset.type, kpiFixture(asset.code, asset.ride).wear)
  },
}
