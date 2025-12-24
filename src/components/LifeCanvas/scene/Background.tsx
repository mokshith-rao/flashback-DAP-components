import { useEffect } from 'react'
import { BackSide, BufferAttribute, Color, FogExp2, SphereGeometry } from 'three'

import { Sky, Stars } from '@react-three/drei'
import { useThree } from '@react-three/fiber'

import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

function buildDomeGeometry(radius: number, segments: number, top: Color, bottom: Color) {
  const g = new SphereGeometry(radius, segments, segments)
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)

  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i) / radius
    const t = Math.min(1, Math.max(0, (y + 0.25) / 1.25))
    const c = bottom.clone().lerp(top, t)
    const j = i * 3
    colors[j + 0] = c.r
    colors[j + 1] = c.g
    colors[j + 2] = c.b
  }

  g.setAttribute('color', new BufferAttribute(colors, 3))
  return g
}

export function Background() {
  const { gl, scene } = useThree()
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)
  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const worldPreset = useLifeCanvasStore((s) => s.ui.worldPreset)

  const clearColor =
    worldPreset === 'galaxy'
      ? 0x020012
      : worldPreset === 'sunny'
        ? 0x070b18
        : worldPreset === 'rain'
          ? 0x02040c
          : worldPreset === 'snow'
            ? 0x04060f
            : 0x0a1022

  const fogColor =
    worldPreset === 'galaxy'
      ? 0x020012
      : worldPreset === 'sunny'
        ? 0x0b1230
        : worldPreset === 'rain'
          ? 0x060b18
          : worldPreset === 'snow'
            ? 0x070b16
            : worldPreset === 'wind'
              ? 0x070b16
              : 0x0b1430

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

  const domeTop =
    worldPreset === 'sunny'
      ? new Color(0x3656a8)
      : worldPreset === 'rain'
        ? new Color(0x0b2248)
        : worldPreset === 'snow'
          ? new Color(0x1b2e52)
          : worldPreset === 'galaxy'
            ? new Color(0x180a46)
            : new Color(0x2a4aa1)

  const domeBottom =
    worldPreset === 'sunny'
      ? new Color(0x070814)
      : worldPreset === 'rain'
        ? new Color(0x02030a)
        : worldPreset === 'snow'
          ? new Color(0x02030a)
          : worldPreset === 'galaxy'
            ? new Color(0x030012)
            : new Color(0x02030a)

  const domeSegments = quality === 'high' ? 56 : 40
  const domeGeo = buildDomeGeometry(190, domeSegments, domeTop, domeBottom)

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
        <mesh position={[0, 0, 0]} geometry={domeGeo}>
          <meshBasicMaterial vertexColors side={BackSide} toneMapped={false} fog={false} depthWrite={false} />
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
