import { Link, useNavigate } from "react-router-dom"
import { IconButton, Menu } from "@tchinnin-demo-vertigo/ui"
import { cn } from "@/lib/utils"

export type CrumbOption = { key: string; label: string; meta: string; current: boolean; to: string }

export type Crumb = {
  key: string
  label: string
  /** Level name used in the switcher's aria-label ("Changer de parc"). */
  level: string
  menuTitle: string
  options: CrumbOption[]
  to: string
  current: boolean
}

/**
 * One breadcrumb level: the label navigates, the chevron opens a design system Menu listing the
 * siblings (meta on the right, check mark on the current one).
 */
export function BreadcrumbSwitcher({ crumb }: { crumb: Crumb }) {
  const navigate = useNavigate()

  return (
    <div className="vm-crumb">
      <Link to={crumb.to} className={cn("vm-crumb-l", crumb.current && "cur")} aria-current={crumb.current ? "page" : undefined}>
        {crumb.label}
      </Link>
      <Menu
        align="left"
        trigger={<IconButton icon="chevron-down" size="sm" label={`Changer de ${crumb.level} (${crumb.menuTitle})`} className="vm-crumb-t" />}
        items={crumb.options.map((o) => ({
          label: o.label,
          icon: o.current ? "check" : undefined,
          shortcut: o.meta || undefined,
          onSelect: () => navigate(o.to),
        }))}
      />
    </div>
  )
}
