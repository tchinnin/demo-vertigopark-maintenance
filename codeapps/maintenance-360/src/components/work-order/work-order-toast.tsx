import { toast } from "@tchinnin-demo-vertigo/ui"

/**
 * "Ordre de travail créé" — design system toast (Toaster mounted by the layout).
 * DEMO ONLY: no work order is written to Dataverse yet.
 */
export function showWorkOrderCreated(label: string) {
  const id = `OT-${48200 + Math.floor(Math.random() * 99)}`
  toast({
    tone: "success",
    title: `Ordre de travail ${id} créé`,
    message: label,
    action: { label: "Annuler" },
    duration: 6000,
  })
}
