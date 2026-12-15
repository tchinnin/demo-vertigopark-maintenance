/** Création d'un ordre de travail de remplacement des pièces cochées (plein écran). */
import { useEffect, useMemo, useState } from "react";
import type { PartView, RideView, WorkOrderPriority, WorkOrderType } from "../../src/contracts";
import { addDays, estimatedHours, suggestSlot, suggestedPriority } from "../../src/domain";
import { Banner, Button, Combobox, IconButton, Label, TextField } from "@tchinnin-demo-vertigo/ui";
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
              <IconButton icon="close" size="sm" label={`Retirer ${p.label}`} onClick={() => onToggle(p.id)} />
            </li>
          ))}
        </ul>
      )}

      {selected.length > 0 && (<>
      <TextField label="Titre" value={title ?? defaultTitle} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
      <div className="rt-grid2">
        <Combobox
          label="Type"
          searchable={false}
          value={type}
          onChange={(v: string | null) => v && setType(v as WorkOrderType)}
          options={TYPES.map(([value, label]) => ({ value, label }))}
        />
        <Combobox
          label="Priorité"
          searchable={false}
          value={effPriority}
          onChange={(v: string | null) => v && setPriority(v as WorkOrderPriority)}
          options={PRIORITIES.map(([value, label]) => ({ value, label }))}
        />
        <TextField label="Début" type="datetime-local" value={effStart} invalid={invalid} onChange={(e) => setStart(e.target.value)} />
        <TextField
          label="Fin"
          type="datetime-local"
          value={effEnd}
          invalid={invalid}
          error={invalid ? "Doit être après le début" : undefined}
          onChange={(e) => setEnd(e.target.value)}
        />
      </div>
      {!invalid && (
        <Banner tone={overlaps ? "warning" : "success"}>
          {overlaps
            ? `Le créneau chevauche l'ouverture du parc (${hhmm(day!.openingMinute!)}–${hhmm(day!.closingMinute!)}).`
            : day && !day.isOpen
              ? "Parc fermé ce jour-là : aucun impact visiteurs."
              : "Hors heures d'ouverture : aucun impact visiteurs."}
        </Banner>
      )}
      <div className="rt-field">
        <Label htmlFor="rt-note" optional>Commentaire</Label>
        <textarea id="rt-note" className="rt-textarea" rows={2} value={note} maxLength={3000} onChange={(e) => setNote(e.target.value)} />
      </div>
      {(
        <p className="rt-muted rt-small">
          {selected.length} ligne{selected.length > 1 ? "s" : ""} « Remplacement » · durée estimée {String(hours).replace(".", ",")} h · pièces {eur.format(cost)}
          {outOfStock.length > 0 && <span className="rt-warn"> · {outOfStock.length} en rupture de stock</span>}
        </p>
      )}
      <Button variant="primary" icon="plus" loading={busy} disabled={invalid} onClick={() => void submit()}>
        {busy ? "Création…" : "Créer l'ordre de travail"}
      </Button>
      </>)}
    </div>
  );
}
