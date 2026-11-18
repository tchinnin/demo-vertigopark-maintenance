import { Suspense, useEffect, useMemo, useRef, useState } from "react"
import * as THREE from "three"
import { Canvas, useThree } from "@react-three/fiber"
import { OrbitControls } from "@react-three/drei"
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib"
import { cn } from "@/lib/utils"
import { CubeIcon, FrameIcon, RotateIcon } from "@/components/park-3d/park-3d.icons"
import { WEAR_LEGEND } from "@/components/park-3d/park-3d.colors"
import { partGoal, type RideModelIndex } from "./ride-model"
import { Studio, Viewer, type CamGoal, type Wear } from "./ride-viewer"

type Props = {
  /** Parsed model scene, undefined while downloading. */
  scene: THREE.Group | undefined
  status: string | null
  wear: Wear | null
  selected: string | null
  ground: string
  onSelect: (name: string | null) => void
  onReady: (index: RideModelIndex) => void
}

const VIEWS = [["normale", "Vue normale"], ["eclatee", "Vue éclatée"]] as const
type View = (typeof VIEWS)[number][0]
const CUT = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0)]

/** Plan de coupe: global clipping plane of the renderer (x > 0 removed). */
function Clipping({ on }: { on: boolean }) {
  const get = useThree((s) => s.get)
  useEffect(() => {
    const { gl, invalidate } = get()
    gl.clippingPlanes = on ? CUT : []
    invalidate()
    return () => {
      gl.clippingPlanes = []
    }
  }, [get, on])
  return null
}

/**
 * Scène 3D de l'attraction — mockup screen `equipement` (`section.scene`): the placeholder is replaced
 * by the ride model; floating toolbar (Vue normale / éclatée, Écartement, Isoler, Plan de coupe,
 * Pivoter, Recadrer) and "Usure des pièces" legend as in the mockup.
 */
export function RideScene({ scene, status, wear, selected, ground, onSelect, onReady }: Props) {
  const [view, setView] = useState<View>("eclatee")
  const [explode, setExplode] = useState(50)
  const [isolate, setIsolate] = useState(false)
  const [cut, setCut] = useState(false)
  const [index, setIndex] = useState<RideModelIndex | null>(null)
  const factorRef = useRef(0)
  const goalRef = useRef<CamGoal | null>(null)
  const controlsRef = useRef<OrbitControlsImpl | null>(null)

  const hidden = useMemo(
    () => (isolate && selected && index ? new Set(index.parts.filter((p) => p.name !== selected).map((p) => p.name)) : undefined),
    [isolate, selected, index],
  )

  // Picking a part (tree or 3D) frames it; the default selection on load keeps the global view.
  const lastSelected = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    if (!index) return
    const previous = lastSelected.current
    lastSelected.current = selected
    // undefined / null: model or wear data still loading — the first selection is the default one.
    if (previous == null || previous === selected) return
    const part = selected ? index.parts.find((p) => p.name === selected) : undefined
    const c = controlsRef.current
    if (part && c) goalRef.current = partGoal(part, c, factorRef.current)
  }, [selected, index])

  const reframe = () => {
    const g = index?.cameras.find((c) => c.name === "CAM_GLOBAL")
    if (g) goalRef.current = { position: g.position.clone(), target: g.target.clone() }
  }
  const pivot = () => {
    const c = controlsRef.current
    if (!c) return
    const offset = c.object.position.clone().sub(c.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)
    goalRef.current = { position: c.target.clone().add(offset), target: c.target.clone() }
  }
  const handleReady = (i: RideModelIndex) => {
    setIndex(i)
    onReady(i)
  }

  return (
    <section className="vm-scene" aria-label="Scène 3D de l'attraction">
      <Canvas className="vm-ride-canvas" camera={{ position: [-60, 60, 110], fov: 35, near: 0.1, far: 400 }} dpr={[1, 2]} gl={{ alpha: true }} onPointerMissed={() => onSelect(null)}>
        <Studio ground={ground} />
        <Clipping on={cut} />
        <Suspense fallback={null}>
          {scene && (
            <Viewer
              key={scene.uuid}
              scene={scene}
              explodeTarget={view === "eclatee" ? explode / 100 : 0}
              factorRef={factorRef}
              wear={wear}
              selected={selected}
              onSelect={onSelect}
              onReady={handleReady}
              goalRef={goalRef}
              controlsRef={controlsRef}
              hidden={hidden}
            />
          )}
        </Suspense>
        <OrbitControls ref={controlsRef} makeDefault maxPolarAngle={Math.PI / 2.05} minDistance={2} maxDistance={160} enableDamping />
      </Canvas>

      {status && (
        <div className="vm-scene-state"><CubeIcon />{status}</div>
      )}

      <div className="vm-float vm-row vm-rtools">
        <div className="vm-seg" role="group" aria-label="Mode de vue">
          {VIEWS.map(([k, label]) => (
            <button key={k} type="button" className={cn(view === k && "on")} aria-pressed={view === k} onClick={() => setView(k)}>{label}</button>
          ))}
        </div>
        {view === "eclatee" && (
          <div className="vm-row vm-rtools-range">
            <span className="vm-muted">Écartement</span>
            <input type="range" min={10} max={100} value={explode} onChange={(e) => setExplode(Number(e.target.value))} aria-label="Écartement de la vue éclatée" />
          </div>
        )}
        <div className="vm-rtools-sep" />
        <button type="button" className={cn("vm-ibtn vm-ibtn-sm", isolate && "on")} aria-label="Isoler la pièce sélectionnée" aria-pressed={isolate} disabled={!selected} onClick={() => setIsolate((v) => !v)}>
          <svg className="vm-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4" /></svg>
        </button>
        <button type="button" className={cn("vm-ibtn vm-ibtn-sm", cut && "on")} aria-label="Plan de coupe" aria-pressed={cut} onClick={() => setCut((v) => !v)}>
          <svg className="vm-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20 20 4M4 4h7M4 4v7M20 20h-7M20 20v-7" /></svg>
        </button>
        <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label="Pivoter" onClick={pivot}><RotateIcon /></button>
        <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label="Recadrer" onClick={reframe}><FrameIcon /></button>
      </div>

      <div className="vm-float vm-wear-legend">
        <span className="vm-ovl">Usure des pièces</span>
        <div className="vm-row">
          {WEAR_LEGEND.map((l) => <span key={l.label} className="vm-row"><span className="vm-dot" style={{ background: l.c }} />{l.label}</span>)}
        </div>
      </div>
    </section>
  )
}
