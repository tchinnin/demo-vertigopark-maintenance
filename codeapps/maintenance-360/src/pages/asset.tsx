import { useMemo, useState } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router-dom"
import { PageHeader } from "@/components/shell/page-header"
import { SidePanel } from "@/components/shell/side-panel"
import { Dock } from "@/components/shell/dock"
import { HistoryIcon, PlusIcon } from "@/components/shell/icons"
import { useHierarchy, usePartFamilies, useWorkOrders } from "@/components/hierarchy/hierarchy.queries"
import { useAssetTypeModel } from "@/components/ride-3d/asset-type-model.queries"
import { RideScene } from "@/components/ride-3d/ride-scene"
import { PartsTree } from "@/components/ride-3d/parts-tree"
import { PartSheet } from "@/components/ride-3d/part-sheet"
import { toPieces, toTree } from "@/components/ride-3d/ride-parts"
import type { RideModelIndex } from "@/components/ride-3d/ride-model"
import { OtLanes, WorkOrderLegend } from "@/components/gantt/ot-lanes"
import { ganttPeriod } from "@/components/gantt/gantt.model"
import { showWorkOrderCreated } from "@/components/work-order/work-order-toast"
import { STATUS } from "@/lib/hierarchy"
import { soft } from "@/lib/health"
import { paths } from "@/lib/routes"
import { useTheme } from "@/hooks/use-theme"

/** Ground disc of the 3D studio per theme (`--surface`). */
const GROUND = { dark: "#17151F", light: "#FFFFFF" } as const
const nf = new Intl.NumberFormat("fr-FR")
const PIECE_PARAM = "piece"

/**
 * Attraction — mockup screen `equipement`: header, "Arbre des pièces" (technical composition from
 * the model's parts), 3D model of the attraction (exploded view, wear colours), "Fiche pièce", and the
 * attraction's planning dock (one lane per work-order type). Selected part in the URL (`?piece=`).
 */
export default function AssetPage() {
  const { parkId = "", assetId = "" } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [index, setIndex] = useState<RideModelIndex | null>(null)
  const { theme } = useTheme()
  const dark = theme === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : theme === "dark"

  const { data: hierarchy, isError } = useHierarchy()
  const park = hierarchy?.park(parkId)
  const asset = park?.assets.find((a) => a.code === assetId)
  const zone = park?.zones.find((z) => z.code === asset?.zone)
  const model = useAssetTypeModel(asset?.ride ? asset.type : null)
  const { data: families } = usePartFamilies(asset)
  const codes = useMemo(() => (asset ? [asset.code] : []), [asset])
  const { data: workOrders = [] } = useWorkOrders(codes)

  const pieces = useMemo(() => (asset && index && families ? toPieces(asset.code, index, families) : []), [asset, index, families])
  const tree = useMemo(() => toTree(asset?.name ?? "", pieces), [asset, pieces])
  const wear = useMemo(() => (pieces.length ? Object.fromEntries(pieces.map((p) => [p.name, p.wear])) : null), [pieces])
  const worst = pieces.reduce<(typeof pieces)[number] | undefined>((w, p) => (!w || p.wear > w.wear ? p : w), undefined)
  const selected = pieces.find((p) => p.name === params.get(PIECE_PARAM)) ?? worst

  const select = (name: string | null) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (name) next.set(PIECE_PARAM, name)
      else next.delete(PIECE_PARAM)
      return next
    }, { replace: true })

  const status = asset ? STATUS[asset.status] : undefined
  const year = asset?.commissioned ? new Date(asset.commissioned).getFullYear() : undefined
  const sceneStatus = !asset
    ? isError ? "Attraction indisponible" : hierarchy ? `Attraction introuvable : ${assetId}` : "Chargement de l'attraction…"
    : !asset.ride ? "Pas de modèle 3D pour cet équipement technique"
    : model.isError ? `Modèle 3D indisponible : ${model.error.message}`
    : !index ? "Chargement du modèle 3D…" : null

  return (
    <>
      <PageHeader
        title={asset?.name ?? assetId}
        titleAside={
          asset && status && (
            <>
              <span className="vm-mono vm-muted">{asset.code}</span>
              <span className="vm-tag" style={{ background: soft(status[1]), color: status[1] }}><span className="vm-dot" style={{ background: status[1] }} />{status[0]}</span>
            </>
          )
        }
        subtitle={
          <div className="vm-muted vm-sub-4">
            {asset ? [zone?.name, park?.name, asset.typeName.toLocaleLowerCase("fr"), year && `mis en service en ${year}`, asset.dailyCycles !== undefined && `${nf.format(asset.dailyCycles)} cycles par jour`].filter(Boolean).join(" · ") : "…"}
          </div>
        }
        actions={
          <>
            <button type="button" className="vm-btn"><HistoryIcon />Historique</button>
            <button type="button" className="vm-btn pri" disabled={!asset} onClick={() => asset && showWorkOrderCreated(asset.name)}><PlusIcon />Créer un ordre de travail</button>
          </>
        }
      />
      <div className="vm-panels">
        <SidePanel side="left" title="Arbre des pièces" count={pieces.length ? `${pieces.length} pièces` : undefined} width={288} padding={12}>
          {pieces.length > 0 && <PartsTree tree={tree} selected={selected} onSelect={select} />}
        </SidePanel>
        <div className="vm-center" role="region" aria-label="Zone principale">
          <RideScene scene={model.data?.scene} status={sceneStatus} wear={wear} selected={selected?.name ?? null} ground={dark ? GROUND.dark : GROUND.light} onSelect={select} onReady={setIndex} />
        </div>
        <SidePanel side="right" title="Fiche pièce" width={360}>
          {selected && asset && <PartSheet piece={selected} assetName={asset.name} />}
        </SidePanel>
      </div>
      <Dock
        title="Planning"
        subtitle={`${asset?.name ?? ""} · ${ganttPeriod()}`}
        collapsible={false}
        legend={
          <>
            <WorkOrderLegend />
            <button type="button" className="vm-btn ghost" onClick={() => navigate(paths.planning(parkId))}>Ouvrir le planning</button>
          </>
        }
      >
        <OtLanes workOrders={workOrders} />
      </Dock>
    </>
  )
}
