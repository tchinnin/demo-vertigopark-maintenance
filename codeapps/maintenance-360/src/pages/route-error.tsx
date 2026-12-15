import { useNavigate, useRouteError } from "react-router-dom"
import { Button, ErrorState } from "@tchinnin-demo-vertigo/ui"
import { paths } from "@/lib/routes"

/** Route error boundary (rendered inside the shell, which stays usable). */
export default function RouteErrorPage() {
  const error = useRouteError()
  const navigate = useNavigate()
  if (import.meta.env.DEV) console.error(error)

  return (
    <div className="vm-page-state">
      <ErrorState
        title="L'écran n'a pas pu s'afficher"
        description="Une erreur inattendue est survenue. Les autres écrans restent disponibles."
        code={error instanceof Error ? error.message : undefined}
        onRetry={() => window.location.reload()}
        action={<Button variant="ghost" onClick={() => navigate(paths.group())}>Retour aux parcs</Button>}
      />
    </div>
  )
}
