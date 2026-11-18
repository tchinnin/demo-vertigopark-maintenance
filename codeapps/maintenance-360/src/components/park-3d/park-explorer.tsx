import { useState } from "react"
import { cn } from "@/lib/utils"
import { LEVELS, type Level } from "@/lib/health"
import { STATUS, type ParkHealth } from "@/lib/hierarchy"
import { HealthChip } from "@/components/health/health"
import { SidePanel } from "@/components/shell/side-panel"
import { ChevronDownIcon, ParksIcon } from "@/components/shell/icons"
import { FilterChip } from "./filter-chip"
import { SearchIcon } from "./park-3d.icons"
import { matches, type AssetFilters } from "./park-3d.filters"
import type { ParkSelection } from "./park-selection"

type Props = {
  ph: ParkHealth
  selection: ParkSelection
  filters: AssetFilters
  onFilters: (patch: Partial<AssetFilters>) => void
  onSelect: (sel: ParkSelection) => void
  onOpen: (assetCode: string) => void
}

const SEVERITY_OPTIONS = [{ value: "", label: "Toutes" }, ...LEVELS.map(([label], i) => ({ value: String(i), label }))]
const STATUS_OPTIONS = [{ value: "", label: "Tous" }, ...Object.entries(STATUS).map(([value, [label]]) => ({ value, label }))]

/** Left panel "Explorer le parc" — mockup screen `parcs`: whole park, zone cards, attraction rows. */
export function ParkExplorer({ ph, selection, filters, onFilters, onSelect, onOpen }: Props) {
  const [folded, setFolded] = useState<Record<string, boolean>>({})
  const filtering = filters.status !== "" || filters.severity !== "" || filters.query.trim() !== ""
  const allFolded = ph.zones.every((z) => folded[z.zone.code])

  return (
    <SidePanel side="left" title="Explorer le parc" width={340}>
      <div className="vm-fld vm-xp-fld">
        <SearchIcon />
        <input placeholder="Filtrer les attractions" aria-label="Filtrer les attractions" value={filters.query} onChange={(e) => onFilters({ query: e.target.value })} />
      </div>
      <div className="vm-row vm-xp-chips">
        <FilterChip label="Statut" value={filters.status} options={STATUS_OPTIONS} onChange={(v) => onFilters({ status: v === "ouvert" || v === "maint" || v === "panne" ? v : "" })} />
        <FilterChip label="Gravité" value={String(filters.severity)} options={SEVERITY_OPTIONS} onChange={(v) => onFilters({ severity: v === "" ? "" : (Number(v) as Level) })} />
        <button type="button" className="vm-chip-f vm-xp-fold" onClick={() => setFolded(allFolded ? {} : Object.fromEntries(ph.zones.map((z) => [z.zone.code, true])))}>
          {allFolded ? "Tout déplier" : "Tout replier"}
        </button>
      </div>
      <button type="button" className={cn("vm-lrow vm-xp-park", selection.kind === "park" && "sel")} onClick={() => onSelect({ kind: "park" })}>
        <ParksIcon className="vm-muted" />
        <span className="vm-xp-park-name">Tout le parc</span>
        <span className="vm-muted vm-xp-park-meta">{ph.zones.length} zones · {ph.attractions.length} attractions</span>
      </button>
      <div className="vm-xp-zones">
        {ph.zones.map((z) => {
          const items = z.attractions.filter((a) => matches(a, filters))
          if (filtering && items.length === 0) return null
          const open = !folded[z.zone.code]
          const sel = selection.kind === "zone" && selection.zone === z.zone.code
          return (
            <div key={z.zone.code} className="vm-xp-zone">
              <div className={cn("vm-row vm-xp-zone-h", sel && "vm-zsel")}>
                <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label={`${open ? "Replier" : "Déplier"} ${z.zone.name}`} aria-expanded={open} onClick={() => setFolded((f) => ({ ...f, [z.zone.code]: open }))}>
                  <ChevronDownIcon style={{ transform: `rotate(${open ? 0 : -90}deg)`, transition: "transform 180ms" }} />
                </button>
                <button type="button" className="vm-xp-zone-pick" onClick={() => onSelect({ kind: "zone", zone: z.zone.code })}>
                  <span className="vm-row vm-xp-zone-title"><span className="vm-xp-zone-name">{z.zone.name}</span><span className="vm-muted vm-xp-zone-n">{z.attractions.length} attractions</span></span>
                  <HealthChip health={z.health} style={{ alignSelf: "flex-start" }} />
                </button>
              </div>
              {open && (
                <div className="vm-xp-items">
                  {items.map((a) => {
                    const [st, stC] = STATUS[a.asset.status]
                    const isSel = selection.kind === "asset" && selection.asset === a.asset.code
                    return (
                      <button key={a.asset.code} type="button" className={cn("vm-lrow vm-xp-item", isSel && "sel")} onClick={() => onSelect({ kind: "asset", asset: a.asset.code })} onDoubleClick={() => onOpen(a.asset.code)}>
                        <span className="vm-row vm-xp-item-h">
                          <span className="vm-xp-item-name">{a.asset.name}</span>
                          <span className="vm-row vm-xp-item-st"><span className="vm-dot" style={{ background: stC }} />{st}</span>
                        </span>
                        <HealthChip health={a.health} size="sm" style={{ alignSelf: "flex-start" }} />
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </SidePanel>
  )
}
