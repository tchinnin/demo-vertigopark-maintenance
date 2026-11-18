import { useState, type CSSProperties } from "react"
import type { HAsset, HZone } from "@/lib/hierarchy"
import type { WorkOrder } from "@/services/kpi.service"
import { cn } from "@/lib/utils"
import { ChevronDownIcon } from "@/components/shell/icons"
import { ganttDays, nowPct, pct, typeSoft, WO_TYPE } from "./gantt.model"
import "./gantt.css"

type Props = {
  /** Zones in scope, with their attractions (already filtered by the selection). */
  zones: ReadonlyArray<HZone>
  workOrders: ReadonlyArray<WorkOrder>
  /** Attraction rows start folded when the whole park is shown (mockup `SK !== 'park'`). */
  foldAttractions: boolean
  /** Shown in the empty state ("… pour Les Abysses · Nantes"). */
  scopeLabel: string
  onZone: (zone: HZone) => void
  onAsset: (asset: HAsset) => void
}

type Row = {
  key: string
  kind: "z" | "e" | "t"
  label: string
  meta?: string
  id?: string
  color?: string
  open?: boolean
  toggle?: () => void
  pick: () => void
  bars: ReadonlyArray<{ key: string; className: string; style: CSSProperties; text?: string }>
}

const ROW = {
  z: { h: 34, pad: 8, fs: 13, fw: 700 },
  e: { h: 32, pad: 26, fs: 13, fw: 600 },
  t: { h: 30, pad: 56, fs: 12.5, fw: 400 },
} as const

const COLS = "340px repeat(14, minmax(0, 1fr))"

/** Hierarchical Gantt Zone › Attraction › Intervention — mockup `dockGantt` (`gtRows`). */
export function OtGantt({ zones, workOrders, foldAttractions, scopeLabel, onZone, onAsset }: Props) {
  const [openState, setOpenState] = useState<Record<string, boolean>>({})
  const days = ganttDays()
  const isOpen = (key: string, dflt: boolean) => openState[key] ?? dflt
  const flip = (key: string, current: boolean) => setOpenState((s) => ({ ...s, [key]: !current }))

  const rows: Row[] = []
  for (const zone of zones) {
    const zoneWos = workOrders.filter((w) => zone.assets.some((a) => a.code === w.asset))
    if (!zoneWos.length) continue
    const zk = `z:${zone.code}`
    const zOpen = isOpen(zk, true)
    const s0 = Math.min(...zoneWos.map((w) => w.day))
    const s1 = Math.max(...zoneWos.map((w) => w.day + w.days))
    rows.push({
      key: zk, kind: "z", label: zone.name, meta: `${zoneWos.length} OT`, open: zOpen, toggle: () => flip(zk, zOpen), pick: () => onZone(zone),
      bars: [{ key: "sum", className: "sum", style: { left: pct(s0), width: pct(s1 - s0) } }],
    })
    if (!zOpen) continue
    for (const asset of zone.assets) {
      const wos = zoneWos.filter((w) => w.asset === asset.code)
      if (!wos.length) continue
      const ek = `e:${asset.code}`
      const eOpen = isOpen(ek, !foldAttractions)
      rows.push({
        key: ek, kind: "e", label: asset.name, meta: `${wos.length} OT`, open: eOpen, toggle: () => flip(ek, eOpen), pick: () => onAsset(asset),
        bars: wos.map((w) => ({ key: w.id, className: "mini", style: { left: pct(w.day), width: pct(w.days), background: WO_TYPE[w.type][1] } })),
      })
      if (!eOpen) continue
      for (const w of wos) {
        const c = WO_TYPE[w.type][1]
        rows.push({
          key: `t:${asset.code}:${w.id}`, kind: "t", label: w.title, id: w.id, color: c, pick: () => onAsset(asset),
          bars: [{ key: "t", className: "task", style: { left: pct(w.day), width: pct(w.days), background: typeSoft(w.type, 22), boxShadow: `inset 3px 0 0 ${c}` }, text: WO_TYPE[w.type][0] }],
        })
      }
    }
  }

  return (
    <div className="vm-gt">
      <div className="vm-gt-head" style={{ gridTemplateColumns: COLS }}>
        <div className="vm-row">Zone · attraction · intervention</div>
        {days.map((d) => (
          <div key={d.key} className={cn("vm-row", d.today && "today", !d.today && d.weekend && "we")}>{d.label}</div>
        ))}
      </div>
      {rows.map((r) => {
        const st = ROW[r.kind]
        return (
          <div key={r.key} className={cn("vm-gr", r.kind)} style={{ height: st.h }}>
            <div className="vm-row vm-gr-label" style={{ paddingLeft: st.pad }}>
              {r.toggle && (
                <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label={`${r.open ? "Replier" : "Déplier"} ${r.label}`} aria-expanded={r.open} onClick={r.toggle}>
                  <ChevronDownIcon style={{ transform: `rotate(${r.open ? 0 : -90}deg)` }} />
                </button>
              )}
              {r.kind === "t" && (
                <>
                  <span className="vm-dot" style={{ background: r.color }} />
                  <span className="vm-mono vm-muted vm-gr-id">{r.id}</span>
                </>
              )}
              <button type="button" className="vm-gr-name" style={{ fontSize: st.fs, fontWeight: st.fw }} onClick={r.pick}>{r.label}</button>
              {r.meta && <span className="vm-muted vm-gr-meta">{r.meta}</span>}
            </div>
            <div className="vm-gr-track">
              {r.bars.map((b) => (
                <div key={b.key} className={cn("vm-gt-bar", b.className)} style={b.style}>{b.text}</div>
              ))}
            </div>
          </div>
        )
      })}
      {rows.length === 0 && <div className="vm-muted vm-gt-empty">Aucune intervention planifiée sur cette période pour {scopeLabel}.</div>}
      <div className="vm-gt-now" style={{ left: `calc(340px + (100% - 340px) * ${(nowPct() / 100).toFixed(4)})` }} />
    </div>
  )
}
