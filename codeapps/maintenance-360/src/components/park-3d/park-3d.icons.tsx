/*
 * 3D tool glyphs that the design system icon set (@tchinnin-demo-vertigo/icons) does not have yet,
 * drawn on its grid (24, 2 px stroke, round caps). Everything else uses the design system `Icon`.
 */
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

type IconProps = { className?: string }

function Svg({ className, children }: IconProps & { children: ReactNode }) {
  return (
    <svg className={cn("vm-ic", className)} viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  )
}

/** Reframe / fit the view. */
export const FrameIcon = (p: IconProps) => <Svg {...p}><path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4" /></Svg>
/** 3D model placeholder (scene states). */
export const CubeIcon = (p: IconProps) => <Svg {...p}><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" /></Svg>
