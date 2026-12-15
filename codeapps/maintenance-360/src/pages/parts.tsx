import { Badge } from "@tchinnin-demo-vertigo/ui"
import { PageHeader } from "@/components/shell/page-header"

/** Pièces & stock — mockup screen `pieces`. Content (tabs, toolbar, grid, detail) comes later. */
export default function PartsPage() {
  return (
    <PageHeader
      variant="tabs"
      title="Pièces & stock"
      titleAside={<Badge tone="neutral" dot={false}>18 640 pièces installées</Badge>}
    />
  )
}
