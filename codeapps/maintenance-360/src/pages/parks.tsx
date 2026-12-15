import { useMemo, useState } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router-dom"
import { PageHeader } from "@/components/shell/page-header"
import { Dock } from "@/components/shell/dock"
import { Button, ErrorState, Spinner } from "@tchinnin-demo-vertigo/ui"
import { useParkPlan } from "@/components/park-3d/park-plan.queries"
import { ParkExplorer } from "@/components/park-3d/park-explorer"
import { ParkSceneView } from "@/components/park-3d/park-scene-view"
import { ParkDetailPanel } from "@/components/park-3d/park-detail-panel"
import { matches, type AssetFilters } from "@/components/park-3d/park-3d.filters"
import type { ParkSelection } from "@/components/park-3d/park-selection"
import { HealthChip } from "@/components/health/health"
import { useAssetKpis, useHierarchy, useWorkOrders } from "@/components/hierarchy/hierarchy.queries"
import { OtGantt } from "@/components/gantt/ot-gantt"
import { WorkOrderLegend } from "@/components/gantt/ot-lanes"
import { ganttPeriod } from "@/components/gantt/gantt.model"
import { parkHealth } from "@/lib/hierarchy"
import type { Level } from "@/lib/health"
import { useTheme } from "@/hooks/use-theme"
import { ASSET_PARAM, DEFAULT_PARK_ID, paths, ZONE_PARAM } from "@/lib/routes"
import "@/components/park-3d/park-3d.css"

/** Dataverse park codes (alternate key). Other ids fall back to the showcase park. */
const PARK_CODE = /^PARC-\d{2}$/
/** `--sunken` of each theme: the scene background the countryside fades into. */
const SCENE_BG = { dark: "#0C0B11", light: "#EEECF3" } as const

/**
 * Parc — mockup screen `parcs`: header with the park's global indicator, left panel "Explorer le
 * parc" (zones and attractions), 3D scene of the park, right panel (park / zone / attraction detail)
 * and the "Planning des interventions" dock (Gantt Zone › Attraction › Intervention).
 * Selection in the URL (`?zone=` or `?equipement=`), filters too (`?statut=&gravite=`).
 */
export default function ParksPage() {
  const { parkId } = useParams()
  const parkCode = parkId && PARK_CODE.test(parkId) ? parkId : DEFAULT_PARK_ID
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [months, setMonths] = useState(0)
  const [query, setQuery] = useState("")
  const { theme } = useTheme()
  const dark = theme === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : theme === "dark"

  const plan = useParkPlan(parkCode)
  const hierarchy = useHierarchy()
  const kpis = useAssetKpis(hierarchy.data)
  const hpark = hierarchy.data?.park(parkCode)
  const ph = useMemo(() => (hpark && kpis.data ? parkHealth(hpark, kpis.data, months) : undefined), [hpark, kpis.data, months])
  const rideCodes = useMemo(() => ph?.attractions.map((a) => a.asset.code) ?? [], [ph])
  const { data: workOrders = [] } = useWorkOrders(rideCodes)

  // Selection (pushed to the history: Back restores the previous selection)
  const assetParam = params.get(ASSET_PARAM)
  const zoneParam = params.get(ZONE_PARAM)
  const selection: ParkSelection = assetParam ? { kind: "asset", asset: assetParam } : zoneParam ? { kind: "zone", zone: zoneParam } : { kind: "park" }
  const selAsset = selection.kind === "asset" ? ph?.attractions.find((a) => a.asset.code === selection.asset) : undefined
  const focusZone = selection.kind === "zone" ? selection.zone : (selAsset?.asset.zone ?? null)
  const select = (sel: ParkSelection) =>
    navigate(withFilters(paths.parks(parkCode, sel.kind === "asset" ? { asset: sel.asset } : sel.kind === "zone" ? { zone: sel.zone } : undefined), params))

  // Filters (replace: not part of the history)
  const statusParam = params.get("statut")
  const severityParam = params.get("gravite")
  const filters: AssetFilters = {
    status: statusParam === "ouvert" || statusParam === "maint" || statusParam === "panne" ? statusParam : "",
    severity: severityParam !== null && /^[0-3]$/.test(severityParam) ? (Number(severityParam) as Level) : "",
    query,
  }
  const handleFilters = (patch: Partial<AssetFilters>) => {
    if ("query" in patch) setQuery(patch.query ?? "")
    if (!("status" in patch) && !("severity" in patch)) return
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if ("status" in patch) {
          if (patch.status) next.set("statut", patch.status)
          else next.delete("statut")
        }
        if ("severity" in patch) {
          if (patch.severity === "" || patch.severity === undefined) next.delete("gravite")
          else next.set("gravite", String(patch.severity))
        }
        return next
      },
      { replace: true },
    )
  }
  const handleOpen = (assetCode: string) => navigate(paths.asset(parkCode, assetCode))

  const pins = ph?.attractions.filter((a) => matches(a, filters)) ?? []
  const count = (st: string) => ph?.attractions.filter((a) => a.asset.status === st).length ?? 0
  const ganttZones = (hpark?.zones ?? [])
    .filter((z) => focusZone === null || z.code === focusZone)
    .map((z) => ({ ...z, assets: z.assets.filter((a) => a.ride && (!selAsset || a.code === selAsset.asset.code)) }))
  const scopeLabel = selAsset ? selAsset.asset.name : selection.kind === "zone" ? `${hpark?.zones.find((z) => z.code === focusZone)?.name ?? ""} · ${hpark?.city ?? ""}` : (hpark?.name ?? "")
  const error = plan.error ?? hierarchy.error ?? kpis.error

  return (
    <>
      <PageHeader
        title={hpark?.name ?? plan.data?.name ?? "Parc"}
        titleAside={ph && <HealthChip health={ph.health} />}
        subtitle={
          <div className="vm-row vm-muted vm-ph-facts">
            {ph ? (
              <>
                <span>{ph.park.country} · {ph.park.assets.length} équipements · {ph.attractions.length} attractions · {ph.zones.length} zones</span>
                <span className="vm-row vm-ph-fact"><span className="vm-dot" style={{ background: "var(--st-open)" }} />{count("ouvert")} ouvertes</span>
                <span className="vm-row vm-ph-fact"><span className="vm-dot" style={{ background: "var(--st-maint)" }} />{count("maint")} fermées pour maintenance</span>
                <span className="vm-row vm-ph-fact"><span className="vm-dot" style={{ background: "var(--st-down)" }} />{count("panne")} en panne</span>
              </>
            ) : (
              <span>{error ? "Parc indisponible" : "Chargement du parc…"}</span>
            )}
          </div>
        }
        actions={
          <>
            <Button icon="chevron-left" onClick={() => navigate(paths.group())}>Tous les parcs</Button>
            {selAsset && (
              <Button variant="primary" iconRight="chevron-right" onClick={() => handleOpen(selAsset.asset.code)}>Ouvrir {selAsset.asset.name}</Button>
            )}
          </>
        }
      />
      <div className="vm-panels">
        {ph && <ParkExplorer ph={ph} selection={selection} filters={filters} onFilters={handleFilters} onSelect={select} onOpen={handleOpen} />}
        <div className="vm-center" role="region" aria-label="Zone principale">
          {plan.data && ph ? (
            <ParkSceneView
              plan={plan.data}
              attractions={pins}
              zones={ph.zones}
              months={months}
              selection={selection}
              focusZone={focusZone}
              background={dark ? SCENE_BG.dark : SCENE_BG.light}
              onSelect={select}
              onOpen={handleOpen}
              onMonths={setMonths}
            />
          ) : (
            <section className="vm-scene" aria-label="Scène 3D du parc" aria-busy={!error}>
              <div className="vm-scene-state">
                {error ? (
                  <ErrorState
                    title="Plan du parc indisponible"
                    description="Le plan 3D n'a pas pu être chargé depuis Dataverse."
                    code={error.message}
                    onRetry={() => { void plan.refetch(); void hierarchy.refetch() }}
                  />
                ) : (
                  <>
                    <Spinner label="Chargement du plan du parc" />
                    <span>Chargement du plan du parc…</span>
                  </>
                )}
              </div>
            </section>
          )}
        </div>
        {ph && <ParkDetailPanel ph={ph} selection={selection} months={months} workOrders={workOrders} onSelect={select} onOpen={handleOpen} />}
      </div>
      <Dock
        title="Planning des interventions"
        subtitle={`${scopeLabel} · ${ganttPeriod()}`}
        legend={
          <>
            <WorkOrderLegend />
            <Button variant="ghost" size="sm" onClick={() => navigate(paths.planning(parkCode))}>Ouvrir le planning</Button>
          </>
        }
      >
        <OtGantt
          zones={ganttZones}
          workOrders={workOrders}
          foldAttractions={selection.kind === "park"}
          scopeLabel={scopeLabel}
          onZone={(z) => select({ kind: "zone", zone: z.code })}
          onAsset={(a) => select({ kind: "asset", asset: a.code })}
        />
      </Dock>
    </>
  )
}

/** Keeps the explorer filters when the selection changes. */
function withFilters(url: string, params: URLSearchParams): string {
  const keep = new URLSearchParams()
  for (const k of ["statut", "gravite"]) {
    const v = params.get(k)
    if (v) keep.set(k, v)
  }
  const s = keep.toString()
  return s ? `${url}${url.includes("?") ? "&" : "?"}${s}` : url
}
