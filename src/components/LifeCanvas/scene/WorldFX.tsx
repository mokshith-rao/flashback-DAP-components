import { Sparkles } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  LineBasicMaterial,
  PointsMaterial,
  ShaderMaterial
} from 'three'

import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

const worldGlowVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const worldGlowFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec3 uA;
uniform vec3 uB;
uniform float uIntensity;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  mat2 m = mat2(1.6, -1.2, 1.2, 1.6);
  for (int i = 0; i < 5; i += 1) {
    v += a * noise2(p);
    p = m * p;
    a *= 0.52;
  }
  return v;
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float edgeN = noise2(p * 3.6 + vec2(uTime * 0.06, -uTime * 0.045));
  float edgeWarp = (edgeN - 0.5) * 0.14;

  float disc = smoothstep(1.05, 0.18, r + edgeWarp);
  float soft = smoothstep(1.0, 0.28, r);

  float t = uTime;
  float n1 = fbm(p * 1.35 + vec2(t * 0.03, -t * 0.022));
  float n2 = fbm(p * 2.6 + vec2(-t * 0.02, t * 0.028));
  float swirl = smoothstep(0.25, 0.95, 0.6 * n1 + 0.55 * n2);

  float blobs = 0.0;
  blobs += smoothstep(0.92, 1.0, noise2(p * 3.5 + vec2(t * 0.06, t * 0.04)));
  blobs += smoothstep(0.93, 1.0, noise2(p * 4.8 + vec2(-t * 0.05, t * 0.03)));
  blobs *= 0.55;

  vec3 col = mix(uA, uB, smoothstep(-0.55, 0.65, p.x));
  float a = disc * (0.12 * soft + 0.22 * swirl + 0.18 * blobs) * uIntensity;
  a *= smoothstep(0.0, 0.22, 1.0 - abs(p.y));
  gl_FragColor = vec4(col, a);
}
`

const mistVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const mistFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec3 uColor;
uniform float uDensity;
uniform float uDepth;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  mat2 m = mat2(1.6, -1.2, 1.2, 1.6);
  for (int i = 0; i < 5; i += 1) {
    v += a * noise2(p);
    p = m * p;
    a *= 0.52;
  }
  return v;
}

void main() {
  vec2 p = vUv * 2.2 - 1.1;
  float r = length(p);
  float fade = smoothstep(1.05, 0.35, r);

  float t = uTime;
  float n = fbm(p * 2.0 + vec2(t * 0.03, -t * 0.02));
  float n2 = fbm(p * 3.6 + vec2(-t * 0.025, t * 0.03));
  float m = smoothstep(0.28, 0.9, 0.55 * n + 0.55 * n2);

  float depthFade = smoothstep(0.0, 1.0, uDepth);
  float a = fade * m * uDensity * (0.6 + 0.4 * depthFade);
  gl_FragColor = vec4(uColor, a);
}
`

const horizonVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const horizonFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec3 uDark;
uniform vec3 uRim;
uniform float uOpacity;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  mat2 m = mat2(1.6, -1.2, 1.2, 1.6);
  for (int i = 0; i < 5; i += 1) {
    v += a * noise2(p);
    p = m * p;
    a *= 0.52;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  float t = uTime;

  float x = uv.x;
  float base = 0.38;
  float m1 = fbm(vec2(x * 2.2 + 0.13, 0.0) + vec2(t * 0.01, 0.0));
  float m2 = fbm(vec2(x * 6.2 - 0.2, 0.0) + vec2(-t * 0.008, 0.0));
  float peaks = 0.08 * m1 + 0.04 * m2;
  peaks += 0.03 * sin(x * 6.28318530718 * 1.5 + t * 0.06);

  float yLine = base + peaks;
  float y = uv.y;

  float edge = smoothstep(yLine + 0.01, yLine - 0.01, y);
  float alpha = edge * uOpacity;

  float rim = 1.0 - smoothstep(0.0, 0.02, abs(y - yLine));
  rim *= smoothstep(0.06, 0.55, y);

  vec3 col = mix(uDark, uRim, rim * 0.65);
  gl_FragColor = vec4(col, alpha);
}
`

function getWorldPalette(worldPreset: string) {
  if (worldPreset === 'sunny') {
    return {
      a: new Color('#a584ff'),
      b: new Color('#ffb38a'),
      mist: new Color('#bba3ff'),
      dustA: '#ffd3a6',
      dustB: '#ffffff'
    }
  }

  if (worldPreset === 'rain') {
    return {
      a: new Color('#6a7dff'),
      b: new Color('#8ad1ff'),
      mist: new Color('#7c95c8'),
      dustA: '#a9c4ff',
      dustB: '#ffffff'
    }
  }

  if (worldPreset === 'snow') {
    return {
      a: new Color('#7aa0ff'),
      b: new Color('#d6e3ff'),
      mist: new Color('#b7caff'),
      dustA: '#d6e3ff',
      dustB: '#ffffff'
    }
  }

  if (worldPreset === 'wind') {
    return {
      a: new Color('#7d5cff'),
      b: new Color('#36b7ff'),
      mist: new Color('#9fb0ff'),
      dustA: '#cfe0ff',
      dustB: '#ffffff'
    }
  }

  if (worldPreset === 'galaxy') {
    return {
      a: new Color('#8a74ff'),
      b: new Color('#ff6ad5'),
      mist: new Color('#3d1b86'),
      dustA: '#8a74ff',
      dustB: '#4fc2ff'
    }
  }

  return {
    a: new Color('#7d5cff'),
    b: new Color('#ff7ccf'),
    mist: new Color('#6441ff'),
    dustA: '#b8a3ff',
    dustB: '#ffffff'
  }
}

function StoryWorld({ quality, reducedMotion, worldPreset }: { quality: 'medium' | 'high'; reducedMotion: boolean; worldPreset: string }) {
  const palette = useMemo(() => getWorldPalette(worldPreset), [worldPreset])
  const speed = reducedMotion ? 0 : worldPreset === 'galaxy' ? 0.85 : 0.6

  const showBackdrop = worldPreset !== 'sunny' && worldPreset !== 'galaxy'

  const glowMat = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: worldGlowVert,
      fragmentShader: worldGlowFrag,
      uniforms: {
        uTime: { value: 0 },
        uA: { value: palette.a.clone() },
        uB: { value: palette.b.clone() },
        uIntensity: { value: quality === 'high' ? 1.0 : 0.85 }
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      toneMapped: false
    })
  }, [palette, quality])

  const mistMats = useMemo(() => {
    const base = palette.mist.clone()
    const d0 = quality === 'high' ? 0.18 : 0.14
    const d1 = quality === 'high' ? 0.15 : 0.12
    const d2 = quality === 'high' ? 0.12 : 0.1

    return [
      new ShaderMaterial({
        vertexShader: mistVert,
        fragmentShader: mistFrag,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: base.clone() },
          uDensity: { value: d0 },
          uDepth: { value: 0.0 }
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        toneMapped: false
      }),
      new ShaderMaterial({
        vertexShader: mistVert,
        fragmentShader: mistFrag,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: base.clone().multiplyScalar(0.85) },
          uDensity: { value: d1 },
          uDepth: { value: 0.5 }
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        toneMapped: false
      }),
      new ShaderMaterial({
        vertexShader: mistVert,
        fragmentShader: mistFrag,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: base.clone().multiplyScalar(0.7) },
          uDensity: { value: d2 },
          uDepth: { value: 1.0 }
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        toneMapped: false
      })
    ]
  }, [palette, quality])

  const horizonMat = useMemo(() => {
    const dark = palette.mist.clone().multiplyScalar(worldPreset === 'sunny' ? 0.42 : worldPreset === 'galaxy' ? 0.32 : 0.38)
    const rim = palette.a.clone().lerp(palette.b, 0.4)

    return new ShaderMaterial({
      vertexShader: horizonVert,
      fragmentShader: horizonFrag,
      uniforms: {
        uTime: { value: 0 },
        uDark: { value: dark },
        uRim: { value: rim },
        uOpacity: { value: quality === 'high' ? 0.55 : 0.45 }
      },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false
    })
  }, [palette, quality, worldPreset])

  useEffect(() => {
    return () => {
      glowMat.dispose()
      for (const m of mistMats) m.dispose()
      horizonMat.dispose()
    }
  }, [glowMat, horizonMat, mistMats])

  const mistPlanes = useMemo(() => {
    const layers: Array<{ key: string; x: number; y: number; z: number; sx: number; sy: number; rot: number; matIndex: number }> = []
    const counts = quality === 'high' ? [3, 2, 2] : [2, 2, 1]

    for (let layer = 0; layer < 3; layer += 1) {
      const baseZ = -18 - layer * 10
      for (let i = 0; i < counts[layer]; i += 1) {
        const x = (Math.random() - 0.5) * 28
        const y = (Math.random() - 0.5) * 16
        const z = baseZ - Math.random() * 8
        const sx = 14 + Math.random() * 16
        const sy = 8 + Math.random() * 9
        const rot = (Math.random() - 0.5) * 0.5
        layers.push({ key: `m-${layer}-${i}`, x, y, z, sx, sy, rot, matIndex: layer })
      }
    }

    return layers
  }, [quality])

  useEffect(() => {
    glowMat.uniforms.uA.value.copy(palette.a)
    glowMat.uniforms.uB.value.copy(palette.b)
    glowMat.uniforms.uIntensity.value = quality === 'high' ? 1.0 : 0.85

    const base = palette.mist
    const colors = [base.clone(), base.clone().multiplyScalar(0.85), base.clone().multiplyScalar(0.7)]
    const densities = [quality === 'high' ? 0.18 : 0.14, quality === 'high' ? 0.15 : 0.12, quality === 'high' ? 0.12 : 0.1]

    for (let i = 0; i < mistMats.length; i += 1) {
      mistMats[i].uniforms.uColor.value.copy(colors[i])
      mistMats[i].uniforms.uDensity.value = densities[i]
    }

    horizonMat.uniforms.uDark.value.copy(
      palette.mist.clone().multiplyScalar(worldPreset === 'sunny' ? 0.42 : worldPreset === 'galaxy' ? 0.32 : 0.38)
    )
    horizonMat.uniforms.uRim.value.copy(palette.a.clone().lerp(palette.b, 0.4))
    horizonMat.uniforms.uOpacity.value = quality === 'high' ? 0.55 : 0.45
  }, [glowMat, horizonMat, mistMats, palette, quality, worldPreset])

  useFrame((state) => {
    const t = state.clock.getElapsedTime() * speed
    glowMat.uniforms.uTime.value = t
    for (let i = 0; i < mistMats.length; i += 1) {
      mistMats[i].uniforms.uTime.value = t * (1.0 - i * 0.15)
    }

    horizonMat.uniforms.uTime.value = t
  })

  const dustCountA = quality === 'high' ? 220 : 150
  const dustCountB = quality === 'high' ? 190 : 120

  return (
    <group>
      {showBackdrop ? (
        <>
          <mesh position={[0, -2.2, -34]} renderOrder={-22} frustumCulled={false}>
            <planeGeometry args={[120, 52, 1, 1]} />
            <primitive object={horizonMat} attach="material" />
          </mesh>

          <mesh position={[0, -3.1, -1.3]} rotation={[-1.05, 0, 0]} renderOrder={-10} frustumCulled={false}>
            <planeGeometry args={[90, 90, 1, 1]} />
            <primitive object={glowMat} attach="material" />
          </mesh>

          <group position={[0, 0, -30]}>
            {mistPlanes.map((p) => (
              <mesh
                key={p.key}
                position={[p.x, p.y, p.z]}
                rotation={[0, 0, p.rot]}
                renderOrder={-20 - p.matIndex}
                frustumCulled={false}
              >
                <planeGeometry args={[p.sx, p.sy, 1, 1]} />
                <primitive object={mistMats[p.matIndex]} attach="material" />
              </mesh>
            ))}
          </group>
        </>
      ) : null}

      <group position={[0, 0, -6]}>
        <Sparkles
          count={dustCountA}
          speed={reducedMotion ? 0 : 0.35}
          opacity={0.55}
          color={palette.dustA}
          size={quality === 'high' ? 1.7 : 1.35}
          scale={[36, 20, 26]}
          noise={[1.6, 1.1, 0.9]}
        />
        <Sparkles
          count={dustCountB}
          speed={reducedMotion ? 0 : 0.24}
          opacity={0.35}
          color={palette.dustB}
          size={quality === 'high' ? 1.4 : 1.2}
          scale={[32, 18, 24]}
          noise={[1.1, 1.6, 0.8]}
        />
      </group>
    </group>
  )
}

type RainSim = {
  geometry: BufferGeometry
  material: LineBasicMaterial
  lines: BufferAttribute
  x: Float32Array
  y: Float32Array
  z: Float32Array
  speed: Float32Array
  length: Float32Array
  count: number
  minY: number
  maxY: number
  halfX: number
  halfZ: number
}

function useRainSim(count: number): RainSim {
  return useMemo(() => {
    const halfX = 18
    const halfZ = 18
    const minY = -10
    const maxY = 16

    const x = new Float32Array(count)
    const y = new Float32Array(count)
    const z = new Float32Array(count)
    const speed = new Float32Array(count)
    const length = new Float32Array(count)

    const positions = new Float32Array(count * 2 * 3)

    for (let i = 0; i < count; i += 1) {
      x[i] = (Math.random() - 0.5) * halfX * 2
      z[i] = (Math.random() - 0.5) * halfZ * 2 - 4
      y[i] = minY + Math.random() * (maxY - minY)
      speed[i] = 11 + Math.random() * 9
      length[i] = 0.6 + Math.random() * 1.1

      const j = i * 6
      positions[j + 0] = x[i]
      positions[j + 1] = y[i]
      positions[j + 2] = z[i]
      positions[j + 3] = x[i]
      positions[j + 4] = y[i] - length[i]
      positions[j + 5] = z[i]
    }

    const geometry = new BufferGeometry()
    const lines = new BufferAttribute(positions, 3)
    geometry.setAttribute('position', lines)

    const material = new LineBasicMaterial({
      color: 0x8ad1ff,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: AdditiveBlending
    })

    return { geometry, material, lines, x, y, z, speed, length, count, minY, maxY, halfX, halfZ }
  }, [count])
}

function RainFX({ count }: { count: number }) {
  const sim = useRainSim(count)

  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta)
    const positions = sim.lines.array as Float32Array

    for (let i = 0; i < sim.count; i += 1) {
      sim.y[i] -= sim.speed[i] * dt

      if (sim.y[i] < sim.minY - sim.length[i] - 2) {
        sim.x[i] = (Math.random() - 0.5) * sim.halfX * 2
        sim.z[i] = (Math.random() - 0.5) * sim.halfZ * 2 - 4
        sim.y[i] = sim.maxY + Math.random() * 8
        sim.speed[i] = 11 + Math.random() * 9
        sim.length[i] = 0.6 + Math.random() * 1.1
      }

      const j = i * 6
      positions[j + 0] = sim.x[i]
      positions[j + 1] = sim.y[i]
      positions[j + 2] = sim.z[i]
      positions[j + 3] = sim.x[i]
      positions[j + 4] = sim.y[i] - sim.length[i]
      positions[j + 5] = sim.z[i]
    }

    sim.lines.needsUpdate = true
  })

  return <lineSegments frustumCulled={false} geometry={sim.geometry} material={sim.material} />
}

type SnowSim = {
  geometry: BufferGeometry
  material: PointsMaterial
  points: BufferAttribute
  x: Float32Array
  y: Float32Array
  z: Float32Array
  vx: Float32Array
  vy: Float32Array
  vz: Float32Array
  count: number
  minY: number
  maxY: number
  halfX: number
  halfZ: number
}

function useSnowSim(count: number, size: number): SnowSim {
  return useMemo(() => {
    const halfX = 19
    const halfZ = 19
    const minY = -10
    const maxY = 16

    const x = new Float32Array(count)
    const y = new Float32Array(count)
    const z = new Float32Array(count)
    const vx = new Float32Array(count)
    const vy = new Float32Array(count)
    const vz = new Float32Array(count)

    const positions = new Float32Array(count * 3)

    for (let i = 0; i < count; i += 1) {
      x[i] = (Math.random() - 0.5) * halfX * 2
      z[i] = (Math.random() - 0.5) * halfZ * 2 - 4
      y[i] = minY + Math.random() * (maxY - minY)

      vx[i] = (Math.random() - 0.5) * 0.65
      vy[i] = 0.6 + Math.random() * 1.2
      vz[i] = (Math.random() - 0.5) * 0.35

      const j = i * 3
      positions[j + 0] = x[i]
      positions[j + 1] = y[i]
      positions[j + 2] = z[i]
    }

    const geometry = new BufferGeometry()
    const points = new BufferAttribute(positions, 3)
    geometry.setAttribute('position', points)

    const material = new PointsMaterial({
      color: 0xffffff,
      size,
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    })

    return { geometry, material, points, x, y, z, vx, vy, vz, count, minY, maxY, halfX, halfZ }
  }, [count, size])
}

function SnowFX({ count, size }: { count: number; size: number }) {
  const sim = useSnowSim(count, size)

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta)
    const positions = sim.points.array as Float32Array
    const t = state.clock.getElapsedTime()

    for (let i = 0; i < sim.count; i += 1) {
      sim.y[i] -= sim.vy[i] * dt
      sim.x[i] += (sim.vx[i] + Math.sin(t * 0.7 + i) * 0.12) * dt
      sim.z[i] += (sim.vz[i] + Math.cos(t * 0.5 + i) * 0.08) * dt

      if (sim.y[i] < sim.minY - 2) {
        sim.x[i] = (Math.random() - 0.5) * sim.halfX * 2
        sim.z[i] = (Math.random() - 0.5) * sim.halfZ * 2 - 4
        sim.y[i] = sim.maxY + Math.random() * 8
        sim.vx[i] = (Math.random() - 0.5) * 0.65
        sim.vy[i] = 0.6 + Math.random() * 1.2
        sim.vz[i] = (Math.random() - 0.5) * 0.35
      }

      const j = i * 3
      positions[j + 0] = sim.x[i]
      positions[j + 1] = sim.y[i]
      positions[j + 2] = sim.z[i]
    }

    sim.points.needsUpdate = true
  })

  return <points frustumCulled={false} geometry={sim.geometry} material={sim.material} />
}

type WindSim = {
  geometry: BufferGeometry
  material: LineBasicMaterial
  lines: BufferAttribute
  x: Float32Array
  y: Float32Array
  z: Float32Array
  speed: Float32Array
  length: Float32Array
  count: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  halfZ: number
}

function useWindSim(count: number): WindSim {
  return useMemo(() => {
    const minX = -22
    const maxX = 22
    const minY = -8
    const maxY = 10
    const halfZ = 18

    const x = new Float32Array(count)
    const y = new Float32Array(count)
    const z = new Float32Array(count)
    const speed = new Float32Array(count)
    const length = new Float32Array(count)

    const positions = new Float32Array(count * 2 * 3)

    for (let i = 0; i < count; i += 1) {
      x[i] = minX + Math.random() * (maxX - minX)
      y[i] = minY + Math.random() * (maxY - minY)
      z[i] = (Math.random() - 0.5) * halfZ * 2 - 8
      speed[i] = 4 + Math.random() * 6
      length[i] = 1.4 + Math.random() * 2.4

      const j = i * 6
      positions[j + 0] = x[i]
      positions[j + 1] = y[i]
      positions[j + 2] = z[i]
      positions[j + 3] = x[i] + length[i]
      positions[j + 4] = y[i]
      positions[j + 5] = z[i]
    }

    const geometry = new BufferGeometry()
    const lines = new BufferAttribute(positions, 3)
    geometry.setAttribute('position', lines)

    const material = new LineBasicMaterial({
      color: 0xd9f0ff,
      transparent: true,
      opacity: 0.12,
      depthWrite: false
    })

    return { geometry, material, lines, x, y, z, speed, length, count, minX, maxX, minY, maxY, halfZ }
  }, [count])
}

function WindFX({ count }: { count: number }) {
  const sim = useWindSim(count)

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta)
    const positions = sim.lines.array as Float32Array
    const t = state.clock.getElapsedTime()

    for (let i = 0; i < sim.count; i += 1) {
      sim.x[i] += sim.speed[i] * dt

      if (sim.x[i] > sim.maxX + sim.length[i] + 2) {
        sim.x[i] = sim.minX - sim.length[i] - Math.random() * 8
        sim.y[i] = sim.minY + Math.random() * (sim.maxY - sim.minY)
        sim.z[i] = (Math.random() - 0.5) * sim.halfZ * 2 - 8
        sim.speed[i] = 4 + Math.random() * 6
        sim.length[i] = 1.4 + Math.random() * 2.4
      }

      const y = sim.y[i] + Math.sin(t * 0.6 + i) * 0.14
      const j = i * 6
      positions[j + 0] = sim.x[i]
      positions[j + 1] = y
      positions[j + 2] = sim.z[i]
      positions[j + 3] = sim.x[i] + sim.length[i]
      positions[j + 4] = y
      positions[j + 5] = sim.z[i]
    }

    sim.lines.needsUpdate = true
  })

  return <lineSegments frustumCulled={false} geometry={sim.geometry} material={sim.material} />
}

function SunnyFX({ quality }: { quality: 'medium' | 'high' }) {
  const count = quality === 'high' ? 140 : 90
  const speed = quality === 'high' ? 0.35 : 0.22

  return (
    <Sparkles
      count={count}
      speed={speed}
      opacity={0.35}
      color={0xffd3a6}
      size={quality === 'high' ? 1.4 : 1.1}
      scale={[28, 16, 28]}
      noise={[1, 1, 0.7]}
    />
  )
}

function GalaxyFX({ quality, reducedMotion }: { quality: 'medium' | 'high'; reducedMotion: boolean }) {
  const speed = reducedMotion ? 0 : quality === 'high' ? 0.65 : 0.45

  return (
    <group>
      <Sparkles
        count={quality === 'high' ? 260 : 170}
        speed={speed}
        opacity={0.5}
        color={0x8a74ff}
        size={quality === 'high' ? 1.9 : 1.5}
        scale={[42, 24, 42]}
        noise={[2.2, 1.4, 1.4]}
      />
      <Sparkles
        count={quality === 'high' ? 200 : 140}
        speed={speed * 0.85}
        opacity={0.35}
        color={0x4fc2ff}
        size={quality === 'high' ? 1.7 : 1.35}
        scale={[38, 22, 38]}
        noise={[1.6, 2.4, 1.4]}
      />
    </group>
  )
}

export function WorldFX() {
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)
  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const worldPreset = useLifeCanvasStore((s) => s.ui.worldPreset)

  if (quality === 'low') return null

  const base = <StoryWorld quality={quality} reducedMotion={reducedMotion} worldPreset={worldPreset} />

  if (worldPreset === 'rain') {
    if (reducedMotion) return base
    return (
      <group>
        {base}
        <RainFX count={quality === 'high' ? 360 : 220} />
      </group>
    )
  }

  if (worldPreset === 'snow') {
    if (reducedMotion) return base
    return (
      <group>
        {base}
        <SnowFX count={quality === 'high' ? 420 : 260} size={quality === 'high' ? 0.09 : 0.075} />
      </group>
    )
  }

  if (worldPreset === 'wind') {
    if (reducedMotion) return base
    return (
      <group>
        {base}
        <WindFX count={quality === 'high' ? 160 : 95} />
      </group>
    )
  }

  if (worldPreset === 'sunny') {
    return (
      <group>
        {base}
        <SunnyFX quality={quality} />
      </group>
    )
  }

  if (worldPreset === 'galaxy') {
    return (
      <group>
        {base}
        <GalaxyFX quality={quality} reducedMotion={reducedMotion} />
      </group>
    )
  }

  return base
}
