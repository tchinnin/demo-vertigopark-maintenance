import { useEffect, useState } from "react"
import { paths, type Screen } from "@/lib/routes"
import { cn } from "@/lib/utils"
import {
  CollapseRailIcon,
  ExpandRailIcon,
  PartsIcon,
  ParksIcon,
  PlanningIcon,
  SettingsIcon,
  TechniciansIcon,
  WorkOrdersIcon,
} from "./icons"
import { RailItem } from "./rail-item"
import { useShellContext } from "./use-shell-context"

/** Mockup: `railW: S.railCol ? 64 : 220`. */
const RAIL_WIDTH = { expanded: 220, collapsed: 64 } as const

/** Static until work orders are wired to Dataverse (mockup value). */
const LATE_WORK_ORDERS = 148

function isEditableTarget(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
}

/**
 * Navigation rail — mockup `<nav class="rail">`: sections Pilotage / Opérations / Ressources,
 * Paramètres and Réduire at the bottom, collapsible (button or `[` key).
 */
export function AppRail() {
  const { screen, parkCode } = useShellContext()
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "[" && !isEditableTarget(event.target)) setCollapsed((c) => !c)
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  /** Mockup `nav`: the single "Parcs" entry covers the Parcs › Parc › Attraction path. */
  const isOn = (key: Screen) => screen === key || (key === "groupe" && (screen === "parcs" || screen === "equipement"))
  const toggleLabel = collapsed ? "Déplier" : "Replier"

  return (
    <nav
      className={cn("vm-rail", collapsed && "col")}
      style={{ width: collapsed ? RAIL_WIDTH.collapsed : RAIL_WIDTH.expanded }}
      aria-label="Navigation principale"
    >
      <div className="vm-sl vm-ovl vm-sl-first">Pilotage</div>
      <RailItem to={paths.group()} on={isOn("groupe")} label="Parcs" icon={<ParksIcon className="vm-ic18" />} />

      <div className="vm-sl vm-ovl">Opérations</div>
      <RailItem to={paths.planning(parkCode)} on={isOn("planning")} label="Planning" icon={<PlanningIcon className="vm-ic18" />} />
      <RailItem
        to={paths.workOrders(parkCode)}
        on={isOn("ot")}
        label="Ordres de travail"
        ariaLabel={`Ordres de travail, ${LATE_WORK_ORDERS} en retard`}
        tip={`Ordres de travail · ${LATE_WORK_ORDERS} en retard`}
        count={LATE_WORK_ORDERS}
        icon={<WorkOrdersIcon className="vm-ic18" />}
      />

      <div className="vm-sl vm-ovl">Ressources</div>
      <RailItem
        to={paths.parts(parkCode)}
        on={isOn("pieces")}
        label="Pièces & stock"
        ariaLabel="Pièces et stock"
        icon={<PartsIcon className="vm-ic18" />}
      />
      <RailItem to={paths.technicians(parkCode)} on={isOn("techniciens")} label="Techniciens" icon={<TechniciansIcon className="vm-ic18" />} />

      <div className="vm-spacer" />
      <RailItem label="Paramètres" icon={<SettingsIcon className="vm-ic18" />} />
      <button
        type="button"
        className="vm-ri"
        onClick={() => setCollapsed((c) => !c)}
        aria-label={`${toggleLabel} la navigation`}
        aria-expanded={!collapsed}
      >
        {collapsed ? <ExpandRailIcon className="vm-ic18" /> : <CollapseRailIcon className="vm-ic18" />}
        <span className="lbl">Réduire</span>
        <span className="vm-kbd lbl vm-ri-kbd">[</span>
        <span className="tip">Déplier la navigation</span>
      </button>
    </nav>
  )
}
