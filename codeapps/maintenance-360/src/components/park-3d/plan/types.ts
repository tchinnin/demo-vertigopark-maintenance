/**
 * Park plan of the 3D park map, rebuilt from Dataverse (Park.tchinnin_sitelayout + zones + assets).
 * Field names mirror `ParkLayout` of 3d-models/src/park/layout.ts so that the shared decor and
 * scene code works unchanged. Plan coordinates: metres centred on the site (x → east, z → south).
 */
import type { Vec2 } from "./geo2d"

export type Landmark =
  | "arch" | "mesa" | "dome" | "castle" | "pyramid" | "lighthouse" | "bigtree" | "chalet"
  | "volcano" | "ship" | "pagoda" | "tower" | "longhouse" | "bazaar"
export type TreeKind = "broadleaf" | "conifer" | "palm"
export type ThemeKit = { landmark: Landmark; trees: TreeKind; density: number }

export type AssetStatus = "ouvert" | "maint" | "panne"

export type PlanZone = {
  id: string
  code: string
  name: string
  color: string
  kit: ThemeKit
  outline: Vec2[]
  center: Vec2
}

export type PlanAsset = {
  id: string
  code: string
  name: string
  /** Asset type code (TYP-01…20). */
  type: string
  typeName: string
  /** Zone code. */
  zone: string
  status: AssetStatus
  /** Ride (true) or technical asset. */
  ride: boolean
  /** Collision radius used by the decor (m). */
  radius: number
  position: Vec2
  rotation: number
  /** Max wear of the installed parts, %. */
  wear: number
}

export type ParkPlan = {
  /** Park code (alternate key). */
  park: string
  name: string
  city: string
  country: string
  variant: number
  boundary: Vec2[]
  entrance: { gate: Vec2; inward: Vec2; plaza: Vec2[] }
  parking: Vec2[]
  road: Vec2[]
  lake: Vec2[] | null
  paths: { loop: Vec2[]; avenue: Vec2[]; access: Vec2[] }
  zones: PlanZone[]
  assets: PlanAsset[]
}

/** Collision radius (m) per asset type — same values as the layout generator (TYPE_RADIUS). */
export const TYPE_RADIUS: Record<string, number> = {
  "TYP-01": 44, "TYP-02": 30, "TYP-03": 9, "TYP-04": 12, "TYP-05": 15, "TYP-06": 10, "TYP-07": 13,
  "TYP-08": 28, "TYP-09": 28, "TYP-10": 17, "TYP-11": 10, "TYP-12": 13, "TYP-13": 15, "TYP-14": 24,
  "TYP-15": 10, "TYP-16": 4, "TYP-17": 4, "TYP-18": 7, "TYP-19": 4, "TYP-20": 4,
}
