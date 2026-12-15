import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { PageHeader } from "@/components/shell/page-header"
import { SidePanel } from "@/components/shell/side-panel"
import { Dock } from "@/components/shell/dock"
import { ParkMap } from "@/components/group/park-map"
import { HealthChip, HealthLegend, IndicatorChip } from "@/components/health/health"
import { useParksHealth } from "@/components/hierarchy/hierarchy.queries"
import { bySeverity } from "@/lib/health"
import type { ParkHealth } from "@/lib/hierarchy"
import { paths } from "@/lib/routes"
import { Button, DataGrid, SegmentedControl, type DataGridColumn } from "@tchinnin-demo-vertigo/ui"
import "@/components/group/group.css"

/** Mockup `periods`. The indicator fixtures do not depend on the period yet. */
const PERIODS = [
  ["jour", "Aujourd'hui", "aujourd'hui"],
  ["7j", "7 jours", "7 derniers jours"],
  ["30j", "30 jours", "30 derniers jours"],
  ["12m", "12 mois", "12 derniers mois"],
] as const
type Period = (typeof PERIODS)[number][0]

type ParkRow = ParkHealth & { id: string }
const indicator = (k: number) => (p: ParkRow) => <IndicatorChip ind={p.health.inds[k]!} />

/** "Tous les parcs" — design system DataGrid, sortable, a click opens the park. */
const PARK_COLUMNS: DataGridColumn<ParkRow>[] = [
  { key: "name", header: "Parc", sortable: true, sortValue: (p) => p.park.name, render: (_, p) => <><span className="vm-tr-name">{p.park.name}</span> <span className="vm-muted vm-tr-meta">· {p.park.country}</span></> },
  { key: "health", header: "Indicateur global", width: "22%", sortable: true, sortValue: (p) => -p.health.lv, render: (_, p) => <HealthChip health={p.health} /> },
  { key: "dispo", header: "Disponibilité 30 j", sortable: true, sortValue: (p) => p.kpi.dispo, render: (_, p) => indicator(0)(p) },
  { key: "wear", header: "Usure moyenne", sortable: true, sortValue: (p) => p.kpi.wear, render: (_, p) => indicator(1)(p) },
  { key: "late", header: "OT en retard", sortable: true, sortValue: (p) => p.kpi.late, render: (_, p) => indicator(2)(p) },
  { key: "assets", header: "Équipements", align: "right", width: 120, sortable: true, sortValue: (p) => p.park.assets.length, render: (_, p) => nf.format(p.park.assets.length) },
  { key: "attractions", header: "Attractions", align: "right", width: 110, sortable: true, sortValue: (p) => p.attractions.length, render: (_, p) => p.attractions.length },
]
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
            <SegmentedControl
              label="Période"
              size="sm"
              value={period}
              onChange={(v) => setPeriod(v as Period)}
              options={PERIODS.map(([value, label]) => ({ value, label }))}
            />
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
            <Button className="vm-risks-all" onClick={() => navigate(paths.parks(top10[0]!.park.code))}>
              Voir tous les équipements à risque
            </Button>
          )}
        </SidePanel>
      </div>
      <Dock title="Tous les parcs" subtitle={`${rows.length} parcs · triés par gravité · ${periodLabel}`}>
        <DataGrid<ParkRow>
          label="Tous les parcs"
          columns={PARK_COLUMNS}
          rows={rows.map((p) => ({ id: p.park.code, ...p }))}
          rowKey="id"
          loading={isPending}
          error={isError ? { title: "Parcs indisponibles", description: "Les parcs n'ont pas pu être chargés depuis Dataverse." } : null}
          onRowClick={(p) => navigate(paths.parks(p.park.code))}
          maxHeight="100%"
          footer={false}
        />
      </Dock>
    </>
  )
}
