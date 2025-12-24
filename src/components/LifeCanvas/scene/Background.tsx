import { useEffect } from 'react'
import { FogExp2 } from 'three'

import { Sky, Stars } from '@react-three/drei'
import { useThree } from '@react-three/fiber'

import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

export function Background() {
  const { gl, scene } = useThree()
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)
  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const worldPreset = useLifeCanvasStore((s) => s.ui.worldPreset)

  const clearColor =
    worldPreset === 'galaxy'
      ? 0x020012
      : worldPreset === 'sunny'
        ? 0x05070f
        : worldPreset === 'rain'
          ? 0x02040c
          : worldPreset === 'snow'
            ? 0x04060f
            : 0x03040a

  const fogColor =
    worldPreset === 'galaxy'
      ? 0x020012
      : worldPreset === 'sunny'
        ? 0x070913
        : worldPreset === 'rain'
          ? 0x060b18
          : worldPreset === 'snow'
            ? 0x070b16
            : worldPreset === 'wind'
              ? 0x070b16
              : 0x070b16

  const fogDensity =
    worldPreset === 'galaxy'
      ? quality === 'high'
        ? 0.024
        : 0.028
      : worldPreset === 'sunny'
        ? quality === 'high'
          ? 0.028
          : 0.033
        : worldPreset === 'rain'
          ? quality === 'high'
            ? 0.055
            : 0.061
          : worldPreset === 'snow'
            ? quality === 'high'
              ? 0.044
              : 0.05
            : worldPreset === 'wind'
              ? quality === 'high'
                ? 0.042
                : 0.047
              : quality === 'high'
                ? 0.036
                : 0.041

  const showSky = worldPreset !== 'galaxy'
  const showStars = worldPreset === 'default' || worldPreset === 'galaxy'

  useEffect(() => {
    gl.setClearColor(clearColor, 1)

    if (quality === 'low') {
      scene.fog = null
      return
    }

    const fog = new FogExp2(fogColor, fogDensity)
    scene.fog = fog

    return () => {
      if (scene.fog === fog) scene.fog = null
    }
  }, [clearColor, fogColor, fogDensity, gl, quality, scene])

  return (
    <>
      {quality !== 'low' && showSky ? (
        <Sky
          distance={520}
          sunPosition={worldPreset === 'sunny' ? [8, 7.2, 10] : worldPreset === 'rain' ? [2, 2.8, 9] : [6, 3.5, 10]}
          turbidity={worldPreset === 'rain' ? 15 : worldPreset === 'sunny' ? 8 : 10}
          rayleigh={worldPreset === 'sunny' ? 1.25 : worldPreset === 'rain' ? 0.85 : 1.4}
          mieCoefficient={worldPreset === 'rain' ? 0.014 : 0.008}
          mieDirectionalG={worldPreset === 'rain' ? 0.86 : 0.9}
        />
      ) : null}

      {quality !== 'low' && showStars ? (
        <Stars
          radius={260}
          depth={120}
          count={
            worldPreset === 'galaxy'
              ? quality === 'high'
                ? 5200
                : 3200
              : quality === 'high'
                ? 3200
                : 1700
          }
          factor={
            worldPreset === 'galaxy'
              ? quality === 'high'
                ? 4
                : 3.2
              : quality === 'high'
                ? 3.2
                : 2.6
          }
          saturation={0}
          fade
          speed={
            reducedMotion
              ? 0
              : worldPreset === 'galaxy'
                ? quality === 'high'
                  ? 0.42
                  : 0.3
                : quality === 'high'
                  ? 0.25
                  : 0.18
          }
        />
      ) : null}

      {quality !== 'low' ? (
        <mesh position={[0, -95, -145]}>
          <sphereGeometry args={[140, quality === 'high' ? 64 : 40, quality === 'high' ? 64 : 40]} />
          <meshStandardMaterial
            color={
              worldPreset === 'sunny'
                ? 0x0a0d1a
                : worldPreset === 'snow'
                  ? 0x080c18
                  : worldPreset === 'galaxy'
                    ? 0x050210
                    : 0x060816
            }
            roughness={1}
            metalness={0}
            emissive={
              worldPreset === 'galaxy'
                ? 0x1a0a66
                : worldPreset === 'sunny'
                  ? 0x0c1a34
                  : worldPreset === 'rain'
                    ? 0x030716
                    : 0x02030a
            }
            emissiveIntensity={worldPreset === 'galaxy' ? 0.85 : 0.65}
          />
        </mesh>
      ) : null}

      <ambientLight intensity={worldPreset === 'sunny' ? 0.62 : worldPreset === 'rain' ? 0.46 : 0.52} />
      <hemisphereLight
        intensity={worldPreset === 'rain' ? 0.7 : worldPreset === 'sunny' ? 0.58 : 0.62}
        color={worldPreset === 'sunny' ? 0xfff1db : 0xa9c4ff}
        groundColor={worldPreset === 'sunny' ? 0x05060c : 0x04050a}
      />
      <directionalLight
        position={worldPreset === 'sunny' ? [9, 8, 11] : [7, 6, 12]}
        intensity={worldPreset === 'sunny' ? 1.25 : worldPreset === 'rain' ? 0.85 : 1.05}
        color={worldPreset === 'sunny' ? 0xfff0d9 : 0xd4e0ff}
      />
      <pointLight
        position={[-10, -4, 11]}
        intensity={worldPreset === 'galaxy' ? 0.7 : 0.55}
        color={worldPreset === 'galaxy' ? 0x8f64ff : 0x7d5cff}
      />
      <pointLight
        position={[9, -6, 9]}
        intensity={worldPreset === 'rain' ? 0.44 : worldPreset === 'galaxy' ? 0.55 : 0.35}
        color={worldPreset === 'galaxy' ? 0x36b7ff : 0x36b7ff}
      />
    </>
  )
}
