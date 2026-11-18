import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Screen header paddings, per mockup screen:
 * - `groupe`  18px 14px 14px (Vue groupe)
 * - `default` 16px 14px 14px (Parcs, Équipement, Techniciens)
 * - `toolbar` 16px 14px 12px (Planning, Ordres de travail — a toolbar row follows)
 * - `tabs`    16px 14px 0    (Pièces & stock — tabs follow)
 */
type Variant = "groupe" | "default" | "toolbar" | "tabs"

type Props = {
  title: ReactNode
  /** Rendered right of the title, 10px gap (chip, code, status tag…). */
  titleAside?: ReactNode
  subtitle?: ReactNode
  /** Header buttons, right-aligned (12px gap). */
  actions?: ReactNode
  /** Rows under the title row (toolbars, tabs, KPI cards). */
  children?: ReactNode
  variant?: Variant
}

/** Screen header — mockup "En-têtes d'écran" (h1 22/28 Bricolage 700, subtitle 13px muted). */
export function PageHeader({ title, titleAside, subtitle, actions, children, variant = "default" }: Props) {
  const heading = <h1 className="vm-disp vm-h1">{title}</h1>

  return (
    <div className={cn("vm-ph", `vm-ph-${variant}`)}>
      <div className="vm-row vm-ph-row">
        <div className="vm-ph-main">
          {titleAside ? (
            <div className="vm-row vm-ph-title">
              {heading}
              {titleAside}
            </div>
          ) : (
            heading
          )}
          {subtitle}
        </div>
        {actions}
      </div>
      {children}
    </div>
  )
}
