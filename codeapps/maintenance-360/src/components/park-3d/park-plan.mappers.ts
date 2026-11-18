import type { ParkPlanRows } from "@/services/park-plan.service"
import type { Vec2 } from "./plan/geo2d"
import { TYPE_RADIUS, type AssetStatus, type ParkPlan, type ThemeKit } from "./plan/types"

/**
 * Site plan stored on Park.tchinnin_sitelayout (JSON v1, written by the data generator from
 * 3d-models/src/park/layout.ts). Coordinates on the "park plane": metres + `origin`.
 */
type SiteLayoutV1 = {
  v: 1
  origin: Vec2
  variant: number
  boundary: Vec2[]
  entrance: { gate: Vec2; inward: Vec2; plaza: Vec2[] }
  parking: Vec2[]
  road: Vec2[]
  lake: Vec2[] | null
  paths: { loop: Vec2[]; avenue: Vec2[]; access: Vec2[] }
  zones: ({ code: string } & ThemeKit)[]
}

const isVec2 = (v: unknown): v is Vec2 => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number")
const isLine = (v: unknown): v is Vec2[] => Array.isArray(v) && v.every(isVec2)

function parseSite(json: string | undefined): SiteLayoutV1 {
  if (!json) throw new Error("Plan du site absent pour ce parc")
  const s: unknown = JSON.parse(json)
  if (typeof s !== "object" || s === null || (s as { v?: unknown }).v !== 1) throw new Error("Plan du site : version inconnue")
  const site = s as SiteLayoutV1
  if (!isVec2(site.origin) || !isLine(site.boundary) || !isLine(site.paths?.loop)) throw new Error("Plan du site invalide")
  return site
}

const STATUS: Record<number, AssetStatus> = { 999610000: "ouvert", 999610001: "maint", 999610002: "panne" }
const RIDE_CATEGORY = 999610000
const DEFAULT_KIT: ThemeKit = { landmark: "tower", trees: "broadleaf", density: 0.35 }

/** Dataverse rows → plan centred on the site (subtracts the park-plane origin). */
export function toParkPlan({ park, zones, assets, types }: ParkPlanRows): ParkPlan {
  const site = parseSite(park.tchinnin_sitelayout)
  const [ox, oz] = site.origin
  const p = (v: Vec2): Vec2 => [v[0] - ox, v[1] - oz]
  const line = (l: Vec2[]) => l.map(p)
  const kitByZone = new Map(site.zones.map((z) => [z.code, { landmark: z.landmark, trees: z.trees, density: z.density }]))
  const zoneCodeById = new Map(zones.map((z) => [z.tchinnin_vtgmnt_themedzoneid, z.tchinnin_code]))
  const typeById = new Map(types.map((t) => [t.tchinnin_vtgmnt_assettypeid, t]))

  return {
    park: park.tchinnin_code,
    name: park.tchinnin_name,
    city: park.tchinnin_city ?? "",
    country: park.tchinnin_country ?? "",
    variant: site.variant,
    boundary: line(site.boundary),
    entrance: { gate: p(site.entrance.gate), inward: site.entrance.inward, plaza: line(site.entrance.plaza) },
    parking: line(site.parking),
    road: line(site.road),
    lake: site.lake ? line(site.lake) : null,
    paths: { loop: line(site.paths.loop), avenue: line(site.paths.avenue), access: line(site.paths.access) },
    zones: zones.map((z) => {
      const outline = z.tchinnin_outline ? JSON.parse(z.tchinnin_outline) : []
      return {
        id: z.tchinnin_vtgmnt_themedzoneid,
        code: z.tchinnin_code,
        name: z.tchinnin_name,
        color: z.tchinnin_color ?? "#A592FF",
        kit: kitByZone.get(z.tchinnin_code) ?? DEFAULT_KIT,
        outline: isLine(outline) ? line(outline) : [],
        center: p([Number(z.tchinnin_positionx ?? ox), Number(z.tchinnin_positionz ?? oz)]),
      }
    }),
    assets: assets.map((a) => {
      const type = typeById.get(a._tchinnin_assettypeid_value ?? "")
      const typeCode = type?.tchinnin_code ?? ""
      return {
        id: a.tchinnin_vtgmnt_assetid,
        code: a.tchinnin_code,
        name: a.tchinnin_name,
        type: typeCode,
        typeName: type?.tchinnin_name ?? "",
        zone: zoneCodeById.get(a._tchinnin_themedzoneid_value ?? "") ?? "",
        status: STATUS[Number(a.tchinnin_statuscode)] ?? "ouvert",
        ride: Number(type?.tchinnin_categorycode) === RIDE_CATEGORY,
        radius: TYPE_RADIUS[typeCode] ?? 6,
        position: p([Number(a.tchinnin_positionx ?? ox), Number(a.tchinnin_positionz ?? oz)]),
        rotation: Number(a.tchinnin_rotationdegrees ?? 0),
        wear: Number(a.tchinnin_maxwearpercent ?? 0),
      }
    }),
  }
}
