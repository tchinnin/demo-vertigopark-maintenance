import { Badge } from "@tchinnin-demo-vertigo/ui"
import { PageHeader } from "@/components/shell/page-header"

/** Ordres de travail — mockup screen `ot`. Content (toolbar, saved views, grid, detail) comes later. */
export default function WorkOrdersPage() {
  return (
    <PageHeader
      variant="toolbar"
      title="Ordres de travail"
      titleAside={<Badge tone="neutral" dot={false}>55 012 ordres de travail</Badge>}
    />
  )
}
