import { Canvas } from '@react-three/fiber'
import { Suspense, useEffect, useMemo } from 'react'

import { LightRays } from '@/components/LightRays/LightRays'
import { Background } from '@/components/LifeCanvas/scene/Background'
import { CameraController } from '@/components/LifeCanvas/scene/CameraController'
import Galaxy from '@/components/LifeCanvas/scene/Galaxy'
import { Particles } from '@/components/LifeCanvas/scene/Particles'
import { PostFX } from '@/components/LifeCanvas/scene/PostFX'
import { SceneManager } from '@/components/LifeCanvas/scene/SceneManager'
import { WorldFX } from '@/components/LifeCanvas/scene/WorldFX'
import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

export function LifeCanvas() {
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)
  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const worldPreset = useLifeCanvasStore((s) => s.ui.worldPreset)
  const peripheralVisionEnabled = useLifeCanvasStore((s) => s.ui.peripheralVision.enabled)

  const flashbacksById = useLifeCanvasStore((s) => s.flashbacksById)
  const flashbackIds = useMemo(() => Object.keys(flashbacksById), [flashbacksById])
  const requestSoftReframe = useLifeCanvasStore((s) => s.requestSoftReframe)

  const hasFlashbacks = flashbackIds.length > 0
  const canShowAll = useMemo(() => hasFlashbacks && quality !== 'low', [hasFlashbacks, quality])

  useEffect(() => {
    if (!canShowAll) return

    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      const key = e.key.toLowerCase()
      if (key !== 'a') return

      e.preventDefault()
      requestSoftReframe(flashbackIds, 'all')
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [canShowAll, flashbackIds, requestSoftReframe])

  const pvRequested = !reducedMotion && peripheralVisionEnabled

  return (
    <div className="absolute inset-0" role="application" aria-label="LifeCanvas">
      {quality !== 'low' && worldPreset === 'galaxy' ? (
        <div className="absolute inset-0 pointer-events-none">
          <Galaxy
            className="absolute inset-0"
            transparent={false}
            disableAnimation={reducedMotion}
            mouseInteraction={false}
            mouseRepulsion={false}
            density={quality === 'high' ? 1.1 : 0.95}
            glowIntensity={quality === 'high' ? 0.78 : 0.64}
            saturation={0.15}
            hueShift={240}
            twinkleIntensity={quality === 'high' ? 0.62 : 0.5}
            rotationSpeed={0.08}
            speed={0.9}
            resolutionScale={quality === 'high' ? 0.8 : 0.65}
            maxFps={quality === 'high' ? 45 : 30}
          />
        </div>
      ) : null}

      <Canvas
        dpr={quality === 'low' ? 1 : pvRequested ? [1, 1.2] : quality === 'high' ? [1, 1.5] : [1, 1.35]}
        gl={{ antialias: false, powerPreference: 'high-performance', alpha: true, stencil: false }}
        camera={{ position: [0, 0, 12], fov: 45, near: 0.25, far: 400 }}
      >
        {quality === 'low' ? (
          <>
            <Background />
            <SceneManager />
            <CameraController />
            <PostFX />
          </>
        ) : (
          <Suspense fallback={null}>
            <Background />
            <WorldFX />
            <Particles />
            <SceneManager />
            <CameraController />
            <PostFX />
          </Suspense>
        )}
      </Canvas>

      {canShowAll ? (
        <div className="absolute bottom-3 right-3 z-20">
          <button
            className="rounded-full border border-white/15 bg-[rgba(12,18,32,0.65)] px-3 py-2 text-xs text-white/90 backdrop-blur-md transition-colors hover:bg-[rgba(12,18,32,0.78)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25"
            type="button"
            onClick={() => requestSoftReframe(flashbackIds, 'all')}
            aria-label="Show all flashbacks"
            title="Show all flashbacks (Ctrl/Cmd + A)"
          >
            Show all
          </button>
        </div>
      ) : null}

      {quality !== 'low' && !reducedMotion && worldPreset !== 'galaxy' ? (
        <div className="absolute inset-0 pointer-events-none z-[1] mix-blend-screen opacity-35">
          <LightRays
            raysOrigin={worldPreset === 'sunny' ? 'top-right' : 'top-center'}
            raysColor={worldPreset === 'sunny' ? '#ffd7b0' : '#ffffff'}
            raysSpeed={worldPreset === 'rain' ? 0.55 : 0.8}
            lightSpread={worldPreset === 'rain' ? 1.8 : 1.2}
            rayLength={2.1}
            pulsating={false}
            fadeDistance={0.95}
            saturation={1.0}
            followMouse
            mouseInfluence={0.12}
            noiseAmount={worldPreset === 'rain' ? 0.14 : 0.06}
            distortion={worldPreset === 'rain' ? 0.35 : 0.18}
          />
        </div>
      ) : null}
    </div>
  )
}
