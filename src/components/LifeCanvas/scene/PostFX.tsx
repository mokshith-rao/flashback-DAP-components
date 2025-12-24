import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'

import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

export function PostFX() {
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)
  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)

  if (quality === 'low') return null

  const multisampling = quality === 'high' ? 4 : 0
  const bloomIntensity = quality === 'high' ? 0.55 : 0.38

  if (reducedMotion) {
    return (
      <EffectComposer multisampling={multisampling}>
        <Vignette eskil={false} offset={0.12} darkness={0.72} />
      </EffectComposer>
    )
  }

  return (
    <EffectComposer multisampling={multisampling}>
      <Bloom intensity={bloomIntensity} luminanceThreshold={0.12} luminanceSmoothing={0.9} />
      <Vignette eskil={false} offset={0.12} darkness={0.72} />
    </EffectComposer>
  )
}
