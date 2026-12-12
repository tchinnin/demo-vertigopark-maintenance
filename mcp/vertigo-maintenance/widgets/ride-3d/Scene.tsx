/**
 * Scène 3D de l'attraction : pièces colorées par usure, survol, sélection, vue éclatée animée,
 * isolement de la pièce, recadrage. Porté de codeapps/maintenance-360/src/components/ride-3d
 * (ride-viewer.tsx, ride-scene.tsx).
 */
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows, Environment, Html, Lightformer, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { findPartObject, indexRideModel, partGoal, wearHex, WEAR_LEGEND, type CamGoal, type RideModelIndex } from "./model";

const SELECT_COLOR = new THREE.Color("#A592FF");
const DIM_COLOR = new THREE.Color("#3A3F48");

/** Usure (%) et libellé par nom de nœud glTF (P_*). */
export type MeshInfo = Record<string, { wear: number; label: string }>;

const setVisible = (o: THREE.Object3D, visible: boolean) => {
  o.visible = visible;
};

function RideModel(props: {
  index: RideModelIndex;
  scene: THREE.Object3D;
  explodeTarget: number;
  factorRef: React.RefObject<number>;
  info: MeshInfo;
  selected: string | null;
  hovered: string | null;
  hidden?: ReadonlySet<string>;
  onHover: (name: string | null, point?: THREE.Vector3) => void;
  onSelect: (name: string) => void;
}) {
  const { index, scene, explodeTarget, factorRef, info, selected, hovered, hidden, onHover, onSelect } = props;

  useEffect(() => {
    for (const p of index.parts) setVisible(p.object, !hidden?.has(p.name));
  }, [index, hidden]);

  useEffect(() => {
    for (const e of index.explodables) e.object.position.copy(e.base).addScaledVector(e.explode, factorRef.current);
  }, [index, factorRef]);

  // Éclatement animé (amortissement exponentiel vers la consigne).
  useFrame((_, dt) => {
    const cur = factorRef.current;
    const next = Math.abs(explodeTarget - cur) < 1e-4 ? explodeTarget : cur + (explodeTarget - cur) * (1 - Math.exp(-dt * 5));
    if (next === cur) return;
    factorRef.current = next;
    for (const e of index.explodables) e.object.position.copy(e.base).addScaledVector(e.explode, next);
  });

  // Couleurs : usure, survol, sélection (la pièce sélectionnée s'illumine, les autres s'estompent).
  useEffect(() => {
    for (const p of index.parts) {
      const pct = info[p.name]?.wear;
      const dimmed = selected !== null && p.name !== selected;
      p.materials.forEach((m, i) => {
        if (pct !== undefined) m.color.set(wearHex(pct));
        else m.color.copy(p.baseColors[i]!);
        if (dimmed) m.color.lerp(DIM_COLOR, 0.7);
        if (p.name === selected) m.emissive.copy(pct !== undefined ? m.color : SELECT_COLOR).multiplyScalar(0.45);
        else if (p.name === hovered) m.emissive.copy(m.color).multiplyScalar(0.3);
        else if (pct !== undefined && !dimmed) m.emissive.copy(m.color).multiplyScalar(0.12);
        else m.emissive.setRGB(0, 0, 0);
      });
    }
  }, [index, info, selected, hovered]);

  const partName = (e: ThreeEvent<PointerEvent | MouseEvent>) => findPartObject(e.object)?.name ?? null;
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

/** Anime la caméra vers un objectif ; s'interrompt dès que l'utilisateur manipule la vue. */
function CameraRig({ goalRef, controlsRef }: { goalRef: React.RefObject<CamGoal | null>; controlsRef: React.RefObject<OrbitControlsImpl | null> }) {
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
    const a = 1 - Math.exp(-dt * 4);
    camera.position.lerp(g.position, a);
    c.target.lerp(g.target, a);
    c.update();
    if (camera.position.distanceTo(g.position) < 0.02 && c.target.distanceTo(g.target) < 0.02) goalRef.current = null;
  });
  return null;
}

/** Studio neutre : environnement généré localement (aucun HDR téléchargé), sol, ombres de contact. */
function Studio({ ground }: { ground: string }) {
  return (
    <>
      <ambientLight intensity={0.25} />
      <directionalLight position={[30, 50, 25]} intensity={1.6} />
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
  );
}

function Viewer(props: {
  scene: THREE.Group;
  explodeTarget: number;
  factorRef: React.RefObject<number>;
  info: MeshInfo;
  selected: string | null;
  hidden?: ReadonlySet<string>;
  goalRef: React.RefObject<CamGoal | null>;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  onSelect: (name: string | null) => void;
  onReady: (index: RideModelIndex) => void;
}) {
  const { scene, info, goalRef, onReady } = props;
  const index = useMemo(() => indexRideModel(scene), [scene]);
  const [hover, setHover] = useState<{ name: string; point: THREE.Vector3 } | null>(null);
  useEffect(() => onReady(index), [index, onReady]);
  useEffect(() => {
    const g = index.cameras.find((c) => c.name === "CAM_GLOBAL");
    if (g) goalRef.current = { position: g.position.clone(), target: g.target.clone() };
  }, [index, goalRef]);

  const hovered = hover ? index.parts.find((p) => p.name === hover.name) : undefined;
  const hoveredInfo = hovered ? info[hovered.name] : undefined;
  return (
    <>
      <RideModel
        index={index}
        scene={scene}
        explodeTarget={props.explodeTarget}
        factorRef={props.factorRef}
        info={info}
        selected={props.selected}
        hovered={hover?.name ?? null}
        hidden={props.hidden}
        onHover={(name, point) => setHover(name && point ? { name, point } : null)}
        onSelect={props.onSelect}
      />
      {hovered && hover && (
        <Html position={hover.point} style={{ pointerEvents: "none" }} zIndexRange={[20, 0]}>
          <div className="rt-tip">
            <strong>{hoveredInfo?.label ?? hovered.libelle}</strong>
            {hoveredInfo && (
              <span>
                <i style={{ background: wearHex(hoveredInfo.wear) }} />
                Usure {hoveredInfo.wear} %
              </span>
            )}
          </div>
        </Html>
      )}
      <CameraRig goalRef={goalRef} controlsRef={props.controlsRef} />
    </>
  );
}

export interface RideSceneProps {
  scene: THREE.Group | undefined;
  status: string | null;
  info: MeshInfo;
  selected: string | null;
  onSelect: (mesh: string | null) => void;
  /** Barre d'outils complète (plein écran) ou réduite (inline). */
  full: boolean;
  ground: string;
}

export function RideScene({ scene, status, info, selected, onSelect, full, ground }: RideSceneProps) {
  const [exploded, setExploded] = useState(true);
  const [explode, setExplode] = useState(50);
  const [isolate, setIsolate] = useState(false);
  const [index, setIndex] = useState<RideModelIndex | null>(null);
  const factorRef = useRef(0);
  const goalRef = useRef<CamGoal | null>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const hidden = useMemo(
    () => (isolate && selected && index ? new Set(index.parts.filter((p) => p.name !== selected).map((p) => p.name)) : undefined),
    [isolate, selected, index],
  );

  // Une sélection (arbre, liste ou clic 3D) cadre la pièce.
  useEffect(() => {
    if (!index || !selected) return;
    const part = index.parts.find((p) => p.name === selected);
    const c = controlsRef.current;
    if (part && c) goalRef.current = partGoal(part, c, factorRef.current);
  }, [selected, index]);

  const reframe = () => {
    const g = index?.cameras.find((c) => c.name === "CAM_GLOBAL");
    if (g) goalRef.current = { position: g.position.clone(), target: g.target.clone() };
  };

  return (
    <section className="rt-scene" aria-label="Scène 3D de l'attraction">
      <Canvas
        className="rt-canvas"
        camera={{ position: [-60, 60, 110], fov: 35, near: 0.1, far: 400 }}
        dpr={[1, 2]}
        gl={{ alpha: true }}
        onPointerMissed={() => onSelect(null)}
      >
        <Studio ground={ground} />
        <Suspense fallback={null}>
          {scene && (
            <Viewer
              key={scene.uuid}
              scene={scene}
              explodeTarget={exploded ? explode / 100 : 0}
              factorRef={factorRef}
              info={info}
              selected={selected}
              hidden={hidden}
              goalRef={goalRef}
              controlsRef={controlsRef}
              onSelect={onSelect}
              onReady={setIndex}
            />
          )}
        </Suspense>
        <OrbitControls ref={controlsRef} makeDefault maxPolarAngle={Math.PI / 2.05} minDistance={2} maxDistance={160} enableDamping />
      </Canvas>

      {status && <div className="rt-scene-state">{status}</div>}

      <div className="rt-float rt-tools">
        <div className="rt-seg" role="group" aria-label="Mode de vue">
          <button type="button" className={!exploded ? "on" : ""} aria-pressed={!exploded} onClick={() => setExploded(false)}>Vue normale</button>
          <button type="button" className={exploded ? "on" : ""} aria-pressed={exploded} onClick={() => setExploded(true)}>Vue éclatée</button>
        </div>
        {full && exploded && (
          <label className="rt-range">
            <span>Écartement</span>
            <input type="range" min={10} max={100} value={explode} onChange={(e) => setExplode(Number(e.target.value))} />
          </label>
        )}
        {full && (
          <button type="button" className={`rt-ibtn${isolate ? " on" : ""}`} aria-pressed={isolate} disabled={!selected} onClick={() => setIsolate((v) => !v)} title="Isoler la pièce sélectionnée">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4" /></svg>
          </button>
        )}
        <button type="button" className="rt-ibtn" onClick={reframe} title="Recadrer" aria-label="Recadrer">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg>
        </button>
      </div>

      <div className="rt-float rt-legend">
        <span className="rt-ovl">Usure des pièces</span>
        <div className="rt-row">
          {WEAR_LEGEND.map((l) => (
            <span key={l.label} className="rt-row"><span className="rt-dot" style={{ background: l.c }} />{l.label}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
