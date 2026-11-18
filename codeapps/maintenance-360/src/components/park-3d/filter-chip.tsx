import { useState } from "react"
import * as Popover from "@radix-ui/react-popover"
import { ChevronDownIcon } from "./park-3d.icons"

export type FilterOption = { value: string; label: string; meta?: string }

type Props = {
  label: string
  value: string
  options: FilterOption[]
  onChange: (value: string) => void
}

/** Filter chip of the explorer (mockup `.chip` "Zone Toutes ⌄") opening a menu in the shell menu style. */
export function FilterChip({ label, value, options, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.value === value) ?? options[0]

  const handlePick = (next: string) => {
    setOpen(false)
    onChange(next)
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" className="vm-chip-f" aria-haspopup="menu">
          <span className="vm-muted">{label}</span>
          {current?.label}
          <ChevronDownIcon />
        </button>
      </Popover.Trigger>
      <Popover.Content className="vm-menu" role="menu" aria-label={label} side="bottom" align="start" sideOffset={6}>
        <div className="vm-mh vm-ovl">{label}</div>
        {options.map((o) => (
          <button key={o.value} type="button" role="menuitemradio" aria-checked={o.value === value} className="vm-mi" onClick={() => handlePick(o.value)}>
            <span>{o.label}</span>
            {o.meta && <span className="meta">{o.meta}</span>}
          </button>
        ))}
      </Popover.Content>
    </Popover.Root>
  )
}
