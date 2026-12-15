import { Badge, Button, Skeleton } from "@tchinnin-demo-vertigo/ui"
import { wearColor } from "@/components/park-3d/park-3d.colors"
import { showWorkOrderCreated } from "@/components/work-order/work-order-toast"
import { wearAdvice } from "@/services/parts.fixtures"
import type { Piece } from "./ride-parts"

const nf = new Intl.NumberFormat("fr-FR")

/** Mockup wear curve (8 points), scaled so that it ends at the part's current wear. */
function curvePoints(wear: number) {
  const ys = [36, 33, 29, 25, 19, 13, 7, 4]
  const xs = [0, 15, 30, 45, 60, 75, 90, 100]
  const k = wear / 96
  return xs.map((x, i) => `${x},${(40 - (40 - ys[i]!) * k).toFixed(1)}`).join(" ")
}

/** "Fiche pièce" — mockup screen `equipement`, right panel. */
export function PartSheet({ piece, assetName }: { piece: Piece; assetName: string }) {
  const c = wearColor(piece.wear)
  return (
    <>
      <div className="vm-sec">
        <div>
          <div className="vm-disp vm-h3">{piece.libelle}</div>
          <div className="vm-muted vm-h3-sub">{assetName} › {piece.group} › {piece.familyLabel}</div>
        </div>
        <div className="vm-row" style={{ gap: 8 }}><Badge tone="neutral" dot={false}><span className="vm-mono">{piece.ref}</span></Badge><Badge tone="neutral" dot={false}>Pièce d'usure</Badge></div>
      </div>
      <div className="vm-sec">
        <div className="vm-row" style={{ alignItems: "baseline", gap: 8 }}><span className="vm-disp vm-num vm-ps-big" style={{ color: c }}>{piece.wear} %</span><span className="vm-muted">d'usure</span></div>
        <div className="vm-bar" style={{ height: 8 }}><div style={{ width: `${piece.wear}%`, background: c }} /></div>
        <div className="vm-ps-advice" style={{ color: c }}>{wearAdvice(piece.wear)}</div>
      </div>
      <div className="vm-sec">
        <dl className="vm-kv">
          <dt>Durée de vie</dt><dd className="vm-num">{piece.life ? `${nf.format(piece.life)} h` : "—"}</dd>
          <dt>Dernier remplacement</dt><dd className="vm-num">{piece.last}</dd>
          <dt>Stock disponible</dt><dd>{piece.stock}</dd>
          <dt>Fournisseur</dt><dd><Skeleton width="70%" style={{ marginTop: 4 }} /></dd>
          <dt>Coût unitaire</dt><dd><Skeleton width="40%" style={{ marginTop: 4 }} /></dd>
        </dl>
      </div>
      <div className="vm-sec">
        <div className="vm-ovl">Courbe d'usure</div>
        <div className="vm-ps-curve">
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
            <polyline points={curvePoints(piece.wear)} fill="none" stroke="var(--ink-muted)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            <line x1="0" y1="6" x2="100" y2="6" stroke="var(--wear-4)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
      </div>
      <div className="vm-row vm-actions">
        <Button variant="primary" className="vm-btn-fill" onClick={() => showWorkOrderCreated(`Remplacement ${piece.libelle}`)}>Planifier le remplacement</Button>
        <Button>Commander</Button>
      </div>
    </>
  )
}
