import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'

import { Background } from '@/components/LifeCanvas/scene/Background'
import { CameraController } from '@/components/LifeCanvas/scene/CameraController'
import { Particles } from '@/components/LifeCanvas/scene/Particles'
import { PostFX } from '@/components/LifeCanvas/scene/PostFX'
import { SceneManager } from '@/components/LifeCanvas/scene/SceneManager'
import { WorldFX } from '@/components/LifeCanvas/scene/WorldFX'
import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

export function LifeCanvas() {
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)

  return (
    <div className="absolute inset-0" role="application" aria-label="LifeCanvas">
      <Canvas
        dpr={quality === 'low' ? 1 : [1, 2]}
        gl={{ antialias: quality !== 'low', powerPreference: 'high-performance', alpha: true }}
        camera={{ position: [0, 0, 12], fov: 45, near: 0.1, far: 200 }}
      >
        <Suspense fallback={null}>
          <Background />
          <WorldFX />
          <Particles />
          <SceneManager />
          <CameraController />
          <PostFX />
        </Suspense>
      </Canvas>
    </div>
  )
}
