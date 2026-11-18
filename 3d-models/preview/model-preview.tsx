/**
 * Prévisualisation des modèles 3D générés (3d-models/output) — outil de validation, desktop, thème sombre.
 * `npm run preview` puis http://localhost:5180/?model=<slug>
 *
 * Paramètres d'URL (utilisés aussi par `npm run snapshot`) :
 *   model=<slug>      modèle (output/<slug>.glb)
 *   cam=CAM_…         préréglage caméra initial (défaut CAM_GLOBAL)
 *   explode=0…1       facteur d'éclatement initial
 *   wear=1            usure pseudo-aléatoire déterministe
 *   ui=0              masque les panneaux
 *   snapshot=1        caméra et éclatement appliqués sans animation ; window.__modelReady = true une fois rendu
 */
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  Canvas,
  useFrame,
  useThree,
  type ThreeEvent,
} from "@react-three/fiber";
import {
  ContactShadows,
  Environment,
  Html,
  Lightformer,
  OrbitControls,
  useGLTF,
} from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import {
  findPartObject,
  indexRideModel,
  WEAR_SCALE,
  wearColor,
  type CameraPreset,
  type RideModelIndex,
} from "./ride-model";
import "./model-preview.css";
import { CATALOG } from "../src/catalog";

const params = new URLSearchParams(location.search);
const MODEL = params.get("model") ?? "grand-huit-looping";
const MODEL_URL = `/${MODEL}.glb`;
const INITIAL_CAM = params.get("cam") ?? "CAM_GLOBAL";
const INITIAL_EXPLODE = Math.min(
  1,
  Math.max(0, Number(params.get("explode") ?? 0) || 0),
);
const SHOW_UI = params.get("ui") !== "0";
const SNAPSHOT = params.get("snapshot") === "1";
const SLUGS = CATALOG.map((c) => ({
  slug: c.slug,
  label: `${c.code} · ${c.nom}`,
}));
/** Usure déterministe (hachage du nom) — captures reproductibles. */
const hashWear = (name: string) =>
  [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % 100;
declare global {
  interface Window {
    __modelReady?: boolean;
  }
}
const SELECT_COLOR = new THREE.Color("#A592FF");
const DIM_COLOR = new THREE.Color("#3A3F48");
const CAMERA_LABELS: Record<string, string> = { CAM_GLOBAL: "Vue globale" };
const camLabel = (name: string) =>
  CAMERA_LABELS[name] ??
  name
    .replace(/^CAM_/, "")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());

type Wear = Record<string, number>;
type CamGoal = { position: THREE.Vector3; target: THREE.Vector3 };

/* ── Scène ─────────────────────────────────────────────────────────── */

interface ModelProps {
  index: RideModelIndex;
  scene: THREE.Object3D;
  explodeTarget: number;
  factorRef: React.RefObject<number>;
  wear: Wear | null;
  selected: string | null;
  hovered: string | null;
  onHover: (name: string | null, point?: THREE.Vector3) => void;
  onSelect: (name: string) => void;
}

function RideModel({
  index,
  scene,
  explodeTarget,
  factorRef,
  wear,
  selected,
  hovered,
  onHover,
  onSelect,
}: ModelProps) {
  // scène (re)montée : positions alignées sur le facteur courant (la scène useGLTF est en cache)
  useEffect(() => {
    for (const e of index.explodables)
      e.object.position
        .copy(e.base)
        .addScaledVector(e.explode, factorRef.current);
  }, [index, factorRef]);

  // éclatement animé (amortissement exponentiel vers la consigne)
  useFrame((_, dt) => {
    const cur = factorRef.current;
    const next =
      SNAPSHOT || Math.abs(explodeTarget - cur) < 1e-4
        ? explodeTarget
        : cur + (explodeTarget - cur) * (1 - Math.exp(-dt * 5));
    if (next === cur) return;
    factorRef.current = next;
    for (const e of index.explodables)
      e.object.position.copy(e.base).addScaledVector(e.explode, next);
  });

  // couleurs : usure, survol, sélection
  useEffect(() => {
    for (const p of index.parts) {
      const pct = wear?.[p.name];
      const dimmed = selected !== null && p.name !== selected;
      p.materials.forEach((m, i) => {
        if (pct !== undefined) m.color.set(wearColor(pct));
        else m.color.copy(p.baseColors[i]!);
        // sélection : la pièce garde sa couleur (usure) et s'illumine, les autres s'estompent
        if (dimmed) m.color.lerp(DIM_COLOR, 0.7);
        if (p.name === selected)
          m.emissive
            .copy(pct !== undefined ? m.color : SELECT_COLOR)
            .multiplyScalar(0.45);
        else if (p.name === hovered)
          m.emissive.copy(m.color).multiplyScalar(0.3);
        else if (pct !== undefined && !dimmed)
          m.emissive.copy(m.color).multiplyScalar(0.12);
        else m.emissive.setRGB(0, 0, 0);
      });
    }
  }, [index, wear, selected, hovered]);

  const partName = (e: ThreeEvent<PointerEvent | MouseEvent>) =>
    findPartObject(e.object)?.name ?? null;

  return (
    <primitive
      object={scene}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        onHover(partName(e), e.point.clone());
      }}
      onPointerOut={() => onHover(null)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        const name = partName(e);
        if (!name) return;
        e.stopPropagation();
        onSelect(name);
      }}
    />
  );
}

/** Anime la caméra et la cible d'OrbitControls vers un objectif ; s'interrompt si l'utilisateur manipule la vue. */
function CameraRig({
  goalRef,
  controlsRef,
}: {
  goalRef: React.RefObject<CamGoal | null>;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const c = controlsRef.current;
    if (!c) return;
    const stop = () => (goalRef.current = null);
    c.addEventListener("start", stop);
    return () => c.removeEventListener("start", stop);
  }, [controlsRef, goalRef]);
  useFrame((_, dt) => {
    const g = goalRef.current;
    const c = controlsRef.current;
    if (!g || !c) return;
    const a = SNAPSHOT ? 1 : 1 - Math.exp(-dt * 4);
    camera.position.lerp(g.position, a);
    c.target.lerp(g.target, a);
    c.update();
    // capture : une seule application suffit (les limites d'OrbitControls peuvent empêcher d'atteindre exactement la cible)
    if (SNAPSHOT) goalRef.current = null;
    if (
      camera.position.distanceTo(g.position) < 0.02 &&
      c.target.distanceTo(g.target) < 0.02
    )
      goalRef.current = null;
  });
  return null;
}

/** Mode capture : signale « prêt » après quelques images rendues une fois la caméra en place. */
function ReadySignal({
  goalRef,
}: {
  goalRef: React.RefObject<CamGoal | null>;
}) {
  const frames = useRef(0);
  useFrame(() => {
    if (goalRef.current) return;
    frames.current++;
    if (frames.current === 12) window.__modelReady = true;
  });
  return null;
}

/** Panneau de contrôle (largeur + marges, px) superposé à droite du canvas. */
const PANEL_PX = 332;

/**
 * Décale le centre optique de la caméra pour centrer la scène dans la zone visible à gauche du panneau
 * (le canvas garde toute la largeur ; seule la projection est décalée, le picking reste juste).
 */
function PanelViewOffset({ panelPx }: { panelPx: number }) {
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera;
  const size = useThree((st) => st.size);
  useEffect(() => {
    if (panelPx <= 0) return;
    camera.setViewOffset(size.width, size.height, panelPx / 2, 0, size.width, size.height);
    return () => camera.clearViewOffset();
  }, [camera, size.width, size.height, panelPx]);
  return null;
}

function Studio() {
  return (
    <>
      <color attach="background" args={["#0F0E14"]} />
      <fog attach="fog" args={["#0F0E14", 90, 190]} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[30, 50, 25]} intensity={1.6} />
      {/* environnement généré localement : aucun HDR téléchargé */}
      <Environment resolution={256} frames={1}>
        <Lightformer
          form="rect"
          intensity={2}
          position={[0, 12, 0]}
          rotation-x={Math.PI / 2}
          scale={[20, 20, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.2}
          color="#C9BEFF"
          position={[-12, 4, 8]}
          rotation-y={Math.PI / 3}
          scale={[10, 4, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.8}
          position={[12, 3, -8]}
          rotation-y={-Math.PI / 2}
          scale={[12, 3, 1]}
        />
      </Environment>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01}>
        <circleGeometry args={[220, 64]} />
        <meshStandardMaterial color="#16141D" roughness={1} />
      </mesh>
      <ContactShadows
        position={[0, 0.005, 0]}
        scale={100}
        resolution={1024}
        far={35}
        blur={2.2}
        opacity={0.65}
        frames={1}
      />
    </>
  );
}

/* ── Page ─────────────────────────────────────────────────────────── */

interface ViewerProps {
  url: string;
  explodeTarget: number;
  factorRef: React.RefObject<number>;
  wear: Wear | null;
  selected: string | null;
  onSelect: (name: string | null) => void;
  onReady: (index: RideModelIndex) => void;
  goalRef: React.RefObject<CamGoal | null>;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}

function Viewer({
  url,
  explodeTarget,
  factorRef,
  wear,
  selected,
  onSelect,
  onReady,
  goalRef,
  controlsRef,
}: ViewerProps) {
  const { scene } = useGLTF(url);
  const index = useMemo(() => indexRideModel(scene), [scene]);
  const [hover, setHover] = useState<{
    name: string;
    point: THREE.Vector3;
  } | null>(null);
  useEffect(() => onReady(index), [index, onReady]);
  // cadrage initial sur le préréglage demandé (?cam=), sinon CAM_GLOBAL
  useEffect(() => {
    const g =
      index.cameras.find((c) => c.name === INITIAL_CAM) ??
      index.cameras.find((c) => c.name === "CAM_GLOBAL");
    if (g)
      goalRef.current = {
        position: g.position.clone(),
        target: g.target.clone(),
      };
  }, [index, goalRef]);

  const hoveredPart = hover
    ? index.parts.find((p) => p.name === hover.name)
    : undefined;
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
        onHover={(name, point) =>
          setHover(name && point ? { name, point } : null)
        }
        onSelect={onSelect}
      />
      {hoveredPart && hover && (
        <Html
          position={hover.point}
          style={{ pointerEvents: "none" }}
          zIndexRange={[20, 0]}
        >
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
      {SNAPSHOT && <ReadySignal goalRef={goalRef} />}
    </>
  );
}

export default function ModelPreviewPage() {
  const [explode, setExplode] = useState(INITIAL_EXPLODE);
  const [wear, setWear] = useState<Wear | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [index, setIndex] = useState<RideModelIndex | null>(null);
  const factorRef = useRef(SNAPSHOT ? INITIAL_EXPLODE : 0);
  const goalRef = useRef<CamGoal | null>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const goToPreset = (c: CameraPreset) =>
    (goalRef.current = {
      position: c.position.clone(),
      target: c.target.clone(),
    });

  const select = (name: string | null) => {
    setSelected(name);
    const part = name ? index?.parts.find((p) => p.name === name) : undefined;
    const c = controlsRef.current;
    if (!part || !c) return;
    // cible = focus déplacé de l'éclatement courant ; on garde l'angle de vue, distance selon la taille
    const target = part.focus
      .clone()
      .addScaledVector(part.explode, factorRef.current);
    const dir = c.object.position.clone().sub(c.target).normalize();
    const dist = THREE.MathUtils.clamp(part.size * 2.6, 7, 40);
    goalRef.current = {
      position: target.clone().addScaledVector(dir, dist),
      target,
    };
  };

  // ?wear=1 : usure déterministe dès que le modèle est indexé
  const onReady = (i: RideModelIndex) => {
    setIndex(i);
    if (params.get("wear") === "1")
      setWear(
        Object.fromEntries(i.parts.map((p) => [p.name, hashWear(p.name)])),
      );
  };

  const randomWear = () => {
    if (!index) return;
    setWear(
      Object.fromEntries(
        index.parts.map((p) => [p.name, Math.round(Math.random() * 100)]),
      ),
    );
  };

  const sel = selected
    ? index?.parts.find((p) => p.name === selected)
    : undefined;

  return (
    <div className="mp">
      <Canvas
        className="mp-canvas"
        camera={{ position: [-60, 60, 110], fov: 35, near: 0.1, far: 400 }}
        dpr={[1, 2]}
        onPointerMissed={() => setSelected(null)}
      >
        <Studio />
        <PanelViewOffset panelPx={SHOW_UI ? PANEL_PX : 0} />
        <Suspense fallback={null}>
          <Viewer
            url={MODEL_URL}
            explodeTarget={explode}
            factorRef={factorRef}
            wear={wear}
            selected={selected}
            onSelect={select}
            onReady={onReady}
            goalRef={goalRef}
            controlsRef={controlsRef}
          />
        </Suspense>
        <OrbitControls
          ref={controlsRef}
          makeDefault
          maxPolarAngle={Math.PI / 2.05}
          minDistance={2}
          maxDistance={160}
          enableDamping
        />
      </Canvas>

      {!index && <div className="mp-loading">Chargement du modèle…</div>}

      {SHOW_UI && (
        <>
          <header className="mp-head">
            <h1>Prévisualisation du modèle 3D</h1>
            <p>
              <select
                className="mp-select"
                aria-label="Modèle"
                value={MODEL}
                onChange={(e) => {
                  params.set("model", e.target.value);
                  location.search = params.toString();
                }}
              >
                {SLUGS.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.label}
                  </option>
                ))}
              </select>{" "}
              <code>output/{MODEL}.glb</code> ·{" "}
              {index ? `${index.parts.length} pièces` : "…"}
            </p>
          </header>

          <aside className="mp-panel">
            <section>
              <h2>Vue éclatée</h2>
              <div className="mp-row">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={explode}
                  onChange={(e) => setExplode(Number(e.target.value))}
                  aria-label="Facteur d'éclatement"
                />
                <output>{Math.round(explode * 100)} %</output>
              </div>
              <button
                type="button"
                onClick={() => setExplode(explode > 0.5 ? 0 : 1)}
              >
                {explode > 0.5 ? "Rassembler" : "Éclater"}
              </button>
            </section>

            <section>
              <h2>Usure</h2>
              <div className="mp-row">
                <button
                  type="button"
                  className="mp-primary"
                  onClick={randomWear}
                  disabled={!index}
                >
                  Usure aléatoire
                </button>
                <button
                  type="button"
                  onClick={() => setWear(null)}
                  disabled={!wear}
                >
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
                  <button
                    type="button"
                    key={c.name}
                    onClick={() => goToPreset(c)}
                  >
                    {camLabel(c.name)}
                  </button>
                ))}
              </div>
            </section>

            <section className="mp-parts">
              <h2>Pièces</h2>
              <ul>
                {index?.parts.map((p) => (
                  <li key={p.name}>
                    <button
                      type="button"
                      aria-pressed={p.name === selected}
                      onClick={() => select(p.name)}
                    >
                      <i
                        style={{
                          background: wear
                            ? wearColor(wear[p.name]!)
                            : "var(--border-strong)",
                        }}
                      />
                      <span>{p.libelle}</span>
                      {wear && <em>{wear[p.name]} %</em>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </>
      )}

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
          <button
            type="button"
            onClick={() => setSelected(null)}
            aria-label="Désélectionner"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
