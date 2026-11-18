/**
 * /dev/model-preview — test du chargement d'un modèle 3D depuis Dataverse (colonne Fichier du type
 * d'équipement) et du visualiseur, en attendant l'écran E3. Les modèles sont générés et validés
 * hors de la code app, dans 3d-models/.
 * Uniquement en développement (route enregistrée si import.meta.env.DEV), desktop, thème sombre.
 */
import { Suspense, useEffect, useRef, useState } from "react"
import * as THREE from "three"
import { Canvas, useThree } from "@react-three/fiber"
import { OrbitControls } from "@react-three/drei"
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib"
import { useAssetTypeModel } from "@/components/ride-3d/asset-type-model.queries"
import { partGoal, WEAR_SCALE, wearColor, type CamGoal, type CameraPreset, type RideModelIndex } from "@/components/ride-3d/ride-model"
import { Studio, Viewer, type Wear } from "@/components/ride-3d/ride-viewer"
import "./model-preview.css"

/** Code du type d'équipement « Grand huit à looping » (clé alternative tchinnin_code). */
const ASSET_TYPE_CODE = "TYP-01"
const CAMERA_LABELS: Record<string, string> = { CAM_GLOBAL: "Vue globale", CAM_TRAIN: "Train", CAM_LIFT: "Lift", CAM_FREINS: "Freins" }


/** Panneau de contrôle (largeur + marges, px) superposé à droite du canvas. */
const PANEL_PX = 332

/**
 * Décale le centre optique de la caméra pour centrer la scène dans la zone visible à gauche du panneau
 * (le canvas garde toute la largeur ; seule la projection est décalée, le picking reste juste).
 */
function PanelViewOffset({ panelPx }: { panelPx: number }) {
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera
  const size = useThree((st) => st.size)
  useEffect(() => {
    if (panelPx <= 0) return
    camera.setViewOffset(size.width, size.height, panelPx / 2, 0, size.width, size.height)
    return () => camera.clearViewOffset()
  }, [camera, size.width, size.height, panelPx])
  return null
}

export default function ModelPreviewPage() {
  const [explode, setExplode] = useState(0)
  const [wear, setWear] = useState<Wear | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [index, setIndex] = useState<RideModelIndex | null>(null)
  const dvModel = useAssetTypeModel(ASSET_TYPE_CODE)
  const modelScene = dvModel.data?.scene
  const factorRef = useRef(0)
  const goalRef = useRef<CamGoal | null>(null)
  const controlsRef = useRef<OrbitControlsImpl | null>(null)

  const goToPreset = (c: CameraPreset) => (goalRef.current = { position: c.position.clone(), target: c.target.clone() })

  const select = (name: string | null) => {
    setSelected(name)
    const part = name ? index?.parts.find((p) => p.name === name) : undefined
    const c = controlsRef.current
    if (!part || !c) return
    goalRef.current = partGoal(part, c, factorRef.current)
  }

  const randomWear = () => {
    if (!index) return
    setWear(Object.fromEntries(index.parts.map((p) => [p.name, Math.round(Math.random() * 100)])))
  }

  const sel = selected ? index?.parts.find((p) => p.name === selected) : undefined

  return (
    <div className="mp">
      <Canvas
        className="mp-canvas"
        camera={{ position: [-60, 60, 110], fov: 35, near: 0.1, far: 400 }}
        dpr={[1, 2]}
        onPointerMissed={() => setSelected(null)}
      >
        <Studio background="#0F0E14" ground="#16141D" />
        <PanelViewOffset panelPx={PANEL_PX} />
        <Suspense fallback={null}>
          {modelScene && <Viewer key={modelScene.uuid} scene={modelScene} explodeTarget={explode} factorRef={factorRef} wear={wear} selected={selected} onSelect={select} onReady={setIndex} goalRef={goalRef} controlsRef={controlsRef} />}
        </Suspense>
        <OrbitControls ref={controlsRef} makeDefault maxPolarAngle={Math.PI / 2.05} minDistance={2} maxDistance={160} enableDamping />
      </Canvas>

      {!index && <div className="mp-loading">Chargement du modèle…</div>}

      <header className="mp-head">
        <h1>Prévisualisation du modèle 3D</h1>
        <p>
          Type d'équipement « Grand huit à looping » · <code>Dataverse · {ASSET_TYPE_CODE} · tchinnin_modelfile</code> ·{" "}
          {index ? `${index.parts.length} pièces` : "…"}
        </p>
      </header>

      <aside className="mp-panel">
        <section>
          <h2>Modèle (Dataverse)</h2>
          <p className="mp-status" role="status">
            {dvModel.isPending && "Téléchargement depuis Dataverse…"}
            {dvModel.isError && <span className="mp-error">Échec : {dvModel.error.message}</span>}
            {dvModel.data && `${dvModel.data.name} · ${Math.round(dvModel.data.size / 1024)} Ko téléchargés`}
          </p>
        </section>

        <section>
          <h2>Vue éclatée</h2>
          <div className="mp-row">
            <input type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => setExplode(Number(e.target.value))} aria-label="Facteur d'éclatement" />
            <output>{Math.round(explode * 100)} %</output>
          </div>
          <button type="button" onClick={() => setExplode(explode > 0.5 ? 0 : 1)}>
            {explode > 0.5 ? "Rassembler" : "Éclater"}
          </button>
        </section>

        <section>
          <h2>Usure</h2>
          <div className="mp-row">
            <button type="button" className="mp-primary" onClick={randomWear} disabled={!index}>
              Usure aléatoire
            </button>
            <button type="button" onClick={() => setWear(null)} disabled={!wear}>
              Réinitialiser
            </button>
          </div>
          <ul className="mp-legend">
            {WEAR_SCALE.map((w) => (
              <li key={w.label}>
                <i style={{ background: w.color }} />
                {w.label}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2>Caméra</h2>
          <div className="mp-grid">
            {index?.cameras.map((c) => (
              <button type="button" key={c.name} onClick={() => goToPreset(c)}>
                {CAMERA_LABELS[c.name] ?? c.name}
              </button>
            ))}
          </div>
        </section>

        <section className="mp-parts">
          <h2>Pièces</h2>
          <ul>
            {index?.parts.map((p) => (
              <li key={p.name}>
                <button type="button" aria-pressed={p.name === selected} onClick={() => select(p.name)}>
                  <i style={{ background: wear ? wearColor(wear[p.name]!) : "var(--border-strong)" }} />
                  <span>{p.libelle}</span>
                  {wear && <em>{wear[p.name]} %</em>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </aside>

      {sel && (
        <div className="mp-card" role="status">
          <div>
            <strong>{sel.libelle}</strong>
            <code>{sel.name}</code>
          </div>
          <span className="mp-cat">{sel.famille}</span>
          {wear && (
            <span className="mp-wear">
              <i style={{ background: wearColor(wear[sel.name]!) }} />
              Usure {wear[sel.name]} %
            </span>
          )}
          <button type="button" onClick={() => setSelected(null)} aria-label="Désélectionner">
            ×
          </button>
        </div>
      )}
    </div>
  )
}

