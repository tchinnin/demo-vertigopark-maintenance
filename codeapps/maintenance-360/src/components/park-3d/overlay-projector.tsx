import { useMemo, type RefObject } from "react"
import * as THREE from "three"
import { useFrame, useThree } from "@react-three/fiber"

export type Anchor = { el: HTMLElement; pos: THREE.Vector3 }
export type AnchorMap = Map<string, Anchor>

/**
 * Positions the HTML overlay anchors (pins, zone labels) on the canvas, once per rendered frame,
 * without React re-renders. Replaces drei <Html>, which costs one React root per element and loses
 * elements under React 19.
 */
export function OverlayProjector({ anchors }: { anchors: RefObject<AnchorMap> }) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    for (const { el, pos } of anchors.current.values()) {
      v.copy(pos).project(camera)
      const visible = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2
      el.style.display = visible ? "" : "none"
      if (visible) el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`
    }
  })
  return null
}
