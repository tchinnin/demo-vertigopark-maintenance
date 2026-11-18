import { STATUS, type AssetHealth, type ParkHealth, type ZoneHealth } from "@/lib/hierarchy"
import { soft } from "@/lib/health"
import { rng } from "@/lib/prng"
import { HealthChip, HealthDetail } from "@/components/health/health"
import { usePartFamilies } from "@/components/hierarchy/hierarchy.queries"
import { SidePanel } from "@/components/shell/side-panel"
import { ArrowRightIcon } from "@/components/shell/icons"
import { showWorkOrderCreated } from "@/components/work-order/work-order-toast"
import type { WorkOrder } from "@/services/kpi.service"
import { projectionLabel, wearColor } from "./park-3d.colors"
import type { ParkSelection } from "./park-selection"

type Props = {
  ph: ParkHealth
  selection: ParkSelection
  months: number
  workOrders: ReadonlyArray<WorkOrder>
  onSelect: (sel: ParkSelection) => void
  onOpen: (assetCode: string) => void
}

const TITLE = { park: "Détail du parc", zone: "Détail de la zone", asset: "Détail de l'attraction" } as const
const nf = new Intl.NumberFormat("fr-FR")
const ddmm = (daysFromToday: number) => {
  const d = new Date()
  d.setDate(d.getDate() + daysFromToday)
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })
}

/** Right panel of the Parc screen — mockup `rsPark` / `rsZone` / `rsEq`. */
export function ParkDetailPanel({ ph, selection, months, workOrders, onSelect, onOpen }: Props) {
  const zone = selection.kind === "zone" ? ph.zones.find((z) => z.zone.code === selection.zone) : undefined
  const asset = selection.kind === "asset" ? ph.attractions.find((a) => a.asset.code === selection.asset) : undefined
  const kind = asset ? "asset" : zone ? "zone" : "park"

  return (
    <SidePanel side="right" title={TITLE[kind]} width={360}>
      {asset ? (
        <AttractionDetail a={asset} ph={ph} months={months} workOrders={workOrders.filter((w) => w.asset === asset.asset.code)} onOpen={onOpen} />
      ) : zone ? (
        <ZoneDetail z={zone} ph={ph} onSelect={onSelect} />
      ) : (
        <ParkDetail ph={ph} onSelect={onSelect} />
      )}
    </SidePanel>
  )
}

function AttractionRow({ a, onClick }: { a: AssetHealth; onClick: () => void }) {
  const [st, stC] = STATUS[a.asset.status]
  return (
    <button type="button" className="vm-lrow" onClick={onClick}>
      <span className="vm-row vm-lrow-head"><span style={{ fontWeight: 600 }}>{a.asset.name}</span><span className="vm-row vm-lrow-st"><span className="vm-dot" style={{ background: stC }} />{st}</span></span>
      <HealthChip health={a.health} size="sm" style={{ alignSelf: "flex-start" }} />
    </button>
  )
}

function ParkDetail({ ph, onSelect }: { ph: ParkHealth; onSelect: (s: ParkSelection) => void }) {
  return (
    <>
      <div className="vm-sec">
        <div>
          <div className="vm-disp vm-h3">{ph.park.name}</div>
          <div className="vm-muted vm-h3-sub">{ph.park.country} · {ph.zones.length} zones · {ph.attractions.length} attractions</div>
        </div>
      </div>
      <div className="vm-sec">
        <div className="vm-ovl">Indicateur global du parc</div>
        <HealthChip health={ph.health} size="lg" />
        <HealthDetail health={ph.health} />
      </div>
      <div className="vm-sec">
        <div className="vm-ovl">Zones</div>
        <div className="vm-list">
          {ph.zones.map((z) => (
            <button key={z.zone.code} type="button" className="vm-lrow" onClick={() => onSelect({ kind: "zone", zone: z.zone.code })}>
              <span className="vm-row vm-lrow-head"><span style={{ fontWeight: 600 }}>{z.zone.name}</span><span className="vm-muted" style={{ marginLeft: "auto", fontSize: 12 }}>{z.attractions.length} attractions</span></span>
              <HealthChip health={z.health} size="sm" style={{ alignSelf: "flex-start" }} />
            </button>
          ))}
        </div>
      </div>
    </>
  )
}

function ZoneDetail({ z, ph, onSelect }: { z: ZoneHealth; ph: ParkHealth; onSelect: (s: ParkSelection) => void }) {
  return (
    <>
      <div className="vm-sec">
        <div>
          <div className="vm-disp vm-h3">{z.zone.name}</div>
          <div className="vm-muted vm-h3-sub">{z.attractions.length} attractions · {ph.park.name}</div>
        </div>
      </div>
      <div className="vm-sec">
        <div className="vm-ovl">Indicateur global de la zone</div>
        <HealthChip health={z.health} size="lg" />
        <HealthDetail health={z.health} />
        <div className="vm-muted vm-note">Agrégation : disponibilité et usure moyennes des attractions, somme des OT en retard.</div>
      </div>
      <div className="vm-sec">
        <div className="vm-ovl">Attractions de la zone</div>
        <div className="vm-list">
          {z.attractions.map((a) => <AttractionRow key={a.asset.code} a={a} onClick={() => onSelect({ kind: "asset", asset: a.asset.code })} />)}
        </div>
      </div>
      <button type="button" className="vm-btn block" style={{ marginTop: 16 }} onClick={() => onSelect({ kind: "park" })}>Revenir à tout le parc</button>
    </>
  )
}

function AttractionDetail({ a, ph, months, workOrders, onOpen }: { a: AssetHealth; ph: ParkHealth; months: number; workOrders: ReadonlyArray<WorkOrder>; onOpen: (code: string) => void }) {
  const { data: families = [] } = usePartFamilies(a.asset)
  const [st, stC] = STATUS[a.asset.status]
  const zoneName = ph.zones.find((z) => z.zone.code === a.asset.zone)?.zone.name ?? ""
  const next = workOrders[0]
  // TEMPORARY fixture until inspections are read from Dataverse (WorkOrder of type preventive, closed).
  const lastInspection = ddmm(-(2 + Math.floor(rng(`insp:${a.asset.code}`)() * 12)))

  return (
    <>
      <div className="vm-sec">
        <div>
          <div className="vm-row" style={{ gap: 8 }}><span className="vm-disp vm-h3">{a.asset.name}</span><span className="vm-mono vm-muted">{a.asset.code}</span></div>
          <div className="vm-muted vm-h3-sub">{zoneName} · {ph.park.name}</div>
        </div>
        <div className="vm-row" style={{ gap: 6 }}>
          <span className="vm-tag" style={{ background: soft(stC), color: stC }}><span className="vm-dot" style={{ background: stC }} />{st}</span>
        </div>
      </div>
      <div className="vm-sec">
        <div className="vm-ovl">Indicateur global</div>
        <HealthChip health={a.health} size="lg" />
        <HealthDetail health={a.health} />
        <div className="vm-muted" style={{ fontSize: 12 }}>Usure projetée à {projectionLabel(months)}</div>
      </div>
      <div className="vm-sec">
        <dl className="vm-kv">
          <dt>Dernière inspection</dt><dd>{lastInspection}</dd>
          <dt>Prochain OT</dt><dd>{next ? <><span className="vm-mono">{next.id}</span> · {ddmm(next.day)}</> : "—"}</dd>
          <dt>Cycles par jour</dt><dd className="vm-num">{a.asset.dailyCycles !== undefined ? nf.format(a.asset.dailyCycles) : "—"}</dd>
        </dl>
      </div>
      <div className="vm-sec">
        <div className="vm-ovl">Pièces critiques</div>
        {families.slice(0, 3).map((p) => (
          <div key={p.family}>
            <div className="vm-row" style={{ fontSize: 13 }}><span style={{ flex: 1 }}>{p.label}</span><span className="vm-num" style={{ fontWeight: 600, color: wearColor(p.wear) }}>{p.wear} %</span></div>
            <div className="vm-bar" style={{ marginTop: 5 }}><div style={{ width: `${p.wear}%`, background: wearColor(p.wear) }} /></div>
          </div>
        ))}
      </div>
      <div className="vm-row vm-actions">
        <button type="button" className="vm-btn pri fill" onClick={() => onOpen(a.asset.code)}>Ouvrir l'attraction<ArrowRightIcon /></button>
        <button type="button" className="vm-btn" onClick={() => showWorkOrderCreated(a.asset.name)}>Créer un OT</button>
      </div>
    </>
  )
}
