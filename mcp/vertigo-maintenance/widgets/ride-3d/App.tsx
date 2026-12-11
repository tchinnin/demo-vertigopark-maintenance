/**
 * Widget « attraction en 3D » : inline = scène 3D + pièces les plus usées ;
 * plein écran = arbre des pièces | scène 3D | fiche pièce + création d'OT.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type * as THREE from "three";
import { WEAR_THRESHOLDS, type RideView } from "../../src/contracts";
import type { Bridge } from "@shared/bridge";
import { loadRideModel, wearVar } from "./model";
import { PartSheet } from "./PartSheet";
import { PartsTree } from "./PartsTree";
import { RideScene, type MeshInfo } from "./Scene";
import { WorkOrderForm, type WorkOrderInput } from "./WorkOrderForm";

const STATUS_CLASS: Record<string, string> = { Ouvert: "open", "Fermé pour maintenance": "maint", "En panne": "down" };
const fmtDateTime = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" }).format(new Date(iso)) : "non planifié";

/** Pièces critiques sans OT ouvert : proposées d'office dans l'OT. */
const defaultChecked = (view: RideView) =>
  new Set(view.parts.filter((p) => p.wear > WEAR_THRESHOLDS.critical && !p.openWorkOrder).map((p) => p.id));

export function RideApp({ bridge }: { bridge: Bridge<RideView> }) {
  const view = bridge.data;
  const full = bridge.displayMode === "fullscreen";
  const [scene, setScene] = useState<THREE.Group>();
  const [status, setStatus] = useState<string | null>("Chargement du modèle 3D…");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const assetTypeId = view?.model.fileName ? view.model.assetTypeId : null;
  useEffect(() => {
    if (!view) return;
    if (!assetTypeId) {
      setStatus("Pas de modèle 3D pour ce type d'équipement");
      return;
    }
    let alive = true;
    setStatus("Chargement du modèle 3D…");
    loadRideModel(bridge, assetTypeId, (loaded, total) => alive && setStatus(`Chargement du modèle 3D… ${Math.round((loaded / total) * 100)} %`))
      .then((s) => {
        if (!alive) return;
        setScene(s);
        setStatus(null);
      })
      .catch((e: unknown) => alive && setStatus(`Modèle 3D indisponible : ${e instanceof Error ? e.message : String(e)}`));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetTypeId, bridge.connected]);

  // Nouvelle attraction ou OT créé : sélection par défaut = pièces critiques encore libres.
  const viewKey = view ? `${view.ride.id}:${view.created?.id ?? ""}` : "";
  useEffect(() => {
    if (view) setChecked(defaultChecked(view));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey]);

  const info = useMemo<MeshInfo>(() => {
    const m: MeshInfo = {};
    for (const p of view?.parts ?? []) if (p.meshName) m[p.meshName] = { wear: p.wear, label: p.label };
    return m;
  }, [view?.parts]);
  const byMesh = useMemo(() => new Map((view?.parts ?? []).filter((p) => p.meshName).map((p) => [p.meshName!, p])), [view?.parts]);
  const selected = view?.parts.find((p) => p.id === selectedId) ?? null;

  const toggle = useCallback((id: string) => {
    setChecked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }, []);

  const createWorkOrder = async (input: WorkOrderInput) => {
    if (!view) return;
    setBusy(true);
    setError(null);
    const res = await bridge.callTool<RideView>("create_work_order", { ride: view.ride.id, ...input });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    bridge.setData(res.data);
    const wo = res.data.created;
    if (wo) {
      await bridge.tellModel(
        `L'utilisateur a créé depuis le widget l'ordre de travail ${wo.number} « ${wo.title} » sur ${view.ride.name} (${view.ride.code}) : ` +
          `${input.partIds.length} pièce(s), priorité ${wo.priority.toLowerCase()}, début ${fmtDateTime(wo.plannedStart)}.`,
      );
    }
  };

  if (!view) return <div className="rt-empty">Chargement de l'attraction…</div>;
  const { ride, parts } = view;
  const critical = parts.filter((p) => p.wear > WEAR_THRESHOLDS.critical).length;
  const warn = parts.filter((p) => p.wear >= WEAR_THRESHOLDS.warn && p.wear <= WEAR_THRESHOLDS.critical).length;
  const ground = document.documentElement.classList.contains("light") ? "#E7E4EE" : "#1A1822";

  const header = (
    <header className="rt-head">
      <div className="rt-grow" style={{ minWidth: 0 }}>
        <div className="rt-ovl">{ride.parkName}{ride.zoneName ? ` › ${ride.zoneName}` : ""} · {ride.typeName}</div>
        <h1 className="rt-h1">
          {ride.name} <span className="rt-mono rt-muted rt-code">{ride.code}</span>
        </h1>
      </div>
      <span className={`rt-status ${STATUS_CLASS[ride.status] ?? ""}`}><i />{ride.status}</span>
      {bridge.canFullscreen && (
        <button type="button" className="rt-btn" onClick={() => void bridge.requestDisplayMode(full ? "inline" : "fullscreen")}>
          {full ? "Réduire" : "Plein écran"}
        </button>
      )}
    </header>
  );

  const banner = (
    <>
      {view.created && (
        <div className="rt-banner ok" role="status">
          OT <span className="rt-mono">{view.created.number}</span> créé : {view.created.title} · {fmtDateTime(view.created.plannedStart)}
        </div>
      )}
      {error && <div className="rt-banner err" role="alert">{error}</div>}
    </>
  );

  const sceneEl = (
    <RideScene
      scene={scene}
      status={status}
      info={info}
      selected={selected?.meshName ?? null}
      onSelect={(mesh) => setSelectedId(mesh ? (byMesh.get(mesh)?.id ?? null) : null)}
      full={full}
      ground={ground}
    />
  );

  if (!full) {
    const top = parts.slice(0, 5);
    return (
      <div className="rt-app inline">
        {header}
        {banner}
        <div className="rt-inline">
          {sceneEl}
          <aside className="rt-top">
            {selected ? (
              <>
                <PartSheet part={selected} compact />
                <button type="button" className="rt-link" onClick={() => setSelectedId(null)}>← Pièces les plus usées</button>
              </>
            ) : (
              <>
                <div className="rt-ovl">Pièces les plus usées</div>
                {top.map((p) => (
                  <button key={p.id} type="button" className="rt-toprow" onClick={() => setSelectedId(p.id)}>
                    <span className="rt-ellipsis">{p.label}</span>
                    <span className="rt-num" style={{ color: wearVar(p.wear) }}>{p.wear} %</span>
                    <span className="rt-bar sm"><span style={{ width: `${p.wear}%`, background: wearVar(p.wear) }} /></span>
                  </button>
                ))}
              </>
            )}
          </aside>
        </div>
        <footer className="rt-foot">
          <span><b className="rt-num" style={{ color: "var(--wear-4)" }}>{critical}</b> critique{critical > 1 ? "s" : ""}</span>
          <span><b className="rt-num" style={{ color: "var(--wear-3)" }}>{warn}</b> à surveiller</span>
          <span><b className="rt-num">{parts.length}</b> pièces suivies</span>
          <span><b className="rt-num">{view.workOrders.length}</b> OT ouvert{view.workOrders.length > 1 ? "s" : ""}</span>
          <span className="rt-grow" />
          {bridge.canFullscreen && (
            <button type="button" className="rt-btn pri" onClick={() => void bridge.requestDisplayMode("fullscreen")}>
              Planifier un remplacement
            </button>
          )}
        </footer>
      </div>
    );
  }

  return (
    <div className="rt-app full">
      {header}
      {banner}
      <div className="rt-full">
        <aside className="rt-panel">
          <div className="rt-panel-title">Arbre des pièces <span className="rt-muted rt-small">{parts.length}</span></div>
          <PartsTree rideName={ride.name} parts={parts} selectedId={selectedId} onSelect={setSelectedId} checked={checked} onToggle={toggle} />
        </aside>
        {sceneEl}
        <aside className="rt-panel rt-right">
          {selected ? (
            <PartSheet part={selected} />
          ) : (
            <p className="rt-muted rt-small rt-pad">Sélectionnez une pièce dans l'arbre ou dans la scène 3D pour voir sa fiche.</p>
          )}
          <WorkOrderForm view={view} checked={checked} onToggle={toggle} onSubmit={createWorkOrder} busy={busy} />
          {view.workOrders.length > 0 && (
            <div className="rt-wos">
              <div className="rt-ovl">OT ouverts sur l'attraction</div>
              {view.workOrders.map((w) => (
                <div key={w.id} className="rt-wo">
                  <div className="rt-row rt-gap8">
                    <span className="rt-mono">{w.number}</span>
                    <span className={`rt-ot ${w.type === "Préventif" ? "prev" : w.type === "Correctif" ? "corr" : "regl"}`}>{w.type}</span>
                    <span className="rt-muted rt-small">{w.status}</span>
                  </div>
                  <div className="rt-small rt-ellipsis" title={w.title}>{w.title}</div>
                  <div className="rt-muted rt-small">{fmtDateTime(w.plannedStart)} · {w.partIds.length} pièce(s) · priorité {w.priority.toLowerCase()}</div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
