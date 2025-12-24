import { useEffect } from 'react'
import { FogExp2 } from 'three'

import { useThree } from '@react-three/fiber'

import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

export function Background() {
  const { gl, scene } = useThree()
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)

  useEffect(() => {
    gl.setClearColor(0x000000, 0)

    if (quality === 'low') {
      scene.fog = null
      return
    }

    const fog = new FogExp2(0x0c1220, 0.05)
    scene.fog = fog

    return () => {
      if (scene.fog === fog) scene.fog = null
    }
  }, [gl, quality, scene])

  return (
    <>
      <ambientLight intensity={0.85} />
      <directionalLight position={[6, 5, 10]} intensity={0.95} />
      <pointLight position={[-8, -4, 12]} intensity={0.65} />
    </>
  )
}
