import { useState, type KeyboardEvent } from "react"
import { Link, useNavigate } from "react-router-dom"
import * as Popover from "@radix-ui/react-popover"
import { cn } from "@/lib/utils"
import { CheckIcon, UpDownIcon } from "./icons"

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

type Props = { crumb: Crumb }

/** Moves focus between the menu items with the arrow / Home / End keys. */
function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'))
  if (items.length === 0) return
  const index = items.indexOf(document.activeElement as HTMLElement)
  const last = items.length - 1
  const next =
    event.key === "ArrowDown" ? (index < last ? index + 1 : 0)
    : event.key === "ArrowUp" ? (index > 0 ? index - 1 : last)
    : event.key === "Home" ? 0
    : event.key === "End" ? last
    : null
  if (next === null) return
  event.preventDefault()
  items[next]?.focus()
}

/**
 * One breadcrumb level, as in the mockup: the label navigates, the ⇅ button opens a menu
 * listing the siblings (title in overline, check mark on the current one).
 * The menu is rendered inside the crumb and placed by CSS exactly like the mockup
 * (`.menu{position:absolute;top:38px;left:0}`, see shell.css); Radix provides the behaviour
 * (focus, Escape, outside click). Anchor/side/offset keep Radix's own computation consistent.
 */
export function BreadcrumbSwitcher({ crumb }: Props) {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()

  const handlePick = (to: string) => {
    setOpen(false)
    navigate(to)
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen} modal>
      <Popover.Anchor asChild>
        <div className="vm-crumb">
          <Link
            to={crumb.to}
            className={cn("vm-crumb-l", crumb.current && "cur")}
            aria-current={crumb.current ? "page" : undefined}
          >
            {crumb.label}
          </Link>
          <Popover.Trigger asChild>
            <button
              type="button"
              className={cn("vm-crumb-t", open && "open")}
              aria-label={`Changer de ${crumb.level}`}
              aria-haspopup="menu"
            >
              <UpDownIcon className="vm-crumb-t-ic" />
            </button>
          </Popover.Trigger>
          <Popover.Content
            className="vm-menu"
            role="menu"
            aria-label={crumb.menuTitle}
            side="bottom"
            align="start"
            sideOffset={10}
            avoidCollisions={false}
            onKeyDown={handleMenuKeyDown}
          >
            <div className="vm-mh vm-ovl">{crumb.menuTitle}</div>
            {crumb.options.map((option) => (
              <button
                key={option.key}
                type="button"
                className="vm-mi"
                role="menuitem"
                onClick={() => handlePick(option.to)}
              >
                <span>{option.label}</span>
                <span className="meta">{option.meta}</span>
                {option.current && <CheckIcon className="chk" />}
              </button>
            ))}
          </Popover.Content>
        </div>
      </Popover.Anchor>
    </Popover.Root>
  )
}
