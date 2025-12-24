import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'

import { LightRays } from '@/components/LightRays/LightRays'
import { Background } from '@/components/LifeCanvas/scene/Background'
import { CameraController } from '@/components/LifeCanvas/scene/CameraController'
import { Particles } from '@/components/LifeCanvas/scene/Particles'
import { PostFX } from '@/components/LifeCanvas/scene/PostFX'
import { SceneManager } from '@/components/LifeCanvas/scene/SceneManager'
import { WorldFX } from '@/components/LifeCanvas/scene/WorldFX'
import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

export function LifeCanvas() {
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)
  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const worldPreset = useLifeCanvasStore((s) => s.ui.worldPreset)

  return (
    <div className="absolute inset-0" role="application" aria-label="LifeCanvas">
      <Canvas
        dpr={quality === 'low' ? 1 : [1, 2]}
        gl={{ antialias: quality !== 'low', powerPreference: 'high-performance', alpha: true }}
        camera={{ position: [0, 0, 12], fov: 45, near: 0.1, far: 1200 }}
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

      {quality !== 'low' && !reducedMotion ? (
        <div className="absolute inset-0 pointer-events-none z-[1] mix-blend-screen opacity-35">
          <LightRays
            raysOrigin={worldPreset === 'sunny' ? 'top-right' : 'top-center'}
            raysColor={worldPreset === 'sunny' ? '#ffd7b0' : worldPreset === 'galaxy' ? '#b8a3ff' : '#ffffff'}
            raysSpeed={worldPreset === 'rain' ? 0.55 : worldPreset === 'galaxy' ? 0.35 : 0.8}
            lightSpread={worldPreset === 'rain' ? 1.8 : 1.2}
            rayLength={worldPreset === 'galaxy' ? 1.6 : 2.1}
            pulsating={worldPreset === 'galaxy'}
            fadeDistance={0.95}
            saturation={worldPreset === 'galaxy' ? 1.15 : 1.0}
            followMouse
            mouseInfluence={0.12}
            noiseAmount={worldPreset === 'rain' ? 0.14 : 0.06}
            distortion={worldPreset === 'rain' ? 0.35 : worldPreset === 'galaxy' ? 0.22 : 0.18}
          />
        </div>
      ) : null}
    </div>
  )
}
