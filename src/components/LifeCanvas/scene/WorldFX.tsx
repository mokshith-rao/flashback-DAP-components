import { Sparkles } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  LineBasicMaterial,
  PointsMaterial
} from 'three'

import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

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

  if (worldPreset === 'rain') {
    if (reducedMotion) return null
    return <RainFX count={quality === 'high' ? 360 : 220} />
  }

  if (worldPreset === 'snow') {
    if (reducedMotion) return null
    return <SnowFX count={quality === 'high' ? 420 : 260} size={quality === 'high' ? 0.09 : 0.075} />
  }

  if (worldPreset === 'wind') {
    if (reducedMotion) return null
    return <WindFX count={quality === 'high' ? 160 : 95} />
  }

  if (worldPreset === 'sunny') {
    return <SunnyFX quality={quality} />
  }

  if (worldPreset === 'galaxy') {
    return <GalaxyFX quality={quality} reducedMotion={reducedMotion} />
  }

  return null
}
