import { useMatches, useParams, useSearchParams } from "react-router-dom"
import { ASSET_PARAM, DEFAULT_PARK_ID, PARK_PARAM, ZONE_PARAM, type RouteHandle, type Screen } from "@/lib/routes"
import type { HAsset, Hierarchy, HPark, HZone } from "@/lib/hierarchy"
import { useHierarchy } from "@/components/hierarchy/hierarchy.queries"

/** What is selected on the Parcs path: the whole park, one zone or one attraction. */
export type SelectionKind = "park" | "zone" | "asset"

export type ShellContext = {
  screen: Screen
  /** Park code from the URL (Dataverse alternate key). */
  parkCode: string
  /** Rows resolved from Dataverse (undefined while loading or when the code is unknown). */
  hierarchy?: Hierarchy
  park?: HPark
  zone?: HZone
  asset?: HAsset
  selection: SelectionKind
}

function isRouteHandle(value: unknown): value is RouteHandle {
  return typeof value === "object" && value !== null && "screen" in value
}

/**
 * Current screen (from the deepest route `handle`), park, zone and equipment, all derived from the
 * URL: `/parcs/:parkId[?zone=|?equipement=]`, `/parcs/:parkId/equipements/:assetId`, or `?parc=` on
 * the module screens.
 */
export function useShellContext(): ShellContext {
  const matches = useMatches()
  const { parkId, assetId } = useParams()
  const [searchParams] = useSearchParams()
  const { data: hierarchy } = useHierarchy()

  const handle = matches.map((m) => m.handle).filter(isRouteHandle).at(-1)
  const screen: Screen = handle?.screen ?? "groupe"
  const parkCode = parkId ?? searchParams.get(PARK_PARAM) ?? DEFAULT_PARK_ID

  const park = hierarchy?.park(parkCode)
  const assetCode = screen === "equipement" ? assetId : screen === "parcs" ? searchParams.get(ASSET_PARAM) : null
  const asset = park?.assets.find((a) => a.code === assetCode)
  const zoneCode = asset?.zone ?? (screen === "parcs" ? searchParams.get(ZONE_PARAM) : null)
  const zone = park?.zones.find((z) => z.code === zoneCode)
  const selection: SelectionKind = asset ? "asset" : zone ? "zone" : "park"

  return { screen, parkCode, hierarchy, park, zone, asset, selection }
}
