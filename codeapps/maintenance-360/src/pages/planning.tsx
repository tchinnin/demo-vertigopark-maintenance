import { PageHeader } from "@/components/shell/page-header"

/** Planning — mockup screen `planning`. Content (toolbar, Gantt, backlog, detail) comes later. */
export default function PlanningPage() {
  return (
    <PageHeader
      variant="toolbar"
      title="Planning"
      subtitle={
        <div className="vm-muted vm-sub">Semaine 45 · du 2 au 8 nov. 2026 · 412 OT planifiés · 86 dans le backlog</div>
      }
    />
  )
}
