import { useMemo } from "react"
import { queryOptions, useQuery } from "@tanstack/react-query"
import { hierarchyService } from "@/services/hierarchy.service"
import { kpiService } from "@/services/kpi.service"
import { parkHealth, toHierarchy, type HAsset, type Hierarchy, type ParkHealth } from "@/lib/hierarchy"

export const hierarchyKeys = {
  all: ["hierarchy"] as const,
  kpis: () => ["kpis", "assets"] as const,
  workOrders: (codes: ReadonlyArray<string>) => ["work-orders", codes.join(",")] as const,
}

export const hierarchyOptions = () =>
  queryOptions({
    queryKey: hierarchyKeys.all,
    queryFn: hierarchyService.getAll,
    select: toHierarchy,
    staleTime: 10 * 60_000,
  })

/** Parks, zones and equipment (Dataverse), shared by the shell and the Parcs screens. */
export function useHierarchy() {
  return useQuery(hierarchyOptions())
}

/** Indicator values of every equipment (see services/kpi.service.ts). */
export function useAssetKpis(hierarchy: Hierarchy | undefined) {
  return useQuery({
    queryKey: hierarchyKeys.kpis(),
    queryFn: () => kpiService.getAssetKpis(hierarchy!.parks.flatMap((p) => p.assets)),
    enabled: !!hierarchy,
  })
}

/** Global indicator of every park, zone and attraction. */
export function useParksHealth(months = 0) {
  const h = useHierarchy()
  const k = useAssetKpis(h.data)
  const parks = useMemo<ParkHealth[] | undefined>(
    () => (h.data && k.data ? h.data.parks.map((p) => parkHealth(p, k.data, months)) : undefined),
    [h.data, k.data, months],
  )
  return { hierarchy: h.data, kpis: k.data, parks, updatedAt: h.dataUpdatedAt, isPending: h.isPending || k.isPending, isError: h.isError || k.isError, error: h.error ?? k.error }
}

/** Interventions planned over the next 14 days on the given equipment. */
export function useWorkOrders(codes: ReadonlyArray<string>) {
  return useQuery({
    queryKey: hierarchyKeys.workOrders(codes),
    queryFn: () => kpiService.listWorkOrders(codes),
    enabled: codes.length > 0,
  })
}

/** Wear per part family of one attraction (worst first). */
export function usePartFamilies(asset: HAsset | undefined) {
  const code = asset?.code ?? ""
  const type = asset?.type ?? ""
  const ride = asset?.ride ?? false
  return useQuery({
    queryKey: ["part-families", code, type, ride],
    queryFn: () => kpiService.listPartFamilies({ code, type, ride }),
    enabled: !!asset,
  })
}
