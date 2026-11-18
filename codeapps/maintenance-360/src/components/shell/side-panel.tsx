import { useState, type ReactNode } from "react"
import { CollapseLeftIcon, CollapseRightIcon } from "./icons"

type Props = {
  side: "left" | "right"
  title: string
  /** Muted count next to the title (left panels). */
  count?: ReactNode
  /** Open width (mockup `leftFull` / `rightFull`). */
  width: number
  /** Body padding (mockup `leftPad`: 12px on Équipement and Techniciens, 14px elsewhere). */
  padding?: number
  children: ReactNode
}

/**
 * Collapsible side panel — mockup `aside.side` + `.pnl` + `.strip` (40px vertical strip when folded).
 * Left panels fold towards the left, right panels towards the right.
 */
export function SidePanel({ side, title, count, width, padding = 14, children }: Props) {
  const [open, setOpen] = useState(true)
  const left = side === "left"
  const FoldIcon = left ? CollapseLeftIcon : CollapseRightIcon
  const UnfoldIcon = left ? CollapseRightIcon : CollapseLeftIcon

  return (
    <aside className="vm-side" style={{ width: open ? width : 40 }} aria-label={title}>
      <div
        className="vm-pnl"
        style={{ [left ? "left" : "right"]: 0, width, opacity: open ? 1 : 0, pointerEvents: open ? "auto" : "none" }}
      >
        <div className="vm-pnl-h">
          <h2>{title}</h2>
          {count !== undefined && <span className="vm-muted vm-num vm-pnl-h-meta">{count}</span>}
          <div className="vm-grow" />
          <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label={`Replier le panneau ${title}`} onClick={() => setOpen(false)}>
            <FoldIcon />
          </button>
        </div>
        <div className="vm-pb" style={{ padding }}>{children}</div>
      </div>
      <div className="vm-strip" style={{ opacity: open ? 0 : 1, pointerEvents: open ? "none" : "auto" }}>
        <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label={`Déplier le panneau ${title}`} onClick={() => setOpen(true)}>
          <UnfoldIcon />
        </button>
        <span className="vm-vlabel">{title}</span>
      </div>
    </aside>
  )
}
