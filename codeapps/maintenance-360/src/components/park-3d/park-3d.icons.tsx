/* Inline SVG icons copied verbatim from the mockup (screen "parcs"). */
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

export const LayersIcon = (p: IconProps) => <Svg {...p}><path d="m12 2 10 5-10 5L2 7z" /><path d="m2 17 10 5 10-5M2 12l10 5 10-5" /></Svg>
export const RotateIcon = (p: IconProps) => <Svg {...p}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></Svg>
export const PlusIcon = (p: IconProps) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>
export const MinusIcon = (p: IconProps) => <Svg {...p}><path d="M5 12h14" /></Svg>
export const FrameIcon = (p: IconProps) => <Svg {...p}><path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4" /></Svg>
export const CollapseLeftIcon = (p: IconProps) => <Svg {...p}><path d="m11 17-5-5 5-5M18 17l-5-5 5-5" /></Svg>
export const ExpandRightIcon = (p: IconProps) => <Svg {...p}><path d="m13 17 5-5-5-5M6 17l5-5-5-5" /></Svg>
export const ChevronDownIcon = (p: IconProps) => <Svg {...p}><path d="m6 9 6 6 6-6" /></Svg>
export const SearchIcon = (p: IconProps) => <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>
export const CubeIcon = (p: IconProps) => <Svg {...p}><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" /></Svg>
