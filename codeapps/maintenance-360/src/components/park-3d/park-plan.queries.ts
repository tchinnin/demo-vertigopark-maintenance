import { queryOptions, useQuery } from "@tanstack/react-query"
import { parkPlanService } from "@/services/park-plan.service"
import { toParkPlan } from "./park-plan.mappers"

export const parkPlanKeys = {
  all: ["park-plan"] as const,
  detail: (code: string) => [...parkPlanKeys.all, code] as const,
}

export const parkPlanOptions = (code: string) =>
  queryOptions({
    queryKey: parkPlanKeys.detail(code),
    queryFn: () => parkPlanService.getByCode(code),
    select: toParkPlan,
    staleTime: 5 * 60_000,
  })

/** Plan of one park for the 3D map: site, zones, assets (Dataverse). */
export function useParkPlan(code: string) {
  return useQuery(parkPlanOptions(code))
}
