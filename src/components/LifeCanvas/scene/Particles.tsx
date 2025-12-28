import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, PointsMaterial } from 'three'

import { useLifeCanvasStore } from '../../../store/lifeCanvasStore'

export function Particles() {
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)
  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const worldPreset = useLifeCanvasStore((s) => s.ui.worldPreset)

  const pointsRef = useRef<Points>(null)

  const { geometry, material } = useMemo(() => {
    const count = quality === 'high' ? 900 : 520
    const positions = new Float32Array(count * 3)

    for (let i = 0; i < count; i += 1) {
      const ix = i * 3
      const r = 16 + Math.random() * 18
      const a = Math.random() * Math.PI * 2
      const h = (Math.random() - 0.5) * 12

      positions[ix + 0] = Math.cos(a) * r
      positions[ix + 1] = Math.sin(a) * r * 0.7
      positions[ix + 2] = -10 + h
    }

    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(positions, 3))

    const m = new PointsMaterial({
      color: 0xffffff,
      size: quality === 'high' ? 0.05 : 0.04,
      transparent: true,
      opacity: 0.28,
      blending: AdditiveBlending,
      depthWrite: false
    })

    return { geometry: g, material: m }
  }, [quality])

  useFrame((state) => {
    const pts = pointsRef.current
    if (!pts || reducedMotion) return
    pts.rotation.z = state.clock.getElapsedTime() * 0.01
    pts.rotation.x = Math.sin(state.clock.getElapsedTime() * 0.05) * 0.02
  })

  if (quality === 'low') return null
  if (worldPreset === 'sunny' || worldPreset === 'rain') return null

  return <points ref={pointsRef} geometry={geometry} material={material} />
}
