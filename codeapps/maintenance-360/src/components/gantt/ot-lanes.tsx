import type { WorkOrder, WorkOrderType } from "@/services/kpi.service"
import { cn } from "@/lib/utils"
import { ganttDays, nowPct, pct, typeSoft, WO_TYPE } from "./gantt.model"
import "./gantt.css"

const LANES: ReadonlyArray<WorkOrderType> = ["prev", "corr", "regl"]

/** Planning of one attraction, one lane per work-order type — mockup `dockPlanning` (`lanes`). */
export function OtLanes({ workOrders }: { workOrders: ReadonlyArray<WorkOrder> }) {
  const days = ganttDays()
  return (
    <div className="vm-gt">
      <div className="vm-gt-head lanes" style={{ gridTemplateColumns: "170px repeat(14, minmax(0, 1fr))" }}>
        <div className="vm-row">Type</div>
        {days.map((d) => (
          <div key={d.key} className={cn("vm-row", d.today && "today", !d.today && d.weekend && "we")}>{d.label}</div>
        ))}
      </div>
      {LANES.map((t) => {
        const [label, c] = WO_TYPE[t]
        return (
          <div key={t} className="vm-ln">
            <div className="vm-row vm-ln-label"><span className="vm-dot" style={{ background: c }} />{label}</div>
            <div className="vm-gr-track">
              {workOrders.filter((w) => w.type === t).map((w) => (
                <div key={w.id} className="vm-ln-bar" style={{ left: pct(w.day), width: pct(w.days), background: typeSoft(t, 20), boxShadow: `inset 3px 0 0 ${c}` }} title={`${w.id} · ${w.title}`}>
                  <span className="vm-mono">{w.id}</span>{w.title}
                </div>
              ))}
            </div>
          </div>
        )
      })}
      <div className="vm-gt-now" style={{ left: `calc(170px + (100% - 170px) * ${(nowPct() / 100).toFixed(4)})` }} />
    </div>
  )
}

/** Type legend of the dock header (mockup `dockLegend`). */
export function WorkOrderLegend() {
  return (
    <div className="vm-row vm-dock-legend">
      {LANES.map((t) => (
        <span key={t} className="vm-row"><span className="vm-dot" style={{ background: WO_TYPE[t][1] }} />{WO_TYPE[t][0]}</span>
      ))}
    </div>
  )
}
