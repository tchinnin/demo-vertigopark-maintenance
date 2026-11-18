/*
 * Groupe › Parc › Zone › Équipement hierarchy with the global indicator of every level.
 * Rows come from Dataverse (services/hierarchy.service.ts); the indicator values of each equipment
 * come from services/kpi.service.ts and are aggregated upwards (lib/health.ts).
 */
import type { HierarchyRows } from "@/services/hierarchy.service"
import { aggregate, health, projectWear, type Health, type Kpi } from "./health"

export type AssetStatus = "ouvert" | "maint" | "panne"

/** Mockup `ST`: label and colour of an equipment status. */
export const STATUS: Record<AssetStatus, readonly [string, string]> = {
  ouvert: ["Ouvert", "var(--st-open)"],
  maint: ["Fermé · maintenance", "var(--st-maint)"],
  panne: ["En panne", "var(--st-down)"],
}

const STATUS_CODE: Record<number, AssetStatus> = { 999610000: "ouvert", 999610001: "maint", 999610002: "panne" }
const RIDE_CATEGORY = 999610000

export type HAsset = {
  id: string
  /** Asset code (alternate key), used in the URL. */
  code: string
  name: string
  park: string
  zone: string
  status: AssetStatus
  /** Ride (attraction) or technical equipment. */
  ride: boolean
  type: string
  typeName: string
  commissioned?: string
  dailyCycles?: number
}

export type HZone = { id: string; code: string; name: string; park: string; assets: HAsset[] }

export type HPark = {
  id: string
  code: string
  name: string
  city: string
  country: string
  lat?: number
  lon?: number
  zones: HZone[]
  assets: HAsset[]
}

export type Hierarchy = {
  parks: HPark[]
  park: (code: string | undefined) => HPark | undefined
  asset: (code: string | undefined) => HAsset | undefined
}

const num = (v: unknown) => (v == null || v === "" ? undefined : Number(v))

/** Dataverse rows → hierarchy (zones and assets attached to their park). */
export function toHierarchy({ parks, zones, assets, types }: HierarchyRows): Hierarchy {
  const typeById = new Map(types.map((t) => [t.tchinnin_vtgmnt_assettypeid, t]))
  const parkCodeById = new Map(parks.map((p) => [p.tchinnin_vtgmnt_parkid, p.tchinnin_code]))
  const zoneCodeById = new Map(zones.map((z) => [z.tchinnin_vtgmnt_themedzoneid, z.tchinnin_code]))

  const hAssets: HAsset[] = assets.map((a) => {
    const type = typeById.get(a._tchinnin_assettypeid_value ?? "")
    return {
      id: a.tchinnin_vtgmnt_assetid,
      code: a.tchinnin_code,
      name: a.tchinnin_name,
      park: parkCodeById.get(a._tchinnin_parkid_value ?? "") ?? "",
      zone: zoneCodeById.get(a._tchinnin_themedzoneid_value ?? "") ?? "",
      status: STATUS_CODE[Number(a.tchinnin_statuscode)] ?? "ouvert",
      ride: Number(type?.tchinnin_categorycode) === RIDE_CATEGORY,
      type: type?.tchinnin_code ?? "",
      typeName: type?.tchinnin_name ?? "",
      commissioned: a.tchinnin_commissioningdate,
      dailyCycles: num(a.tchinnin_dailycycles),
    }
  })

  const hZones: HZone[] = zones.map((z) => ({
    id: z.tchinnin_vtgmnt_themedzoneid,
    code: z.tchinnin_code,
    name: z.tchinnin_name,
    park: parkCodeById.get(z._tchinnin_parkid_value ?? "") ?? "",
    assets: hAssets.filter((a) => a.zone === z.tchinnin_code),
  }))

  const hParks: HPark[] = parks.map((p) => ({
    id: p.tchinnin_vtgmnt_parkid,
    code: p.tchinnin_code,
    name: p.tchinnin_name,
    city: p.tchinnin_city ?? p.tchinnin_name,
    country: p.tchinnin_country ?? "",
    lat: num(p.tchinnin_latitude),
    lon: num(p.tchinnin_longitude),
    zones: hZones.filter((z) => z.park === p.tchinnin_code),
    assets: hAssets.filter((a) => a.park === p.tchinnin_code),
  }))

  const parkByCode = new Map(hParks.map((p) => [p.code, p]))
  const assetByCode = new Map(hAssets.map((a) => [a.code, a]))
  return {
    parks: hParks,
    park: (code) => (code ? parkByCode.get(code) : undefined),
    asset: (code) => (code ? assetByCode.get(code) : undefined),
  }
}

/* ---- Indicator tree ---- */

export type KpiMap = ReadonlyMap<string, Kpi>

export type AssetHealth = { asset: HAsset; kpi: Kpi; health: Health }
export type ZoneHealth = { zone: HZone; kpi: Kpi; health: Health; attractions: AssetHealth[] }
export type ParkHealth = { park: HPark; kpi: Kpi; health: Health; zones: ZoneHealth[]; attractions: AssetHealth[] }

const NO_KPI: Kpi = { dispo: 100, wear: 0, late: 0 }

/** Indicator of one equipment, wear projected `months` ahead. */
export function assetHealth(asset: HAsset, kpis: KpiMap, months = 0): AssetHealth {
  const raw = kpis.get(asset.code) ?? NO_KPI
  const kpi = { ...raw, wear: projectWear(raw.wear, months) }
  return { asset, kpi, health: health(kpi, "attraction") }
}

/** Mockup: zone = average availability and wear of its attractions, sum of their late work orders; park likewise. */
export function parkHealth(park: HPark, kpis: KpiMap, months = 0): ParkHealth {
  const zones = park.zones.map((zone) => {
    const attractions = zone.assets.filter((a) => a.ride).map((a) => assetHealth(a, kpis, months))
    const kpi = aggregate(attractions.map((a) => a.kpi))
    return { zone, kpi, health: health(kpi, "zone"), attractions }
  })
  const attractions = zones.flatMap((z) => z.attractions)
  const kpi = aggregate(attractions.map((a) => a.kpi))
  return { park, kpi, health: health(kpi, "park"), zones, attractions }
}
