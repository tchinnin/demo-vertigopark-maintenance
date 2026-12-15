import type { ButtonHTMLAttributes, ReactNode } from "react"
import { cn } from "@/lib/utils"

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & {
  label: string
  /** Glyph that the design system icon set does not have yet (3D tools: frame, isolate, cut plane). */
  children: ReactNode
  on?: boolean
}

/**
 * Small ghost icon button with the design system IconButton look (`vp-btn icon-only ghost sm`), for
 * the 3D tools whose glyph is not in @tchinnin-demo-vertigo/icons. Use IconButton for everything else.
 */
export function ToolButton({ label, children, on, className, ...rest }: Props) {
  return (
    <button type="button" title={label} aria-label={label} {...rest} className={cn("vp-btn icon-only ghost sm", on && "vm-tool-on", className)}>
      {children}
    </button>
  )
}
