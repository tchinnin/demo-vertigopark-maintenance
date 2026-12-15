import type { NavSection } from "@tchinnin-demo-vertigo/ui"
import { paths, type Screen } from "@/lib/routes"

/** Static until work orders are wired to Dataverse (mockup value). */
export const LATE_WORK_ORDERS = 148

/** Navigation item id → screen and route (the park context `?parc=` follows the user). */
const ITEMS = {
  groupe: { to: () => paths.group() },
  planning: { to: paths.planning },
  ot: { to: paths.workOrders },
  pieces: { to: paths.parts },
  techniciens: { to: paths.technicians },
} as const satisfies Partial<Record<Screen, { to: (parkCode: string) => string }>>

export type NavId = keyof typeof ITEMS

/** Sections of the design system SideNav / BottomNav (mockup: Pilotage, Opérations, Ressources). */
export const NAV_SECTIONS: NavSection[] = [
  { title: "Pilotage", items: [{ id: "groupe", label: "Parcs", icon: "map", primary: true }] },
  {
    title: "Opérations",
    items: [
      { id: "planning", label: "Planning", icon: "calendar", primary: true },
      { id: "ot", label: "Ordres de travail", icon: "wrench", count: LATE_WORK_ORDERS, primary: true },
    ],
  },
  {
    title: "Ressources",
    items: [
      { id: "pieces", label: "Pièces & stock", icon: "inbox", primary: true },
      { id: "techniciens", label: "Techniciens", icon: "users" },
    ],
  },
]

/** The single "Parcs" entry covers the Parcs › Parc › Attraction path. */
export function navIdOf(screen: Screen): NavId {
  return screen === "parcs" || screen === "equipement" ? "groupe" : screen
}

export function navTarget(id: string, parkCode: string): string | undefined {
  return id in ITEMS ? ITEMS[id as NavId].to(parkCode) : undefined
}
