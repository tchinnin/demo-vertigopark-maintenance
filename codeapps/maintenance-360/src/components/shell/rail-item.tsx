import type { ReactNode } from "react"
import { Link } from "react-router-dom"
import { cn } from "@/lib/utils"

type Props = {
  label: string
  icon: ReactNode
  /** Route of the item; without it the item is a plain button (e.g. Paramètres, not built yet). */
  to?: string
  on?: boolean
  ariaLabel?: string
  /** Tooltip shown when the rail is collapsed (defaults to the label). */
  tip?: string
  count?: number
}

/** Rail item — mockup `.ri` (icon, `.lbl`, optional `.cnt` badge, `.tip` for the collapsed rail). */
export function RailItem({ label, icon, to, on = false, ariaLabel, tip, count }: Props) {
  const content = (
    <>
      {icon}
      <span className="lbl">{label}</span>
      {count !== undefined && count > 0 && <span className="cnt">{count}</span>}
      <span className="tip">{tip ?? label}</span>
    </>
  )

  if (!to) {
    return (
      <button type="button" className="vm-ri" aria-label={ariaLabel ?? label}>
        {content}
      </button>
    )
  }

  return (
    <Link
      to={to}
      className={cn("vm-ri", on && "on")}
      aria-label={ariaLabel ?? label}
      aria-current={on ? "page" : undefined}
    >
      {content}
    </Link>
  )
}
