import { Button, Menu } from "@tchinnin-demo-vertigo/ui"

export type FilterOption = { value: string; label: string; meta?: string }

type Props = {
  label: string
  value: string
  options: FilterOption[]
  onChange: (value: string) => void
}

/** Filter of the explorer ("Statut : Tous ⌄"): design system Menu on a small secondary Button. */
export function FilterChip({ label, value, options, onChange }: Props) {
  const current = options.find((o) => o.value === value) ?? options[0]

  return (
    <Menu
      align="left"
      trigger={
        <Button size="sm" iconRight="chevron-down" aria-label={`${label} : ${current?.label ?? ""}`}>
          <span className="vm-muted">{label}</span>
          {current?.label}
        </Button>
      }
      items={options.map((o) => ({
        label: o.label,
        icon: o.value === value ? "check" : undefined,
        shortcut: o.meta,
        onSelect: () => onChange(o.value),
      }))}
    />
  )
}
