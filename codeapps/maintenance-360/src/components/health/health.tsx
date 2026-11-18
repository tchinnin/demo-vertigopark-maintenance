import type { CSSProperties } from "react"
import { chipStyle, LEVELS, type Health, type HealthIndicator } from "@/lib/health"
import { cn } from "@/lib/utils"
import "./health.css"

/** The 3 bars (availability · wear · late work orders) — mockup `.glyph`. */
export function HealthGlyph({ health }: { health: Health }) {
  return (
    <span className="vm-glyph" aria-hidden="true">
      {health.bars.map((b, i) => (
        <i key={i} style={{ background: b.color, opacity: b.opacity }} />
      ))}
    </span>
  )
}

type ChipProps = { health: Health; size?: "lg" | "sm"; className?: string; style?: CSSProperties }

/** Global indicator chip — mockup `.ind` + `.glyph` + `h.text`. */
export function HealthChip({ health, size, className, style }: ChipProps) {
  return (
    <span className={cn("vm-ind", size, className)} style={{ ...chipStyle(health.lv), ...style }}>
      <HealthGlyph health={health} />
      {health.text}
    </span>
  )
}

/** One indicator chip — mockup `.ind` with its `.d` dot (`{{i.text}}`, optionally prefixed by `{{i.k}}`). */
export function IndicatorChip({ ind, withKey, slim }: { ind: HealthIndicator; withKey?: boolean; slim?: boolean }) {
  return (
    <span className={cn("vm-ind", slim && "slim")} style={chipStyle(ind.lv)}>
      <span className="vm-ind-d" style={{ background: ind.color }} />
      {withKey ? `${ind.k} ${ind.text}` : ind.text}
    </span>
  )
}

/** Detail rows: label, value chip, level — mockup `.ttr`. */
export function HealthDetail({ health }: { health: Health }) {
  return (
    <>
      {health.inds.map((i) => (
        <div key={i.k} className="vm-ttr">
          <span className="vm-muted">{i.label}</span>
          <IndicatorChip ind={i} />
          <span className="vm-muted vm-ttr-level">{i.level}</span>
        </div>
      ))}
    </>
  )
}

/** The 4 levels with their dot — mockup `levels`. */
export function HealthLegend({ className }: { className?: string }) {
  return (
    <>
      {LEVELS.map(([label, c]) => (
        <span key={label} className={cn("vm-row", className)}>
          <span className="vm-dot" style={{ background: c }} />
          {label}
        </span>
      ))}
    </>
  )
}
