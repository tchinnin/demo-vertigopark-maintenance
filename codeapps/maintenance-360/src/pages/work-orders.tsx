import { PageHeader } from "@/components/shell/page-header"

/** Ordres de travail — mockup screen `ot`. Content (toolbar, saved views, grid, detail) comes later. */
export default function WorkOrdersPage() {
  return (
    <PageHeader
      variant="toolbar"
      title="Ordres de travail"
      titleAside={<span className="vm-chip vm-num vm-chip-strong">55 012 ordres de travail</span>}
    />
  )
}
