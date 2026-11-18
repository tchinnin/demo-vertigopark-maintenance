import type { AssetStatus, AssetHealth } from "@/lib/hierarchy"
import type { Level } from "@/lib/health"

/** Explorer filters, kept in the URL (`?statut=…&gravite=…`). */
export type AssetFilters = {
  status: AssetStatus | ""
  /** Global indicator level 0–3, or "" for all. */
  severity: Level | ""
  /** Free text on the attraction name or code (not in the URL). */
  query: string
}

export function matches(a: AssetHealth, f: AssetFilters): boolean {
  const q = f.query.trim().toLocaleLowerCase("fr")
  return (
    (!f.status || a.asset.status === f.status) &&
    (f.severity === "" || a.health.lv === f.severity) &&
    (!q || a.asset.name.toLocaleLowerCase("fr").includes(q) || a.asset.code.toLocaleLowerCase("fr").includes(q))
  )
}
