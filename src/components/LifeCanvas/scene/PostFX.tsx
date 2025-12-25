import { ChromaticAberration, Bloom, EffectComposer, Noise, TiltShift2, Vignette } from '@react-three/postprocessing'
import { Vector2 } from 'three'

import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

const chromaOffset = new Vector2(0.00055, 0.00045)

const tiltStartVertical = [0.5, 0]
const tiltEndVertical = [0.5, 1]
const tiltStartHorizontal = [0, 0.5]
const tiltEndHorizontal = [1, 0.5]
const tiltDirX = [1, 0]
const tiltDirY = [0, 1]

export function PostFX() {
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)
  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const peripheralVision = useLifeCanvasStore((s) => s.ui.peripheralVision)
  const worldPreset = useLifeCanvasStore((s) => s.ui.worldPreset)

  if (quality === 'low') return null

  const multisampling = quality === 'high' ? 4 : 0
  const bloomBase = quality === 'high' ? 0.34 : 0.22
  const bloomIntensity =
    bloomBase * (worldPreset === 'galaxy' ? 1.25 : worldPreset === 'sunny' ? 1.15 : worldPreset === 'rain' ? 0.95 : 1.05)

  const bloomThresholdBase = quality === 'high' ? 0.52 : 0.46
  const bloomThreshold =
    bloomThresholdBase + (worldPreset === 'galaxy' ? -0.07 : worldPreset === 'sunny' ? -0.03 : worldPreset === 'rain' ? 0.02 : 0)
  const noiseOpacity = quality === 'high' ? 0.05 : 0.035
  const vignetteBase = quality === 'high' ? 0.74 : 0.7
  const vignetteDarkness = vignetteBase + (worldPreset === 'galaxy' ? 0.05 : worldPreset === 'sunny' ? -0.02 : 0)

  const pvSamples = quality === 'high' ? 14 : 10
  const pvEnabled = !reducedMotion && peripheralVision.enabled

  if (reducedMotion) {
    return (
      <EffectComposer multisampling={multisampling}>
        <Vignette eskil={false} offset={0.12} darkness={vignetteDarkness} />
      </EffectComposer>
    )
  }

  return (
    <EffectComposer multisampling={multisampling}>
      {(
        [
          <Bloom
            key="bloom"
            intensity={bloomIntensity}
            luminanceThreshold={bloomThreshold}
            luminanceSmoothing={0.85}
          />,
          ...(quality === 'high'
            ? [
                <ChromaticAberration
                  key="chroma"
                  offset={chromaOffset}
                  radialModulation={false}
                  modulationOffset={0}
                />
              ]
            : []),
          ...(pvEnabled
            ? [
                <TiltShift2
                  key="pv-x"
                  blur={peripheralVision.blur}
                  taper={peripheralVision.taper}
                  start={tiltStartVertical}
                  end={tiltEndVertical}
                  samples={pvSamples}
                  direction={tiltDirX}
                />,
                <TiltShift2
                  key="pv-y"
                  blur={peripheralVision.blur}
                  taper={peripheralVision.taper}
                  start={tiltStartHorizontal}
                  end={tiltEndHorizontal}
                  samples={pvSamples}
                  direction={tiltDirY}
                />
              ]
            : []),
          <Noise key="noise" opacity={noiseOpacity} />,
          <Vignette key="vignette" eskil={false} offset={0.12} darkness={vignetteDarkness} />
        ]
      )}
    </EffectComposer>
  )
}
