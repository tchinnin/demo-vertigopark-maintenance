import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { PageHeader } from "@/components/shell/page-header"
import { SidePanel } from "@/components/shell/side-panel"
import { Dock } from "@/components/shell/dock"
import { ParkMap } from "@/components/group/park-map"
import { HealthChip, HealthLegend, IndicatorChip } from "@/components/health/health"
import { useParksHealth } from "@/components/hierarchy/hierarchy.queries"
import { bySeverity } from "@/lib/health"
import { paths } from "@/lib/routes"
import { cn } from "@/lib/utils"
import "@/components/group/group.css"

/** Mockup `periods`. The indicator fixtures do not depend on the period yet. */
const PERIODS = [
  ["jour", "Aujourd'hui", "aujourd'hui"],
  ["7j", "7 jours", "7 derniers jours"],
  ["30j", "30 jours", "30 derniers jours"],
  ["12m", "12 mois", "12 derniers mois"],
] as const
type Period = (typeof PERIODS)[number][0]

const PARK_COLS = "minmax(0,1.3fr) minmax(0,1.6fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) 110px 100px"
const nf = new Intl.NumberFormat("fr-FR")
const hhmm = (t: number) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })

/**
 * Parcs — mockup screen `groupe`: Europe map of the parks with their global indicator, Top 10
 * attractions at risk, table of all parks sorted by severity.
 */
export default function GroupPage() {
  const navigate = useNavigate()
  const [period, setPeriod] = useState<Period>("30j")
  const { parks, updatedAt, isPending, isError } = useParksHealth()

  const equipment = parks?.reduce((n, p) => n + p.park.assets.length, 0) ?? 0
  const top10 = (parks ?? [])
    .flatMap((p) => p.attractions.map((a) => ({ ...a, park: p.park })))
    .sort((a, b) => bySeverity(a.health, b.health) || b.kpi.wear - a.kpi.wear)
    .slice(0, 10)
  const rows = [...(parks ?? [])].sort((a, b) => bySeverity(a.health, b.health))
  const periodLabel = PERIODS.find((p) => p[0] === period)![2]

  return (
    <>
      <PageHeader
        variant="groupe"
        title="Parcs"
        subtitle={
          <div className="vm-muted vm-sub">
            {parks ? `${parks.length} parcs · ${nf.format(equipment)} équipements · mis à jour à ${hhmm(updatedAt)}` : isError ? "Parcs indisponibles" : "Chargement des parcs…"}
          </div>
        }
        actions={
          <>
            <div className="vm-row vm-ph-levels"><HealthLegend /></div>
            <div className="vm-seg" role="group" aria-label="Période">
              {PERIODS.map(([key, label]) => (
                <button key={key} type="button" className={cn(period === key && "on")} aria-pressed={period === key} onClick={() => setPeriod(key)}>{label}</button>
              ))}
            </div>
          </>
        }
      />
      <div className="vm-panels">
        <div className="vm-center" role="region" aria-label="Zone principale">
          <ParkMap parks={parks} isPending={isPending} isError={isError} />
        </div>
        <SidePanel side="right" title="Top 10 équipements à risque" width={400}>
          <div className="vm-risks">
            {top10.map((t, i) => (
              <Link key={t.asset.code} to={paths.parks(t.park.code, { asset: t.asset.code })} className="vm-lrow vm-risk">
                <span className="vm-mono vm-muted vm-risk-rank">{String(i + 1).padStart(2, "0")}</span>
                <span className="vm-risk-body">
                  <span className="vm-row" style={{ gap: 8 }}>
                    <span className="vm-risk-name">{t.asset.name}</span>
                    <span className="vm-muted vm-risk-city">{t.park.city}</span>
                  </span>
                  <HealthChip health={t.health} className="vm-risk-chip" />
                  <span className="vm-risk-more">
                    {t.health.inds.map((ind) => <IndicatorChip key={ind.k} ind={ind} withKey slim />)}
                  </span>
                </span>
              </Link>
            ))}
          </div>
          {top10[0] && (
            <button type="button" className="vm-btn block vm-risks-all" onClick={() => navigate(paths.parks(top10[0]!.park.code))}>
              Voir tous les équipements à risque
            </button>
          )}
        </SidePanel>
      </div>
      <Dock title="Tous les parcs" subtitle={`${rows.length} parcs · triés par gravité · ${periodLabel}`}>
        <div className="vm-th" style={{ gridTemplateColumns: PARK_COLS }}>
          <span>Parc</span><span>Indicateur global</span><span>Disponibilité 30 j</span><span>Usure moyenne</span><span>OT en retard</span>
          <span className="r">Équipements</span><span className="r">Attractions</span>
        </div>
        {rows.map((p) => (
          <button key={p.park.code} type="button" className="vm-tr park" style={{ gridTemplateColumns: PARK_COLS }} onClick={() => navigate(paths.parks(p.park.code))}>
            <span className="vm-cell"><span className="vm-tr-name">{p.park.name}</span> <span className="vm-muted vm-tr-meta">· {p.park.country}</span></span>
            <span><HealthChip health={p.health} /></span>
            {p.health.inds.map((ind) => <span key={ind.k}><IndicatorChip ind={ind} /></span>)}
            <span className="vm-num r">{nf.format(p.park.assets.length)}</span>
            <span className="vm-num r">{p.attractions.length}</span>
          </button>
        ))}
      </Dock>
    </>
  )
}
