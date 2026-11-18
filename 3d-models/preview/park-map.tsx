/**
 * Park map prototype — semi-3D low-poly plan of ONE park (screen "Parcs (3D)"), for design review
 * before implementation in the Code App. `npm run preview` then http://localhost:5180/park.html
 *
 * URL parameters (also used by `npm run park:snapshot`):
 *   park=PARC-01   park code (12 parks from src/park/park-input.json)
 *   variant=0      layout variant (another random draw of the same park)
 *   layer=usure|statut   pin colouring
 *   view=0…3       initial quarter-turn of the camera
 *   ui=0           hides the review panel (the mockup-like overlays stay)
 *   snapshot=1     window.__parkReady = true once rendered
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from "react"
import * as THREE from "three"
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber"
import { OrbitControls } from "@react-three/drei"
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib"
import { generateLayout, type ParkInput } from "../src/park/layout.ts"
import { generateDecor } from "../src/park/decor.ts"
import parksJson from "../src/park/park-input.json"
import { buildParkScene, PALETTE, zoneGroundColor } from "./park-scene.ts"
import "./park-map.css"

const PARKS = parksJson as ParkInput[]
const params = new URLSearchParams(location.search)
const SHOW_UI = params.get("ui") !== "0"
const SNAPSHOT = params.get("snapshot") === "1"

declare global {
  interface Window { __parkReady?: boolean }
}

type Layer = "usure" | "statut"
const STATUS: Record<number, [string, string]> = {
  999610000: ["Ouvert", "#4CC98A"],
  999610001: ["Fermé · maintenance", "#7AA8FF"],
  999610002: ["En panne", "#FF5A5F"],
}
/** Fictitious wear (no installed parts imported yet): deterministic, skewed towards low values. */
const fakeWear = (code: string) => {
  let h = [...code].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261)
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  h = (h ^ (h >>> 16)) >>> 0
  return Math.max(4, Math.min(97, Math.round(100 * ((h % 1000) / 1000) ** 1.6)))
}
const wearColor = (w: number) => (w > 85 ? "#FF5A5F" : w >= 70 ? "#FF9A3D" : w >= 50 ? "#F5D547" : "#4CC98A")

const CAM_DIST = 1420
const TARGET = new THREE.Vector3(0, 0, 70)
const CAM_ELEV = THREE.MathUtils.degToRad(50)

export default function ParkMapPage() {
  const [parkCode, setParkCode] = useState(params.get("park") ?? "PARC-01")
  const [variant, setVariant] = useState(Number(params.get("variant") ?? 0))
  const [layer, setLayer] = useState<Layer>((params.get("layer") as Layer) ?? "usure")
  const [showInfra, setShowInfra] = useState(false)
  const [showLabels, setShowLabels] = useState(true)
  const [hoverZone, setHoverZone] = useState<string | null>(null)
  const [selZone, setSelZone] = useState<string | null>(null)
  const [selAsset, setSelAsset] = useState<string | null>(null)
  const [quarter, setQuarter] = useState(Number(params.get("view") ?? 0))
  const [zoom, setZoom] = useState(1)

  const park = PARKS.find((p) => p.code === parkCode) ?? PARKS[0]!
  const { layout, scene } = useMemo(() => {
    const layout = generateLayout(park, variant)
    const scene = buildParkScene(layout, generateDecor(layout))
    return { layout, scene }
  }, [park, variant])

  // Zone hover / selection: lift the ground colour.
  useEffect(() => {
    for (const z of layout.zones) {
      const m = scene.zoneMeshes.get(z.code)!.material as THREE.MeshStandardMaterial
      const base = zoneGroundColor(z.color)
      m.color.copy(z.code === selZone ? base.clone().offsetHSL(0, 0.08, 0.1) : z.code === hoverZone ? base.clone().offsetHSL(0, 0.04, 0.05) : base)
    }
  }, [hoverZone, selZone, layout, scene])

  const anchors = useRef(new Map<string, { el: HTMLElement; pos: THREE.Vector3 }>())
  const anchor = (id: string, pos: THREE.Vector3) => (el: HTMLElement | null) => {
    if (el) anchors.current.set(id, { el, pos })
    else anchors.current.delete(id)
  }
  const zoneName = new Map(layout.zones.map((z) => [z.code, z.name]))
  const pins = layout.assets
    .filter((a) => (a.ride || showInfra) && (!selZone || a.zone === selZone))
    .map((a) => {
      const w = fakeWear(a.code)
      const [label, c] = layer === "statut" ? STATUS[a.status]! : [`${w} %`, wearColor(w)]
      return { ...a, color: c, val: label, top: scene.assetTops.get(a.code)! }
    })
  const sel = layout.assets.find((a) => a.code === selAsset)

  const onZone = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    setHoverZone((e.object.userData.zone as string | undefined) ?? null)
  }

  return (
    <div className="pm">
      <Canvas
        className="pm-canvas"
        shadows
        dpr={[1, 2]}
        camera={{ fov: 30, near: 10, far: 6000, position: [0, Math.sin(CAM_ELEV) * CAM_DIST, TARGET.z + Math.cos(CAM_ELEV) * CAM_DIST] }}
        onPointerMissed={() => { setSelAsset(null) }}
      >
        <color attach="background" args={[PALETTE.background]} />
        <fog attach="fog" args={[PALETTE.background, 1700, 3000]} />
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
        <primitive
          object={scene.root}
          onPointerMove={onZone}
          onPointerOut={() => setHoverZone(null)}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation()
            const z = e.object.userData.zone as string | undefined
            if (z) setSelZone((cur) => (cur === z ? null : z))
          }}
        />
        <CameraRig quarter={quarter} zoom={zoom} />

        <Projector anchors={anchors} />
        <Ready />
      </Canvas>

      {/* Single HTML layer for zone labels and pins, positioned by <Projector> every frame. */}
      <div className="pm-overlay">
        {pins.map((a) => (
          <div key={a.code} className="pm-anchor" style={{ zIndex: 2 }} ref={anchor(a.code, a.top)}>
            <button className={`hs ${a.code === selAsset ? "sel" : ""} ${a.ride ? "" : "infra"}`} onClick={() => setSelAsset(a.code)} aria-label={a.name}>
              <span className="pin" style={{ background: a.color }} />
              <span className="hl">{a.name} · {a.val}</span>
            </button>
          </div>
        ))}
        {showLabels && layout.zones.map((z) => (
          <div key={z.code} className="pm-anchor center" style={{ zIndex: 3 }} ref={anchor(z.code, new THREE.Vector3(z.center[0], 62, z.center[1]))}>
            <button className={`pm-zone ${selZone === z.code ? "sel" : ""}`} onClick={() => setSelZone((c) => (c === z.code ? null : z.code))}>
              <span className="dot" style={{ background: z.color }} />
              {z.name}
            </button>
          </div>
        ))}
      </div>

      {/* Mockup overlays (Parcs (3D) screen): layer, view controls. */}
      <div className="float row pm-layer">
        <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 10 5-10 5L2 7z" /><path d="m2 17 10 5 10-5M2 12l10 5 10-5" /></svg>
        <span className="muted">Calque</span>
        <div className="seg" role="group" aria-label="Calque">
          {(["usure", "statut"] as const).map((l) => (
            <button key={l} className={layer === l ? "on" : ""} onClick={() => setLayer(l)}>{l === "usure" ? "Usure" : "Statut"}</button>
          ))}
        </div>
      </div>
      <div className="float row pm-view">
        <button className="ibtn sm" aria-label="Pivoter la vue" onClick={() => setQuarter((q) => q + 1)}><svg className="ic" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg></button>
        <button className="ibtn sm" aria-label="Zoomer" onClick={() => setZoom((z) => Math.max(0.35, z / 1.35))}><svg className="ic" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg></button>
        <button className="ibtn sm" aria-label="Dézoomer" onClick={() => setZoom((z) => Math.min(1.6, z * 1.35))}><svg className="ic" viewBox="0 0 24 24"><path d="M5 12h14" /></svg></button>
        <button className="ibtn sm" aria-label="Recadrer" onClick={() => { setZoom(1); setQuarter((q) => q - (q % 4)) }}><svg className="ic" viewBox="0 0 24 24"><path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4" /></svg></button>
      </div>
      <div className="float pm-legend">
        {(layer === "statut"
          ? Object.values(STATUS).map(([l, c]) => ({ l, c }))
          : [{ l: "< 50 %", c: "#4CC98A" }, { l: "50–70 %", c: "#F5D547" }, { l: "70–85 %", c: "#FF9A3D" }, { l: "> 85 %", c: "#FF5A5F" }]
        ).map((x) => <span key={x.l} className="row"><span className="dot" style={{ background: x.c }} />{x.l}</span>)}
      </div>

      {sel && (
        <div className="float pm-detail">
          <div className="disp">{sel.name}</div>
          <div className="muted mono">{sel.code} · {sel.type}</div>
          <div className="muted">{zoneName.get(sel.zone)} · {park.name}</div>
          <div className="row" style={{ marginTop: 6 }}>
            <span className="tag" style={{ color: STATUS[sel.status]![1], background: "color-mix(in srgb, " + STATUS[sel.status]![1] + " 16%, transparent)" }}>{STATUS[sel.status]![0]}</span>
            <span className="muted">usure (fictive) {fakeWear(sel.code)} %</span>
          </div>
        </div>
      )}

      {SHOW_UI && (
        <aside className="pm-panel">
          <section>
            <div className="ovl">Prototype · plan du parc</div>
            <select value={park.code} onChange={(e) => { setParkCode(e.target.value); setSelZone(null); setSelAsset(null) }}>
              {PARKS.map((p) => <option key={p.code} value={p.code}>{p.code} · {p.name}</option>)}
            </select>
            <div className="row">
              <span className="muted">Variante</span>
              <button className="btn" onClick={() => setVariant((v) => Math.max(0, v - 1))}>‹</button>
              <span className="mono">{variant}</span>
              <button className="btn" onClick={() => setVariant((v) => v + 1)}>›</button>
            </div>
          </section>
          <section>
            <div className="ovl">Zones</div>
            {layout.zones.map((z) => (
              <button key={z.code} className={`lrow ${selZone === z.code ? "sel" : ""}`} onClick={() => setSelZone((c) => (c === z.code ? null : z.code))}>
                <span className="dot" style={{ background: z.color }} />
                <span style={{ flex: 1 }}>{z.name}</span>
                <span className="muted num">{layout.assets.filter((a) => a.zone === z.code && a.ride).length} attr.</span>
              </button>
            ))}
          </section>
          <section>
            <div className="ovl">Affichage</div>
            <label className="row"><input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} />Noms des zones</label>
            <label className="row"><input type="checkbox" checked={showInfra} onChange={(e) => setShowInfra(e.target.checked)} />Équipements techniques ({layout.assets.filter((a) => !a.ride).length})</label>
          </section>
          <section className="muted pm-stats">
            <span>{layout.assets.filter((a) => a.ride).length} attractions · {layout.assets.filter((a) => !a.ride).length} techniques</span>
            <span>{Math.round(scene.triangles / 1000)} k triangles · placements forcés : {layout.forced}</span>
            <span>Usure fictive (pièces installées pas encore importées).</span>
          </section>
        </aside>
      )}
    </div>
  )
}

/** Quarter-turn rotation and zoom, animated around the park centre; free orbit stays available. */
function CameraRig({ quarter, zoom }: { quarter: number; zoom: number }) {
  const controls = useRef<OrbitControlsImpl>(null)
  const { camera } = useThree()
  const goal = useRef({ az: 0, dist: CAM_DIST, active: false })
  useEffect(() => {
    goal.current = { az: (quarter * Math.PI) / 2, dist: CAM_DIST * zoom, active: true }
  }, [quarter, zoom])
  useFrame((_, dt) => {
    const c = controls.current
    if (!c || !goal.current.active) return
    const off = camera.position.clone().sub(c.target)
    const sph = new THREE.Spherical().setFromVector3(off)
    const k = SNAPSHOT ? 1 : 1 - Math.exp(-dt * 6)
    let dAz = goal.current.az - sph.theta
    dAz = Math.atan2(Math.sin(dAz), Math.cos(dAz))
    sph.theta += dAz * k
    sph.radius += (goal.current.dist - sph.radius) * k
    if (Math.abs(dAz) < 1e-3 && Math.abs(goal.current.dist - sph.radius) < 0.5) goal.current.active = false
    camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(sph))
    camera.lookAt(c.target)
    c.update()
  })
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      minPolarAngle={THREE.MathUtils.degToRad(22)}
      maxPolarAngle={THREE.MathUtils.degToRad(62)}
      minDistance={250}
      maxDistance={2000}
      target={TARGET}
      onStart={() => { goal.current.active = false }}
    />
  )
}

/** Projects every HTML anchor onto the canvas (one pass per frame, no React re-render). */
function Projector({ anchors }: { anchors: RefObject<Map<string, { el: HTMLElement; pos: THREE.Vector3 }>> }) {
  const { camera, size } = useThree()
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    for (const { el, pos } of anchors.current.values()) {
      v.copy(pos).project(camera)
      const visible = v.z < 1
      el.style.display = visible ? "" : "none"
      if (visible) el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`
    }
  })
  return null
}

function Ready() {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === 20 && SNAPSHOT) window.__parkReady = true
  })
  return null
}
