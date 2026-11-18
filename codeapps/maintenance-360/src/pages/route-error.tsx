import { Link, useRouteError } from "react-router-dom"
import { PageHeader } from "@/components/shell/page-header"
import { paths } from "@/lib/routes"

/** Route error boundary (rendered inside the shell, which stays usable). */
export default function RouteErrorPage() {
  const error = useRouteError()
  if (import.meta.env.DEV) console.error(error)

  return (
    <PageHeader
      title="Une erreur est survenue"
      subtitle={
        <div className="vm-muted vm-sub">
          L'écran n'a pas pu s'afficher. <Link to={paths.group()}>Retour aux parcs</Link>
        </div>
      }
    />
  )
}
