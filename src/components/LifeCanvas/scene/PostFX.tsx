import { ChromaticAberration, Bloom, EffectComposer, Noise, TiltShift2, Vignette } from '@react-three/postprocessing'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Quaternion, Vector2, Vector3 } from 'three'

import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

const chromaOffset = new Vector2(0.00055, 0.00045)

const tiltStartVertical = [0.5, 0]
const tiltEndVertical = [0.5, 1]
const tiltStartHorizontal = [0, 0.5]
const tiltEndHorizontal = [1, 0.5]
const tiltDirX = [1, 0]
const tiltDirY = [0, 1]

export function PostFX() {
  const camera = useThree((s) => s.camera)
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)
  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const peripheralVision = useLifeCanvasStore((s) => s.ui.peripheralVision)
  const worldPreset = useLifeCanvasStore((s) => s.ui.worldPreset)

  if (quality === 'low') return null

  const pvRequested = !reducedMotion && peripheralVision.enabled

  const [pvCameraStable, setPvCameraStable] = useState(true)
  const [pvAdaptiveEnabled, setPvAdaptiveEnabled] = useState(true)

  const lastPos = useRef(new Vector3())
  const lastQuat = useRef(new Quaternion())
  const disablePvUntil = useRef(0)
  const emaDelta = useRef(1 / 60)
  const lowFpsScore = useRef(0)
  const tmpPos = useMemo(() => new Vector3(), [])

  useEffect(() => {
    lastPos.current.copy(camera.position)
    lastQuat.current.copy(camera.quaternion)
  }, [camera])

  useFrame((state, delta) => {
    if (!pvRequested) {
      if (!pvCameraStable) setPvCameraStable(true)
      if (!pvAdaptiveEnabled) setPvAdaptiveEnabled(true)
      lowFpsScore.current = 0
      emaDelta.current = 1 / 60
      return
    }

    const dt = Math.min(0.08, Math.max(0, delta))
    emaDelta.current = emaDelta.current * 0.92 + dt * 0.08

    const now = state.clock.getElapsedTime()
    tmpPos.copy(camera.position)
    const moved = tmpPos.distanceToSquared(lastPos.current) > 1e-4
    const q = camera.quaternion
    const qDot = Math.abs(q.dot(lastQuat.current))
    const rotated = 1 - qDot > 2e-4

    if (moved || rotated) {
      disablePvUntil.current = now + 0.22
      if (pvCameraStable) setPvCameraStable(false)
    } else if (!pvCameraStable && now >= disablePvUntil.current) {
      setPvCameraStable(true)
    }

    lastPos.current.copy(tmpPos)
    lastQuat.current.copy(q)

    const avgDt = emaDelta.current
    if (avgDt > 1 / 35) {
      lowFpsScore.current = Math.min(60, lowFpsScore.current + 1)
    } else {
      lowFpsScore.current = Math.max(0, lowFpsScore.current - 2)
    }

    if (pvAdaptiveEnabled && lowFpsScore.current >= 18) {
      setPvAdaptiveEnabled(false)
      return
    }

    if (!pvAdaptiveEnabled && lowFpsScore.current === 0) {
      setPvAdaptiveEnabled(true)
    }
  })

  const pvEnabled = pvRequested && pvCameraStable && pvAdaptiveEnabled

  const multisampling = pvEnabled ? 0 : quality === 'high' ? 4 : 0
  const bloomBase = quality === 'high' ? 0.34 : 0.22
  const bloomIntensity =
    bloomBase * (worldPreset === 'galaxy' ? 1.25 : worldPreset === 'sunny' ? 1.15 : worldPreset === 'rain' ? 0.95 : 1.05)

  const bloomThresholdBase = quality === 'high' ? 0.52 : 0.46
  const bloomThreshold =
    bloomThresholdBase + (worldPreset === 'galaxy' ? -0.07 : worldPreset === 'sunny' ? -0.03 : worldPreset === 'rain' ? 0.02 : 0)
  const noiseOpacity = quality === 'high' ? 0.05 : 0.035
  const vignetteBase = quality === 'high' ? 0.74 : 0.7
  const vignetteDarkness = vignetteBase + (worldPreset === 'galaxy' ? 0.05 : worldPreset === 'sunny' ? -0.02 : 0)

  const pvSamples = pvEnabled ? (quality === 'high' ? 10 : 6) : 0
  const pvTwoPass = pvEnabled && quality === 'high'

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
            mipmapBlur
            radius={0.9}
          />,
          ...(quality === 'high' && !pvEnabled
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
                ...(pvTwoPass
                  ? [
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
                  : [])
              ]
            : []),
          ...(pvEnabled ? [] : [<Noise key="noise" opacity={noiseOpacity} />]),
          <Vignette key="vignette" eskil={false} offset={0.12} darkness={vignetteDarkness} />
        ]
      )}
    </EffectComposer>
  )
}
