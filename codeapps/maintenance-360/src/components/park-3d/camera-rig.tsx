import { useEffect, useRef } from "react"
import * as THREE from "three"
import { useFrame, useThree } from "@react-three/fiber"
import { OrbitControls } from "@react-three/drei"
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib"

export const CAM_DIST = 1420
export const CAM_ELEV = THREE.MathUtils.degToRad(50)
export const CAM_TARGET = new THREE.Vector3(0, 0, 70)

type Props = {
  /** Quarter turns around the park (Pivoter la vue). */
  quarter: number
  /** Distance factor (Zoomer / Dézoomer), 1 = framed. */
  zoom: number
}

/** Animated quarter-turn and zoom around the park; free orbit stays available (limited tilt). */
export function CameraRig({ quarter, zoom }: Props) {
  const controls = useRef<OrbitControlsImpl>(null)
  const goal = useRef({ az: 0, dist: CAM_DIST, active: false })
  const camera = useThree((s) => s.camera)
  const invalidate = useThree((s) => s.invalidate)

  useEffect(() => {
    goal.current = { az: (quarter * Math.PI) / 2, dist: CAM_DIST * zoom, active: true }
    invalidate()
  }, [quarter, zoom, invalidate])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c || !goal.current.active) return
    const sph = new THREE.Spherical().setFromVector3(camera.position.clone().sub(c.target))
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 6)
    const dAz = Math.atan2(Math.sin(goal.current.az - sph.theta), Math.cos(goal.current.az - sph.theta))
    sph.theta += dAz * k
    sph.radius += (goal.current.dist - sph.radius) * k
    if (Math.abs(dAz) < 1e-3 && Math.abs(goal.current.dist - sph.radius) < 0.5) goal.current.active = false
    camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(sph))
    c.update()
    invalidate()
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={CAM_TARGET}
      enableDamping
      minPolarAngle={THREE.MathUtils.degToRad(22)}
      maxPolarAngle={THREE.MathUtils.degToRad(62)}
      minDistance={250}
      maxDistance={2000}
      onStart={() => {
        goal.current.active = false
      }}
    />
  )
}
