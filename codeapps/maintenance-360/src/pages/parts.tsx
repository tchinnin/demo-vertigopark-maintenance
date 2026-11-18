import { PageHeader } from "@/components/shell/page-header"

/** Pièces & stock — mockup screen `pieces`. Content (tabs, toolbar, grid, detail) comes later. */
export default function PartsPage() {
  return (
    <PageHeader
      variant="tabs"
      title="Pièces & stock"
      titleAside={<span className="vm-chip vm-num vm-chip-strong">18 640 pièces installées</span>}
    />
  )
}
