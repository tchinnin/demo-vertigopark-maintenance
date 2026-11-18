import { useEffect, useMemo, useRef, useState } from "react"
import * as THREE from "three"
import { Canvas, type ThreeEvent } from "@react-three/fiber"
import { cn } from "@/lib/utils"
import { CameraRig, CAM_DIST, CAM_ELEV, CAM_TARGET } from "./camera-rig"
import { OverlayProjector, type AnchorMap } from "./overlay-projector"
import { PROJECTION_MONTHS, projectionLabel } from "./park-3d.colors"
import { FrameIcon, MinusIcon, PlusIcon, RotateIcon } from "./park-3d.icons"
import type { AssetHealth, ZoneHealth } from "@/lib/hierarchy"
import { HealthGlyph, HealthLegend } from "@/components/health/health"
import type { ParkSelection } from "./park-selection"
import { generateDecor } from "./plan/decor"
import { buildParkScene, zoneGroundColor } from "./plan/park-scene"
import type { ParkPlan } from "./plan/types"

type Props = {
  plan: ParkPlan
  /** Attractions with a pin (after the explorer filters), with their global indicator. */
  attractions: ReadonlyArray<AssetHealth>
  zones: ReadonlyArray<ZoneHealth>
  months: number
  selection: ParkSelection
  /** Zone of the selection (selected zone, or zone of the selected attraction). */
  focusZone: string | null
  /** Countryside fade colour: the scene background (`--sunken`) of the current theme. */
  background: string
  onSelect: (sel: ParkSelection) => void
  onOpen: (code: string) => void
  onMonths: (months: number) => void
}

const TICKS = ["Aujourd'hui", "+3 mois", "+6 mois", "+9 mois", "+12 mois"]

/**
 * Parc — scene panel of the mockup (`section.scene`), whose placeholder is replaced by the low-poly
 * park plan rebuilt from Dataverse. Overlays follow the mockup: global-indicator legend, view buttons,
 * projection, hotspots coloured by the global indicator, zone labels with their glyph, dimming
 * outside the selection.
 */
export function ParkSceneView({ plan, attractions, zones, months, selection, focusZone, background, onSelect, onOpen, onMonths }: Props) {
  const zone = focusZone
  const selected = selection.kind === "asset" ? selection.asset : null
  const zoneHealth = new Map(zones.map((z) => [z.zone.code, z.health]))
  const onZone = (code: string) => onSelect(selection.kind === "zone" && selection.zone === code ? { kind: "park" } : { kind: "zone", zone: code })
  /** Mockup: zones and pins outside the selection at 35 % opacity. */
  const dimZone = (code: string) => selection.kind !== "park" && code !== zone
  const dimAsset = (a: AssetHealth) => (selection.kind === "zone" && a.asset.zone !== zone) || (selection.kind === "asset" && a.asset.code !== selected)
  const [hoverZone, setHoverZone] = useState<string | null>(null)
  const [quarter, setQuarter] = useState(0)
  const [zoom, setZoom] = useState(1)
  const anchors = useRef<AnchorMap>(new Map())
  const invalidate = useRef<(() => void) | null>(null)

  const scene = useMemo(() => buildParkScene(plan, generateDecor(plan), background), [plan, background])

  // Release GPU resources of a replaced scene (park or theme change).
  useEffect(
    () => () => {
      scene.root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose()
          const mats = Array.isArray(o.material) ? o.material : [o.material]
          mats.forEach((m: THREE.Material) => m.dispose())
        }
      })
    },
    [scene],
  )

  // Zone hover / selection: lift the ground tint (three.js materials are an external system).
  useEffect(() => {
    for (const z of plan.zones) {
      const mesh = scene.zoneMeshes.get(z.code)
      if (!mesh || !(mesh.material instanceof THREE.MeshStandardMaterial)) continue
      const base = zoneGroundColor(z.color)
      mesh.material.color.copy(
        z.code === zone ? base.offsetHSL(0, 0.08, 0.1) : z.code === hoverZone ? base.offsetHSL(0, 0.04, 0.05) : base,
      )
    }
  }, [plan, scene, zone, hoverZone])

  // On-demand rendering: request a frame after every React commit so that the HTML overlay and the
  // zone tints are re-projected / redrawn.
  useEffect(() => {
    invalidate.current?.()
  })

  const anchor = (id: string, pos: THREE.Vector3) => (el: HTMLElement | null) => {
    if (el) anchors.current.set(id, { el, pos })
    else anchors.current.delete(id)
  }

  const handleZoneMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const code = e.object.userData.zone
    setHoverZone(typeof code === "string" ? code : null)
  }
  const handleZoneClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    const code = e.object.userData.zone
    if (typeof code === "string") onZone(code)
  }

  return (
    <section className="vm-scene" aria-label="Scène 3D du parc">
      <Canvas
        className="vm-scene-canvas"
        frameloop="demand"
        shadows
        dpr={[1, 2]}
        gl={{ alpha: true }}
        onCreated={(state) => {
          invalidate.current = state.invalidate
        }}
        camera={{ fov: 30, near: 10, far: 6000, position: [0, Math.sin(CAM_ELEV) * CAM_DIST, CAM_TARGET.z + Math.cos(CAM_ELEV) * CAM_DIST] }}
      >
        <fog attach="fog" args={[background, 1700, 3000]} />
        <hemisphereLight args={["#E9E4FF", "#3A3548", 1.6]} />
        <directionalLight
          position={[-420, 620, 300]}
          intensity={2.1}
          color="#FFF3E2"
          castShadow
          shadow-mapSize={[4096, 4096]}
          shadow-camera-left={-700}
          shadow-camera-right={700}
          shadow-camera-top={600}
          shadow-camera-bottom={-600}
          shadow-camera-far={2000}
          shadow-bias={-0.0004}
        />
        <primitive object={scene.root} onPointerMove={handleZoneMove} onPointerOut={() => setHoverZone(null)} onClick={handleZoneClick} />
        <CameraRig quarter={quarter} zoom={zoom} />
        <OverlayProjector anchors={anchors} />
      </Canvas>

      <div className="vm-ovl-layer">
        {attractions.map((a) => {
          const top = scene.assetTops.get(a.asset.code)
          if (!top) return null
          const sel = a.asset.code === selected
          return (
            <div key={a.asset.code} className="vm-anchor" style={{ zIndex: sel ? 3 : 1 }} ref={anchor(a.asset.code, top)}>
              <button
                type="button"
                className={cn("vm-hs", sel && "sel")}
                style={{ opacity: dimAsset(a) ? 0.35 : 1 }}
                onClick={() => onSelect({ kind: "asset", asset: a.asset.code })}
                onDoubleClick={() => onOpen(a.asset.code)}
                aria-label={`${a.asset.name} : ${a.health.level}`}
              >
                <span className="vm-pin" style={{ background: a.health.color }} />
                <span className="vm-hl">{a.asset.name} · {a.health.text}</span>
              </button>
            </div>
          )
        })}
        {plan.zones.map((z) => {
          const h = zoneHealth.get(z.code)
          return (
            <div key={z.id} className="vm-anchor" style={{ zIndex: 4 }} ref={anchor(`zone:${z.code}`, new THREE.Vector3(z.center[0], 62, z.center[1]))}>
              <button type="button" className={cn("vm-zlabel", z.code === zone && selection.kind === "zone" && "sel")} style={{ opacity: dimZone(z.code) ? 0.35 : 1 }} onClick={() => onZone(z.code)} aria-pressed={selection.kind === "zone" && z.code === zone} aria-label={`Sélectionner la zone ${z.name}`}>
                {h ? <HealthGlyph health={h} /> : <span className="vm-dot" style={{ background: z.color }} />}
                {z.name}
              </button>
            </div>
          )
        })}
      </div>

      <div className="vm-float vm-scene-legend">
        <span className="vm-ovl">Indicateur global</span>
        <HealthLegend />
      </div>
      <div className="vm-float vm-row vm-view">
        <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label="Pivoter la vue" onClick={() => setQuarter((q) => q + 1)}><RotateIcon /></button>
        <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label="Zoomer" onClick={() => setZoom((z) => Math.max(0.3, z / 1.35))}><PlusIcon /></button>
        <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label="Dézoomer" onClick={() => setZoom((z) => Math.min(1.4, z * 1.35))}><MinusIcon /></button>
        <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label="Recadrer" onClick={() => { setZoom(1); setQuarter((q) => q - (((q % 4) + 4) % 4)) }}><FrameIcon /></button>
      </div>
      <div className="vm-float vm-proj">
        <div className="vm-row vm-proj-row">
          <span className="vm-ovl">Projection</span>
          <span className="vm-tag vm-proj-tag">{projectionLabel(months)}</span>
          <span className="vm-muted vm-mono vm-proj-date">{PROJECTION_MONTHS[months]}</span>
          <div className="vm-proj-range">
            <input type="range" min={0} max={12} step={1} value={months} onChange={(e) => onMonths(Number(e.target.value))} aria-label="Projection dans le temps, en mois" />
          </div>
          <button type="button" className="vm-btn ghost" onClick={() => onMonths(0)}>Revenir à aujourd'hui</button>
        </div>
        <div className="vm-proj-ticks">{TICKS.map((t) => <span key={t}>{t}</span>)}</div>
      </div>
    </section>
  )
}
