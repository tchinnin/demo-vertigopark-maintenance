import { useState } from "react"
import { cn } from "@/lib/utils"
import { ChevronDownIcon, ChevronRightIcon } from "@/components/shell/icons"
import { wearColor } from "@/components/park-3d/park-3d.colors"
import type { Piece, TreeNode } from "./ride-parts"

type Props = { tree: TreeNode; selected: Piece | undefined; onSelect: (name: string) => void }

/** "Arbre des pièces" — mockup screen `equipement`, left panel (`role="tree"`, rows indented 14px per level). */
export function PartsTree({ tree, selected, onSelect }: Props) {
  // Open by default: the root and the path to the selected part (mockup: deep path open, siblings closed).
  const onPath = (n: TreeNode): boolean => n.key === selected?.name || n.children.some(onPath)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const isOpen = (n: TreeNode) => open[n.key] ?? (n.level === 0 || onPath(n))

  const rows: TreeNode[] = []
  const walk = (n: TreeNode) => {
    rows.push(n)
    if (n.children.length && isOpen(n)) n.children.forEach(walk)
  }
  walk(tree)

  return (
    <div role="tree" aria-label="Arbre des pièces" className="vm-tree">
      {rows.map((n) => {
        const leaf = !!n.piece
        const o = !leaf && isOpen(n)
        return (
          <button
            key={n.key}
            type="button"
            role="treeitem"
            aria-expanded={leaf ? undefined : o}
            aria-selected={leaf ? n.key === selected?.name : undefined}
            className={cn("vm-lrow", leaf && n.key === selected?.name && "sel")}
            style={{ paddingLeft: 8 + n.level * 14 }}
            onClick={() => (leaf ? onSelect(n.key) : setOpen((s) => ({ ...s, [n.key]: !o })))}
          >
            <span className="vm-tree-chev">{!leaf && (o ? <ChevronDownIcon /> : <ChevronRightIcon />)}</span>
            <span className="vm-tree-label" style={{ fontWeight: leaf ? 400 : 600 }}>{n.label}</span>
            {n.piece && <span className="vm-num vm-tree-wear" style={{ color: wearColor(n.piece.wear) }}>{n.piece.wear} %</span>}
          </button>
        )
      })}
    </div>
  )
}
