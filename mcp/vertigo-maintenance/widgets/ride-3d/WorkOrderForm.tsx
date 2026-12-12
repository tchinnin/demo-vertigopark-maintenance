/** Création d'un ordre de travail de remplacement des pièces cochées (plein écran). */
import { useEffect, useMemo, useState } from "react";
import type { PartView, RideView, WorkOrderPriority, WorkOrderType } from "../../src/contracts";
import { addDays, estimatedHours, suggestSlot, suggestedPriority } from "../../src/domain";
import { wearVar } from "./model";

const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const toLocal = (date: string, minute: number) => {
  const day = Math.floor(minute / 1440);
  return `${addDays(date, day)}T${hhmm(minute % 1440)}`;
};

const TYPES: Array<[WorkOrderType, string]> = [["Preventive", "Préventif"], ["Corrective", "Correctif"], ["Regulatory", "Réglementaire"]];
const PRIORITIES: Array<[WorkOrderPriority, string]> = [["Low", "Basse"], ["Normal", "Normale"], ["High", "Haute"], ["Urgent", "Urgente"]];

export interface WorkOrderInput {
  partIds: string[];
  title: string;
  type: WorkOrderType;
  priority: WorkOrderPriority;
  plannedStart: string;
  plannedEnd: string;
  description?: string;
}

type Props = {
  view: RideView;
  checked: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onSubmit: (input: WorkOrderInput) => Promise<void>;
  busy: boolean;
};

export function WorkOrderForm({ view, checked, onToggle, onSubmit, busy }: Props) {
  const selected = useMemo(() => view.parts.filter((p) => checked.has(p.id)), [view.parts, checked]);
  const hours = estimatedHours(selected.map((p) => p.reference.replacementMinutes));
  const tomorrow = addDays(view.today, 1);
  const slot = useMemo(() => suggestSlot(view.calendar, hours, tomorrow), [view.calendar, hours, tomorrow]);
  const defaultTitle = `Remplacement de ${selected.length} pièce${selected.length > 1 ? "s" : ""} usée${selected.length > 1 ? "s" : ""} – ${view.ride.name}`;

  const [title, setTitle] = useState<string | null>(null);
  const [type, setType] = useState<WorkOrderType>("Preventive");
  const [priority, setPriority] = useState<WorkOrderPriority | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [note, setNote] = useState("");

  // Après une création, le formulaire repart des valeurs proposées.
  useEffect(() => {
    setTitle(null);
    setPriority(null);
    setStart(null);
    setEnd(null);
    setNote("");
  }, [view.created?.id]);

  const effStart = start ?? toLocal(slot.date, slot.startMinute);
  const effEnd = end ?? toLocal(slot.date, slot.endMinute);
  const effPriority = priority ?? suggestedPriority(selected.map((p) => p.wear));
  const cost = selected.reduce((s, p) => s + (p.reference.unitPrice ?? 0), 0);
  const outOfStock = selected.filter((p) => p.stock === 0);

  // Le créneau choisi chevauche-t-il les heures d'ouverture du parc ?
  const day = view.calendar.find((d) => d.date === effStart.slice(0, 10));
  const startMin = Number(effStart.slice(11, 13)) * 60 + Number(effStart.slice(14, 16));
  const endMin = effEnd.slice(0, 10) === effStart.slice(0, 10) ? Number(effEnd.slice(11, 13)) * 60 + Number(effEnd.slice(14, 16)) : 1440;
  const overlaps = !!day?.isOpen && day.openingMinute != null && day.closingMinute != null && startMin < day.closingMinute && endMin > day.openingMinute;
  const invalid = effEnd <= effStart;

  const submit = () =>
    onSubmit({
      partIds: selected.map((p) => p.id),
      title: (title ?? defaultTitle).trim() || defaultTitle,
      type,
      priority: effPriority,
      plannedStart: effStart,
      plannedEnd: effEnd,
      ...(note.trim() ? { description: note.trim() } : {}),
    });

  return (
    <div className="rt-form">
      <div className="rt-h3">Créer un ordre de travail</div>
      {!selected.length ? (
        <p className="rt-muted rt-small">Cochez les pièces à remplacer dans l'arbre (les pièces critiques sont proposées d'office).</p>
      ) : (
        <ul className="rt-sel">
          {selected.map((p: PartView) => (
            <li key={p.id} className="rt-row">
              <span className="rt-dot" style={{ background: wearVar(p.wear) }} />
              <span className="rt-grow rt-ellipsis" title={p.label}>{p.label}</span>
              <span className="rt-num" style={{ color: wearVar(p.wear) }}>{p.wear} %</span>
              <button type="button" className="rt-x" onClick={() => onToggle(p.id)} aria-label={`Retirer ${p.label}`}>×</button>
            </li>
          ))}
        </ul>
      )}

      {selected.length > 0 && (<>
      <label className="rt-field">
        <span>Titre</span>
        <input className="rt-input" value={title ?? defaultTitle} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="rt-grid2">
        <label className="rt-field">
          <span>Type</span>
          <select className="rt-input" value={type} onChange={(e) => setType(e.target.value as WorkOrderType)}>
            {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="rt-field">
          <span>Priorité</span>
          <select className="rt-input" value={effPriority} onChange={(e) => setPriority(e.target.value as WorkOrderPriority)}>
            {PRIORITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="rt-field">
          <span>Début</span>
          <input type="datetime-local" className="rt-input" value={effStart} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="rt-field">
          <span>Fin</span>
          <input type="datetime-local" className="rt-input" value={effEnd} onChange={(e) => setEnd(e.target.value)} />
        </label>
      </div>
      <p className={`rt-small ${overlaps ? "rt-warn" : "rt-ok"}`}>
        {invalid
          ? "La fin doit être après le début."
          : overlaps
            ? `Attention : le créneau chevauche l'ouverture du parc (${hhmm(day!.openingMinute!)}–${hhmm(day!.closingMinute!)}).`
            : day && !day.isOpen
              ? "Parc fermé ce jour-là : aucun impact visiteurs."
              : "Hors heures d'ouverture : aucun impact visiteurs."}
      </p>
      <label className="rt-field">
        <span>Commentaire (facultatif)</span>
        <textarea className="rt-input" rows={2} value={note} maxLength={3000} onChange={(e) => setNote(e.target.value)} />
      </label>
      {(
        <p className="rt-muted rt-small">
          {selected.length} ligne{selected.length > 1 ? "s" : ""} « Remplacement » · durée estimée {String(hours).replace(".", ",")} h · pièces {eur.format(cost)}
          {outOfStock.length > 0 && <span className="rt-warn"> · {outOfStock.length} en rupture de stock</span>}
        </p>
      )}
      <button type="button" className="rt-btn pri" disabled={busy || invalid} onClick={() => void submit()}>
        {busy ? "Création…" : "Créer l'OT"}
      </button>
      </>)}
    </div>
  );
}
