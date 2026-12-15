/** Fiche de la pièce sélectionnée (maquette écran « equipement », panneau de droite). */
import { WEAR_THRESHOLDS, type PartView } from "../../src/contracts";
import { Badge } from "@tchinnin-demo-vertigo/ui";
import { wearVar } from "./model";

const nf = new Intl.NumberFormat("fr-FR");
const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
export const frDate = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");

export function wearAdvice(wear: number): string {
  if (wear > WEAR_THRESHOLDS.critical) return "Remplacement à planifier en priorité";
  if (wear >= WEAR_THRESHOLDS.warn) return "À surveiller : remplacement à anticiper";
  if (wear >= WEAR_THRESHOLDS.watch) return "Usure normale";
  return "Pièce en bon état";
}

export function PartSheet({ part, compact }: { part: PartView; compact?: boolean }) {
  const c = wearVar(part.wear);
  return (
    <div className="rt-sheet">
      <div>
        <div className="rt-h3">{part.label}</div>
        <div className="rt-muted rt-small">{part.treePath.split("/").join(" › ")}</div>
      </div>
      <div className="rt-row rt-gap8">
        <Badge tone="neutral" dot={false}><span className="rt-mono">{part.reference.code}</span></Badge>
        <Badge tone="neutral" dot={false}>{part.family}</Badge>
        <Badge tone="neutral" dot={false}>Criticité {part.criticality.toLowerCase()}</Badge>
      </div>
      <div>
        <div className="rt-row rt-gap8" style={{ alignItems: "baseline" }}>
          <span className="rt-big rt-num" style={{ color: c }}>{part.wear} %</span>
          <span className="rt-muted">d'usure</span>
        </div>
        <div className="rt-bar"><div style={{ width: `${part.wear}%`, background: c }} /></div>
        <div className="rt-small" style={{ color: c, marginTop: 4 }}>{wearAdvice(part.wear)}</div>
      </div>
      {!compact && (
        <dl className="rt-kv">
          <dt>Compteur</dt><dd className="rt-num">{nf.format(part.counter)} / {nf.format(part.lifespan)} {part.unit}</dd>
          <dt>Fin de vie estimée</dt><dd className="rt-num">{frDate(part.endOfLife)}</dd>
          <dt>Installée le</dt><dd className="rt-num">{frDate(part.installationDate)}</dd>
          <dt>Stock du parc</dt>
          <dd style={part.stock === 0 ? { color: "var(--danger)" } : undefined}>
            {part.stock == null ? "—" : part.stock === 0 ? "Rupture" : `${part.stock} en stock`}
            {part.reference.leadTimeDays != null && <span className="rt-muted"> · délai {part.reference.leadTimeDays} j</span>}
          </dd>
          <dt>Coût unitaire</dt><dd className="rt-num">{part.reference.unitPrice != null ? eur.format(part.reference.unitPrice) : "—"}</dd>
          <dt>Intervention</dt><dd className="rt-num">{part.reference.replacementMinutes != null ? `${part.reference.replacementMinutes} min` : "—"}</dd>
          {part.openWorkOrder && (<><dt>OT ouvert</dt><dd className="rt-mono">{part.openWorkOrder.number}</dd></>)}
        </dl>
      )}
    </div>
  );
}
