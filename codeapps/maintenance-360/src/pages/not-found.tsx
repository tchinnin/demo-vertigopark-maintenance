import { Link } from "react-router-dom"
import { PageHeader } from "@/components/shell/page-header"
import { paths } from "@/lib/routes"

/** Unknown URL (rendered inside the shell) and route error fallback. */
export default function NotFoundPage() {
  return (
    <PageHeader
      title="Page introuvable"
      subtitle={
        <div className="vm-muted vm-sub">
          Cette adresse ne correspond à aucun écran. <Link to={paths.group()}>Retour aux parcs</Link>
        </div>
      }
    />
  )
}
