import { PageHeader } from "@/components/shell/page-header"

/** Techniciens — mockup screen `techniciens`. Content (team list, technician sheet) comes later. */
export default function TechniciansPage() {
  return (
    <PageHeader
      title="Techniciens"
      subtitle={
        <div className="vm-muted vm-sub">214 techniciens · 12 parcs · 38 en intervention · 9 absents aujourd'hui</div>
      }
    />
  )
}
