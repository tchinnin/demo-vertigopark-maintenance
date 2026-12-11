/** Arbre des pièces (plein écran) : attraction › chemin dans l'arbre (tchinnin_treepath) › pièces, avec cases à cocher pour l'OT. */
import { useMemo, useState } from "react";
import { WEAR_THRESHOLDS, type PartView } from "../../src/contracts";
import { normalize } from "../../src/domain";
import { wearVar } from "./model";

type Node = { key: string; label: string; depth: number; part?: PartView; children: Node[]; maxWear: number };

const collator = new Intl.Collator("fr", { numeric: true });

export function buildTree(rootLabel: string, parts: PartView[]): Node {
  const root: Node = { key: "root", label: rootLabel, depth: 0, children: [], maxWear: 0 };
  for (const p of parts) {
    const segments = p.treePath.split("/").map((s) => s.trim()).filter(Boolean);
    let cur = root;
    segments.slice(0, -1).forEach((seg, i) => {
      const key = `${cur.key}/${seg}`;
      let next = cur.children.find((c) => c.key === key);
      if (!next) cur.children.push((next = { key, label: seg, depth: i + 1, children: [], maxWear: 0 }));
      cur = next;
    });
    cur.children.push({ key: p.id, label: segments.at(-1) ?? p.label, depth: cur.depth + 1, part: p, children: [], maxWear: p.wear });
  }
  const finish = (n: Node): number => {
    n.children.sort((a, b) => Number(!!a.part) - Number(!!b.part) || collator.compare(a.label, b.label));
    n.maxWear = n.part ? n.part.wear : Math.max(0, ...n.children.map(finish));
    return n.maxWear;
  };
  finish(root);
  return root;
}

type Props = {
  rideName: string;
  parts: PartView[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  checked: ReadonlySet<string>;
  onToggle: (id: string) => void;
};

export function PartsTree({ rideName, parts, selectedId, onSelect, checked, onToggle }: Props) {
  const [query, setQuery] = useState("");
  const [wornOnly, setWornOnly] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const visible = useMemo(() => {
    const q = normalize(query);
    return parts.filter(
      (p) => (!wornOnly || p.wear >= WEAR_THRESHOLDS.warn) && (!q || normalize(`${p.treePath} ${p.label} ${p.reference.code}`).includes(q)),
    );
  }, [parts, query, wornOnly]);
  const tree = useMemo(() => buildTree(rideName, visible), [rideName, visible]);
  const filtering = !!query || wornOnly;

  const isOpen = (n: Node) => open[n.key] ?? (n.depth === 0 || filtering || n.maxWear >= WEAR_THRESHOLDS.warn || n.children.some((c) => c.key === selectedId));
  const rows: Node[] = [];
  const walk = (n: Node) => {
    rows.push(n);
    if (!n.part && isOpen(n)) n.children.forEach(walk);
  };
  walk(tree);

  return (
    <div className="rt-tree-wrap">
      <div className="rt-tree-filters">
        <input type="search" className="rt-input" placeholder="Filtrer les pièces…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Filtrer les pièces" />
        <label className="rt-check">
          <input type="checkbox" checked={wornOnly} onChange={(e) => setWornOnly(e.target.checked)} />
          Usées (≥ {WEAR_THRESHOLDS.warn} %)
        </label>
      </div>
      <div role="tree" aria-label="Arbre des pièces" className="rt-tree">
        {rows.map((n) => {
          const p = n.part;
          const o = !p && isOpen(n);
          return (
            <div
              key={n.key}
              role="treeitem"
              aria-expanded={p ? undefined : o}
              aria-selected={p ? p.id === selectedId : undefined}
              className={`rt-trow${p && p.id === selectedId ? " sel" : ""}`}
              style={{ paddingLeft: 6 + n.depth * 14 }}
            >
              {p ? (
                <input
                  type="checkbox"
                  className="rt-tcheck"
                  checked={checked.has(p.id)}
                  disabled={!!p.openWorkOrder}
                  onChange={() => onToggle(p.id)}
                  aria-label={`Inclure ${p.label} dans l'OT`}
                  title={p.openWorkOrder ? `Déjà dans ${p.openWorkOrder.number}` : "Inclure dans l'OT"}
                />
              ) : (
                <button type="button" className="rt-tchev" onClick={() => setOpen((s) => ({ ...s, [n.key]: !o }))} aria-label={o ? "Replier" : "Déplier"}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">{o ? <path d="m6 9 6 6 6-6" /> : <path d="m9 6 6 6-6 6" />}</svg>
                </button>
              )}
              <button
                type="button"
                className="rt-tlabel"
                style={{ fontWeight: p ? 400 : 600 }}
                onClick={() => (p ? onSelect(p.id) : setOpen((s) => ({ ...s, [n.key]: !o })))}
              >
                {n.label}
                {p?.openWorkOrder && <span className="rt-chip rt-mono">{p.openWorkOrder.number}</span>}
              </button>
              <span className="rt-num rt-twear" style={{ color: wearVar(n.maxWear) }}>
                {p ? `${p.wear} %` : n.children.length ? `max ${n.maxWear} %` : ""}
              </span>
            </div>
          );
        })}
        {!visible.length && <p className="rt-muted rt-pad">Aucune pièce ne correspond.</p>}
      </div>
    </div>
  );
}
