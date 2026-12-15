import { Badge, type Tone } from "@tchinnin-demo-vertigo/ui"
import { STATUS } from "@/lib/hierarchy"
import type { AssetStatus } from "@/lib/hierarchy"

const TONE: Record<AssetStatus, Tone> = { ouvert: "success", maint: "info", panne: "danger" }

/** Attraction status as a design system Badge (word + dot, never colour alone). */
export function StatusBadge({ status }: { status: AssetStatus }) {
  return <Badge tone={TONE[status]}>{STATUS[status][0]}</Badge>
}
