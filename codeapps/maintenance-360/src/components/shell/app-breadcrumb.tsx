import { Fragment } from "react"
import { MODULES, paths, type Screen } from "@/lib/routes"
import type { HPark, KpiMap } from "@/lib/hierarchy"
import { useAssetKpis } from "@/components/hierarchy/hierarchy.queries"
import { BreadcrumbSwitcher, type Crumb } from "./breadcrumb-switcher"
import { Icon } from "@tchinnin-demo-vertigo/ui"
import { useShellContext, type ShellContext } from "./use-shell-context"

/** Same screen, other park (mockup: `set({ park })` keeps the current screen). */
function samePageForPark(screen: Screen, parkCode: string): string {
  switch (screen) {
    case "groupe":
      return paths.group(parkCode)
    case "parcs":
    case "equipement":
      return paths.parks(parkCode)
    case "planning":
      return paths.planning(parkCode)
    case "ot":
      return paths.workOrders(parkCode)
    case "pieces":
      return paths.parts(parkCode)
    case "techniciens":
      return paths.technicians(parkCode)
  }
}

type C = Omit<Crumb, "current">

/** Breadcrumb levels — same rules as the mockup's `addCrumb` calls (Groupe › Parc › Zone › Attraction | Module). */
function buildCrumbs(ctx: ShellContext, kpis: KpiMap | undefined): C[] {
  const { screen, parkCode, hierarchy, park, zone, asset, selection } = ctx
  const parks = hierarchy?.parks ?? []
  const crumbs: C[] = [
    {
      key: "g",
      label: "Groupe",
      level: "groupe",
      menuTitle: "Groupe",
      options: [{ key: "vertigo", label: "Vertigo Parks", meta: `${parks.length} parcs`, current: true, to: paths.group() }],
      to: paths.group(),
    },
  ]

  if (screen !== "groupe") {
    crumbs.push({
      key: "p",
      label: park?.name ?? parkCode,
      level: "parc",
      menuTitle: `Parcs (${parks.length})`,
      options: parks.map((p) => ({ key: p.code, label: p.name, meta: p.country, current: p.code === parkCode, to: samePageForPark(screen, p.code) })),
      to: paths.parks(parkCode),
    })
  }

  const inPark = screen === "parcs"
  if (park && zone && (screen === "equipement" || (inPark && selection !== "park"))) {
    crumbs.push(zoneCrumb(park, zone.code, inPark))
    if (asset && (screen === "equipement" || selection === "asset")) {
      const attractions = zone.assets.filter((a) => a.ride)
      crumbs.push({
        key: "e",
        label: asset.name,
        level: "attraction",
        menuTitle: `Attractions · ${zone.name}`,
        options: attractions.map((a) => {
          const wear = kpis?.get(a.code)?.wear
          return {
            key: a.code,
            label: a.name,
            meta: wear === undefined ? "" : `${wear} %`,
            current: a.code === asset.code,
            to: inPark ? paths.parks(park.code, { asset: a.code }) : paths.asset(park.code, a.code),
          }
        }),
        to: inPark ? paths.parks(park.code, { asset: asset.code }) : paths.asset(park.code, asset.code),
      })
    }
  }

  const module = MODULES.find((m) => m.screen === screen)
  if (module) {
    crumbs.push({
      key: "m",
      label: module.label,
      level: "module",
      menuTitle: "Modules",
      options: MODULES.map((m) => ({ key: m.screen, label: m.label, meta: "", current: m.screen === screen, to: m.to(parkCode) })),
      to: module.to(parkCode),
    })
  }

  return crumbs
}

function zoneCrumb(park: HPark, current: string, inPark: boolean): C {
  const zone = park.zones.find((z) => z.code === current)!
  return {
    key: "z",
    label: zone.name,
    level: "zone",
    menuTitle: `Zones de ${park.city}`,
    options: park.zones.map((z) => {
      const first = z.assets.find((a) => a.ride)
      return {
        key: z.code,
        label: z.name,
        meta: `${z.assets.filter((a) => a.ride).length} attractions`,
        current: z.code === current,
        to: inPark || !first ? paths.parks(park.code, { zone: z.code }) : paths.asset(park.code, first.code),
      }
    }),
    to: paths.parks(park.code, { zone: zone.code }),
  }
}

export function AppBreadcrumb() {
  const ctx = useShellContext()
  const { data: kpis } = useAssetKpis(ctx.hierarchy)
  const crumbs = buildCrumbs(ctx, kpis)
  const lastIndex = crumbs.length - 1

  return (
    <nav aria-label="Fil d'Ariane" className="vm-row vm-crumbs">
      {crumbs.map((crumb, index) => (
        <Fragment key={crumb.key}>
          {index > 0 && <Icon name="chevron-right" size={14} className="vm-crumb-sep" />}
          <BreadcrumbSwitcher crumb={{ ...crumb, current: index === lastIndex }} />
        </Fragment>
      ))}
    </nav>
  )
}
