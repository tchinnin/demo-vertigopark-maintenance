import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react"
import { useNavigate } from "react-router-dom"
import { paths } from "@/lib/routes"
import type { ParkHealth } from "@/lib/hierarchy"
import { HealthChip, HealthDetail, HealthGlyph } from "@/components/health/health"
import { BORDERS, COASTLINE, GRATICULE, LAND, LAND_DOTS } from "./europe-basemap.data"
import { MAP_HEIGHT, MAP_WIDTH, project } from "./europe-projection"
import "./park-map.css"

/*
 * Parcs — "Carte des parcs" panel (mockup `project/Main.dc.html`, section aria-label "Carte des
 * parcs"). The mockup placeholder "Carte de l'Europe" is replaced by the Europe basemap designed in
 * the Claude artifact "vertigo-carte-europe.svg"; the park markers are the mockup ones (`.mk`: pin in
 * the colour of the global indicator, city + 3-bar glyph, hover card with the 3 indicators).
 */

type Marker = { ph: ParkHealth; x: number; y: number }

/** Parks whose label goes on the left of the pin (too close to a neighbour). */
const LABEL_LEFT = new Set(["PARC-03"])
type Fit = { cx: number; cy: number; w: number; h: number }

function toMarkers(parks: ReadonlyArray<ParkHealth>): Marker[] {
  return parks.flatMap((ph) => {
    const { lon, lat } = ph.park
    if (lon === undefined || lat === undefined) return []
    const [x, y] = project(lon, lat)
    return [{ ph, x, y }]
  })
}

/** Whole basemap: framing used while the parks load. */
const FIT_ALL: Fit = { cx: MAP_WIDTH / 2, cy: MAP_HEIGHT / 2, w: MAP_WIDTH, h: MAP_HEIGHT }

/** Area that must stay visible at zoom 1: every marker plus room for its labels. */
function fitOf(markers: Marker[]): Fit {
  if (markers.length === 0) return FIT_ALL
  const xs = markers.map((m) => m.x)
  const ys = markers.map((m) => m.y)
  const x0 = Math.min(...xs) - 60
  const x1 = Math.max(...xs) + 170
  const y0 = Math.min(...ys) - 50
  const y1 = Math.max(...ys) + 60
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 }
}

const ZOOM_MIN = 1
const ZOOM_MAX = 4
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Zoom and centre; the user-chosen view is `null` until they zoom or pan (initial framing = fit on the parks). */
type View = { zoom: number; cx: number; cy: number }

/** viewBox for a container of size w × h: fit grown to the container ratio, kept on the basemap when it fits. */
function viewBox(fit: Fit, view: View, w: number, h: number) {
  const ratio = w > 0 && h > 0 ? w / h : MAP_WIDTH / MAP_HEIGHT
  let bw = fit.w
  let bh = fit.h
  if (bw / bh < ratio) bw = bh * ratio
  else bh = bw / ratio
  bw /= view.zoom
  bh /= view.zoom
  let x = view.cx - bw / 2
  let y = view.cy - bh / 2
  x = bw <= MAP_WIDTH ? clamp(x, 0, MAP_WIDTH - bw) : (MAP_WIDTH - bw) / 2
  y = bh <= MAP_HEIGHT ? clamp(y, 0, MAP_HEIGHT - bh) : (MAP_HEIGHT - bh) / 2
  return { x, y, w: bw, h: bh }
}

function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return
      const { width, height } = entry.contentRect
      setSize({ w: width, h: height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}

type Props = { parks: ReadonlyArray<ParkHealth> | undefined; isPending: boolean; isError: boolean }

/** Mockup `ttPos`: card below the marker in the top 40 %, above otherwise; pushed inwards near the edges. */
function cardPosition(xPct: number, yPct: number) {
  const v = yPct < 40 ? { top: 30 } : { bottom: 30 }
  const h = xPct > 70 ? { right: -6 } : xPct < 22 ? { left: -6 } : { left: "50%", transform: "translateX(-50%)" }
  return { ...v, ...h }
}

export function ParkMap({ parks, isPending, isError }: Props) {
  const navigate = useNavigate()
  const [userView, setUserView] = useState<View | null>(null)
  const [stageRef, size] = useElementSize<HTMLDivElement>()
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)

  const markers = useMemo(() => toMarkers(parks ?? []), [parks])
  const fit = useMemo(() => fitOf(markers), [markers])
  const view: View = userView ?? { zoom: 1, cx: fit.cx, cy: fit.cy }
  const box = viewBox(fit, view, size.w, size.h)

  const zoomBy = (f: number) =>
    setUserView({ zoom: clamp(view.zoom * f, ZOOM_MIN, ZOOM_MAX), cx: box.x + box.w / 2, cy: box.y + box.h / 2 })

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || size.w === 0) return
    const k = box.w / size.w
    const dx = (e.clientX - d.x) * k
    const dy = (e.clientY - d.y) * k
    drag.current = { id: d.id, x: e.clientX, y: e.clientY }
    // Start from the clamped box so panning never accumulates past the basemap edges.
    setUserView({
      zoom: view.zoom,
      cx: clamp(box.x + box.w / 2 - dx, 0, MAP_WIDTH),
      cy: clamp(box.y + box.h / 2 - dy, 0, MAP_HEIGHT),
    })
  }
  const endDrag = () => {
    drag.current = null
  }

  /** Basemap coordinates → stage pixels (the viewBox has the stage ratio). */
  const toPx = (x: number, y: number) => ({ left: ((x - box.x) / box.w) * size.w, top: ((y - box.y) / box.h) * size.h })

  return (
    <section className="vm-pnl vm-map-pnl" aria-label="Carte des parcs">
      <div className="vm-pnl-h">
        <h2>Carte des parcs</h2>
        <span className="vm-muted vm-pnl-h-meta" aria-live="polite">
          {isPending ? "Europe · chargement…" : isError ? "Europe · parcs indisponibles" : "Europe · survolez un parc pour le détail de ses 3 indicateurs"}
        </span>
        <div className="vm-grow" />
      </div>

      <div ref={stageRef} className="vm-map-stage">
        <svg
          className="vm-map-svg"
          aria-hidden="true"
          viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <defs>
            <radialGradient id="vm-map-vignette" cx="50%" cy="48%" r="70%">
              <stop offset="0" className="vm-map-sea-0" />
              <stop offset="1" className="vm-map-sea-1" />
            </radialGradient>
            {/* Edge fades: the basemap stops at 1440 × 1000; a wider panel shows plain sea around it. */}
            <linearGradient id="vm-map-fade-x" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={MAP_WIDTH} y2="0">
              <stop offset="0" stopColor="#000" />
              <stop offset=".05" stopColor="#fff" />
              <stop offset=".95" stopColor="#fff" />
              <stop offset="1" stopColor="#000" />
            </linearGradient>
            <linearGradient id="vm-map-fade-y" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={MAP_HEIGHT}>
              <stop offset="0" stopColor="#000" />
              <stop offset=".07" stopColor="#fff" />
              <stop offset=".93" stopColor="#fff" />
              <stop offset="1" stopColor="#000" />
            </linearGradient>
            <mask id="vm-map-mask-x" maskUnits="userSpaceOnUse" x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT}>
              <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#vm-map-fade-x)" />
            </mask>
            <mask id="vm-map-mask-y" maskUnits="userSpaceOnUse" x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT}>
              <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#vm-map-fade-y)" />
            </mask>
          </defs>
          <g mask="url(#vm-map-mask-x)">
            <g mask="url(#vm-map-mask-y)">
              <rect className="vm-map-sea" width={MAP_WIDTH} height={MAP_HEIGHT} />
              <path className="vm-map-graticule" d={GRATICULE} />
              <path className="vm-map-land" d={LAND} />
              <path className="vm-map-dots" d={LAND_DOTS} />
              <path className="vm-map-borders" d={BORDERS} />
              <path className="vm-map-coast" d={COASTLINE} />
            </g>
          </g>
        </svg>

        {size.w > 0 && (
          <div className="vm-map-marks">
            {markers.map(({ ph, x, y }) => {
              const { park, health: h } = ph
              const pos = toPx(x, y)
              return (
                <button
                  key={park.code}
                  type="button"
                  className={LABEL_LEFT.has(park.code) ? "vm-mk left" : "vm-mk"}
                  style={pos}
                  onClick={() => navigate(paths.parks(park.code))}
                  aria-label={`${park.name} : ${h.level}, ${h.text}`}
                >
                  <span className="vm-mk-pin" style={{ background: h.color }} />
                  <span className="vm-mk-lab">{park.city}<HealthGlyph health={h} /></span>
                  <span className="vm-mk-tt" style={cardPosition((pos.left / size.w) * 100, (pos.top / size.h) * 100)}>
                    <span className="vm-row" style={{ gap: 8 }}><span className="vm-mk-tt-name">{park.name}</span><span className="vm-muted vm-mk-tt-meta">{park.country}</span></span>
                    <span className="vm-row" style={{ gap: 8 }}><span className="vm-muted" style={{ fontSize: 12 }}>Indicateur global</span><HealthChip health={h} style={{ marginLeft: "auto" }} /></span>
                    <span className="vm-mk-tt-sep" />
                    <HealthDetail health={h} />
                    <span className="vm-muted vm-mk-tt-foot">{park.assets.length} équipements · cliquez pour ouvrir le parc</span>
                  </span>
                </button>
              )
            })}
          </div>
        )}

        <div className="vm-float vm-map-legend">
          <span className="vm-ovl">Indicateur global</span>
          <div className="vm-row vm-map-legend-row">
            <span className="vm-glyph" aria-hidden="true"><i style={{ background: "var(--muted)" }} /><i style={{ background: "var(--muted)" }} /><i style={{ background: "var(--muted)" }} /></span>
            Disponibilité · Usure · OT en retard
          </div>
          <div className="vm-muted vm-map-legend-note">La couleur est celle de l'indicateur le plus grave ; en cas d'égalité, toutes les valeurs concernées sont affichées.</div>
        </div>

        <div className="vm-float vm-map-zoom">
          <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label="Zoomer" disabled={view.zoom >= ZOOM_MAX} onClick={() => zoomBy(1.5)}>
            <svg className="vm-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </button>
          <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label="Dézoomer" disabled={view.zoom <= ZOOM_MIN} onClick={() => zoomBy(1 / 1.5)}>
            <svg className="vm-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
          </button>
          <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label="Recentrer" onClick={() => setUserView(null)}>
            <svg className="vm-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4" /></svg>
          </button>
        </div>
      </div>
    </section>
  )
}
