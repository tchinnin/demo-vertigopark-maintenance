import { useNavigate } from "react-router-dom"
import { Button, EmptyState } from "@tchinnin-demo-vertigo/ui"
import { paths } from "@/lib/routes"

/** Unknown URL (rendered inside the shell) and route error fallback. */
export default function NotFoundPage() {
  const navigate = useNavigate()
  return (
    <div className="vm-page-state">
      <EmptyState
        icon="map"
        title="Page introuvable"
        description="Cette adresse ne correspond à aucun écran."
        action={<Button onClick={() => navigate(paths.group())}>Retour aux parcs</Button>}
      />
    </div>
  )
}
