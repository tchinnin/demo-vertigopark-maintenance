import { useRef, useState, type PointerEvent, type ReactNode } from "react"
import { cn } from "@/lib/utils"
import { ChevronDownIcon } from "./icons"

type Props = {
  title: string
  subtitle?: ReactNode
  /** Right part of the header (type legend, "Ouvrir le planning"…). */
  legend?: ReactNode
  /** Mockup `dockCollapsible`: false on the Attraction screen. */
  collapsible?: boolean
  children: ReactNode
}

/** Mockup: `dockH` 300 by default, dragged between 140 and 560; 44px when folded. */
const H = { initial: 300, min: 140, max: 560, folded: 44 } as const

/** Bottom dock — mockup `section.dock` with its resize grip and fold toggle. */
export function Dock({ title, subtitle, legend, collapsible = true, children }: Props) {
  const [open, setOpen] = useState(true)
  const [height, setHeight] = useState<number>(H.initial)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{ y0: number; h0: number } | null>(null)
  const isOpen = !collapsible || open

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    drag.current = { y0: e.clientY, h0: height }
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (d) setHeight(Math.max(H.min, Math.min(H.max, d.h0 - (e.clientY - d.y0))))
  }
  const endDrag = () => {
    drag.current = null
    setDragging(false)
  }

  return (
    <section className={cn("vm-dock", dragging && "drag")} style={{ height: isOpen ? height : H.folded }} aria-label={title}>
      {isOpen && (
        <div className="vm-grip" title="Glisser pour redimensionner" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
          <span />
        </div>
      )}
      <div className="vm-pnl-h">
        <h2>{title}</h2>
        {subtitle && <span className="vm-muted vm-pnl-h-meta">{subtitle}</span>}
        <div className="vm-grow" />
        {legend}
        {collapsible && (
          <button type="button" className="vm-ibtn vm-ibtn-sm" aria-label={`${isOpen ? "Replier" : "Déplier"} le dock`} aria-expanded={isOpen} onClick={() => setOpen((o) => !o)}>
            <ChevronDownIcon style={{ transform: `rotate(${isOpen ? 0 : 180}deg)`, transition: "transform 200ms" }} />
          </button>
        )}
      </div>
      <div className="vm-dock-body">{children}</div>
    </section>
  )
}
