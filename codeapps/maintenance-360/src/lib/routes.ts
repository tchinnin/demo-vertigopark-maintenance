/*
 * Typed route paths. Internal navigation goes through react-router (<Link>, <NavLink>, useNavigate)
 * with these helpers — never `/...` strings assembled elsewhere, never window.location.
 */
/** Defaults (Dataverse codes): showcase park Vertigo Atlantique, its hero ride Le Kraken. */
export const DEFAULT_PARK_ID = "PARC-01"
export const DEFAULT_ASSET_ID = "EQ-KRAKEN"

/** Mockup screen keys (`initialScreen` in Main.dc.html). */
export type Screen = "groupe" | "parcs" | "equipement" | "planning" | "ot" | "pieces" | "techniciens"

/** Route `handle`, read by the shell (rail active item, breadcrumb). */
export type RouteHandle = { screen: Screen }

/** Selection on the Parc screen: `?zone=<zone code>` or `?equipement=<asset code>`. */
export const ZONE_PARAM = "zone"
export const ASSET_PARAM = "equipement"

/** Park context of the modules (planning, work orders…) and of the group view: `?parc=<id>`. */
export const PARK_PARAM = "parc"

const withPark = (path: string, parkId?: string) =>
  parkId && parkId !== DEFAULT_PARK_ID ? `${path}?${PARK_PARAM}=${encodeURIComponent(parkId)}` : path

export const paths = {
  group: (parkId?: string) => withPark("/", parkId),
  /** Parc screen, optionally with a zone or an attraction selected. */
  parks: (parkId: string = DEFAULT_PARK_ID, sel?: { zone?: string; asset?: string }) => {
    const base = `/parcs/${encodeURIComponent(parkId)}`
    if (sel?.asset) return `${base}?${ASSET_PARAM}=${encodeURIComponent(sel.asset)}`
    if (sel?.zone) return `${base}?${ZONE_PARAM}=${encodeURIComponent(sel.zone)}`
    return base
  },
  asset: (parkId: string, assetId: string) =>
    `/parcs/${encodeURIComponent(parkId)}/equipements/${encodeURIComponent(assetId)}`,
  planning: (parkId?: string) => withPark("/planning", parkId),
  workOrders: (parkId?: string) => withPark("/ordres-travail", parkId),
  parts: (parkId?: string) => withPark("/pieces", parkId),
  technicians: (parkId?: string) => withPark("/techniciens", parkId),
} as const

/** Modules shown as the last breadcrumb level (mockup `MODS`). */
export const MODULES = [
  { screen: "planning", label: "Planning", to: paths.planning },
  { screen: "ot", label: "Ordres de travail", to: paths.workOrders },
  { screen: "pieces", label: "Pièces & stock", to: paths.parts },
  { screen: "techniciens", label: "Techniciens", to: paths.technicians },
] as const satisfies ReadonlyArray<{ screen: Screen; label: string; to: (parkId?: string) => string }>
