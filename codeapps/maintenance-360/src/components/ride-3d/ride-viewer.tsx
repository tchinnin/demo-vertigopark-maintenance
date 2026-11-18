/**
 * 3D viewer of a ride model (glTF generated in 3d-models/): parts coloured by wear, hover tooltip,
 * selection, animated exploded view, camera presets. Shared by the Attraction screen and the dev page
 * /dev/model-preview. Wear colours: lib `wearColor` (tokens wear-1…4, dark theme).
 */
import { useEffect, useMemo, useState } from "react"
import * as THREE from "three"
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber"
import { ContactShadows, Environment, Html, Lightformer } from "@react-three/drei"
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib"
import { findPartObject, indexRideModel, wearColor, type RideModelIndex } from "./ride-model"
import "./ride-3d.css"

/** three.js objects are an external system: visibility is set imperatively. */
const setVisible = (o: THREE.Object3D, visible: boolean) => {
  o.visible = visible
}

const SELECT_COLOR = new THREE.Color("#A592FF")
const DIM_COLOR = new THREE.Color("#3A3F48")

/** Wear % per part name (glTF node `P_*`). */
export type Wear = Record<string, number>
export type { CamGoal } from "./ride-model"
import type { CamGoal } from "./ride-model"

export interface ModelProps {
  index: RideModelIndex
  scene: THREE.Object3D
  explodeTarget: number
  factorRef: React.RefObject<number>
  wear: Wear | null
  selected: string | null
  hovered: string | null
  onHover: (name: string | null, point?: THREE.Vector3) => void
  onSelect: (name: string) => void
  hidden?: ReadonlySet<string>
}

export function RideModel({ index, scene, explodeTarget, factorRef, wear, selected, hovered, onHover, onSelect, hidden }: ModelProps) {
  // Isoler : seules les pièces non masquées restent visibles
  useEffect(() => {
    for (const p of index.parts) setVisible(p.object, !hidden?.has(p.name))
  }, [index, hidden])

  // scène (re)montée : positions alignées sur le facteur courant (la scène est en cache TanStack Query)
  useEffect(() => {
    for (const e of index.explodables) e.object.position.copy(e.base).addScaledVector(e.explode, factorRef.current)
  }, [index, factorRef])

  // éclatement animé (amortissement exponentiel vers la consigne)
  useFrame((_, dt) => {
    const cur = factorRef.current
    const next = Math.abs(explodeTarget - cur) < 1e-4 ? explodeTarget : cur + (explodeTarget - cur) * (1 - Math.exp(-dt * 5))
    if (next === cur) return
    factorRef.current = next
    for (const e of index.explodables) e.object.position.copy(e.base).addScaledVector(e.explode, next)
  })

  // couleurs : usure, survol, sélection
  useEffect(() => {
    for (const p of index.parts) {
      const pct = wear?.[p.name]
      const dimmed = selected !== null && p.name !== selected
      p.materials.forEach((m, i) => {
        if (pct !== undefined) m.color.set(wearColor(pct))
        else m.color.copy(p.baseColors[i]!)
        // sélection : la pièce garde sa couleur (usure) et s'illumine, les autres s'estompent
        if (dimmed) m.color.lerp(DIM_COLOR, 0.7)
        if (p.name === selected) m.emissive.copy(pct !== undefined ? m.color : SELECT_COLOR).multiplyScalar(0.45)
        else if (p.name === hovered) m.emissive.copy(m.color).multiplyScalar(0.3)
        else if (pct !== undefined && !dimmed) m.emissive.copy(m.color).multiplyScalar(0.12)
        else m.emissive.setRGB(0, 0, 0)
      })
    }
  }, [index, wear, selected, hovered])

  const partName = (e: ThreeEvent<PointerEvent | MouseEvent>) => findPartObject(e.object)?.name ?? null

  return (
    <primitive
      object={scene}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        onHover(partName(e), e.point.clone())
      }}
      onPointerOut={() => onHover(null)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        const name = partName(e)
        if (!name) return
        e.stopPropagation()
        onSelect(name)
      }}
    />
  )
}

/** Anime la caméra et la cible d'OrbitControls vers un objectif ; s'interrompt si l'utilisateur manipule la vue. */
export function CameraRig({ goalRef, controlsRef }: { goalRef: React.RefObject<CamGoal | null>; controlsRef: React.RefObject<OrbitControlsImpl | null> }) {
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    const c = controlsRef.current
    if (!c) return
    const stop = () => (goalRef.current = null)
    c.addEventListener("start", stop)
    return () => c.removeEventListener("start", stop)
  }, [controlsRef, goalRef])
  useFrame((_, dt) => {
    const g = goalRef.current
    const c = controlsRef.current
    if (!g || !c) return
    const a = 1 - Math.exp(-dt * 4)
    camera.position.lerp(g.position, a)
    c.target.lerp(g.target, a)
    c.update()
    if (camera.position.distanceTo(g.position) < 0.02 && c.target.distanceTo(g.target) < 0.02) goalRef.current = null
  })
  return null
}

/** Neutral studio: local environment (no HDR download), ground disc, contact shadows. Transparent when no background. */
export function Studio({ background, ground }: { background?: string; ground: string }) {
  return (
    <>
      {background && <color attach="background" args={[background]} />}
      {background && <fog attach="fog" args={[background, 90, 190]} />}
      <ambientLight intensity={0.25} />
      <directionalLight position={[30, 50, 25]} intensity={1.6} />
      {/* environnement généré localement : aucun HDR téléchargé */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2} position={[0, 12, 0]} rotation-x={Math.PI / 2} scale={[20, 20, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#C9BEFF" position={[-12, 4, 8]} rotation-y={Math.PI / 3} scale={[10, 4, 1]} />
        <Lightformer form="rect" intensity={0.8} position={[12, 3, -8]} rotation-y={-Math.PI / 2} scale={[12, 3, 1]} />
      </Environment>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01}>
        <circleGeometry args={[220, 64]} />
        <meshStandardMaterial color={ground} roughness={1} />
      </mesh>
      <ContactShadows position={[0, 0.005, 0]} scale={100} resolution={1024} far={35} blur={2.2} opacity={0.65} frames={1} />
    </>
  )
}


export interface ViewerProps {
  /** Parsed model scene (see asset-type-model.queries). */
  scene: THREE.Group
  explodeTarget: number
  factorRef: React.RefObject<number>
  wear: Wear | null
  selected: string | null
  onSelect: (name: string | null) => void
  onReady: (index: RideModelIndex) => void
  /** Hidden part names (Isoler: everything but the selected part). */
  hidden?: ReadonlySet<string>
  goalRef: React.RefObject<CamGoal | null>
  controlsRef: React.RefObject<OrbitControlsImpl | null>
}

export function Viewer({ scene, explodeTarget, factorRef, wear, selected, onSelect, onReady, goalRef, controlsRef, hidden }: ViewerProps) {
  const index = useMemo(() => indexRideModel(scene), [scene])
  const [hover, setHover] = useState<{ name: string; point: THREE.Vector3 } | null>(null)
  useEffect(() => onReady(index), [index, onReady])
  // cadrage initial sur le préréglage CAM_GLOBAL du modèle
  useEffect(() => {
    const g = index.cameras.find((c) => c.name === "CAM_GLOBAL")
    if (g) goalRef.current = { position: g.position.clone(), target: g.target.clone() }
  }, [index, goalRef])

  const hoveredPart = hover ? index.parts.find((p) => p.name === hover.name) : undefined
  return (
    <>
      <RideModel
        index={index}
        scene={scene}
        explodeTarget={explodeTarget}
        factorRef={factorRef}
        wear={wear}
        selected={selected}
        hovered={hover?.name ?? null}
        onHover={(name, point) => setHover(name && point ? { name, point } : null)}
        onSelect={onSelect}
        hidden={hidden}
      />
      {hoveredPart && hover && (
        <Html position={hover.point} style={{ pointerEvents: "none" }} zIndexRange={[20, 0]}>
          <div className="mp-tip">
            <strong>{hoveredPart.libelle}</strong>
            {wear?.[hoveredPart.name] !== undefined && (
              <span>
                <i style={{ background: wearColor(wear[hoveredPart.name]!) }} />
                Usure {wear[hoveredPart.name]} %
              </span>
            )}
          </div>
        </Html>
      )}
      <CameraRig goalRef={goalRef} controlsRef={controlsRef} />
    </>
  )
}

