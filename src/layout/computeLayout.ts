import type { Emotion } from '@/theme/theme'

import type { NodeLayout } from './layoutTypes'

type LayoutNode = {
  id: string
  importance: number
  emotion: Emotion
  people: string[]
}

export type ComputeLayoutInput = {
  nodes: LayoutNode[]
  activeId?: string
  referencedIds?: string[]
}

function hashStringToU32(input: string) {
  let h = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mulberry32(seed: number) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let x = Math.imul(t ^ (t >>> 15), 1 | t)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

type Dsu = {
  parent: number[]
  find: (i: number) => number
  union: (a: number, b: number) => void
}

function createDsu(n: number): Dsu {
  const parent = Array.from({ length: n }, (_, i) => i)

  const find = (i: number): number => {
    let x = i
    while (parent[x] !== x) x = parent[x]
    while (parent[i] !== i) {
      const p = parent[i]
      parent[i] = x
      i = p
    }
    return x
  }

  const union = (a: number, b: number) => {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent[rb] = ra
  }

  return { parent, find, union }
}

function clusterByEmotionAndPeople(nodes: LayoutNode[]) {
  const byEmotion = new Map<Emotion, LayoutNode[]>()
  for (const n of nodes) {
    const list = byEmotion.get(n.emotion)
    if (list) list.push(n)
    else byEmotion.set(n.emotion, [n])
  }

  const clusters = new Map<string, LayoutNode[]>()

  for (const [emotion, list] of byEmotion.entries()) {
    const sorted = [...list].sort((a, b) => a.id.localeCompare(b.id))
    const dsu = createDsu(sorted.length)

    const personToIndex = new Map<string, number>()
    for (let i = 0; i < sorted.length; i += 1) {
      for (const person of sorted[i].people) {
        const prev = personToIndex.get(person)
        if (prev != null) dsu.union(i, prev)
        else personToIndex.set(person, i)
      }
    }

    const rootToNodes = new Map<number, LayoutNode[]>()
    for (let i = 0; i < sorted.length; i += 1) {
      const r = dsu.find(i)
      const arr = rootToNodes.get(r)
      if (arr) arr.push(sorted[i])
      else rootToNodes.set(r, [sorted[i]])
    }

    const roots = [...rootToNodes.entries()].map(([r, ns]) => ({
      root: r,
      minId: ns.reduce((m, n) => (n.id < m ? n.id : m), ns[0].id)
    }))

    roots.sort((a, b) => a.minId.localeCompare(b.minId))

    roots.forEach((r, idx) => {
      const key = `${emotion}:${idx + 1}`
      clusters.set(key, rootToNodes.get(r.root) ?? [])
    })
  }

  return clusters
}

function ringRadius(ring: number) {
  if (ring <= 0) return 0
  if (ring === 1) return 4
  return 7 + (ring - 2) * 3
}

export function computeLayout(input: ComputeLayoutInput): Record<string, NodeLayout> {
  const referencedSet = new Set(input.referencedIds ?? [])

  const allNodes = [...input.nodes].sort((a, b) => a.id.localeCompare(b.id))

  const activeId = input.activeId
  const referenced = allNodes.filter((n) => n.id !== activeId && referencedSet.has(n.id))
  const others = allNodes.filter((n) => n.id !== activeId && !referencedSet.has(n.id))

  const othersSorted = [...others].sort((a, b) => {
    const di = b.importance - a.importance
    if (di !== 0) return di
    return a.id.localeCompare(b.id)
  })

  const ringById = new Map<string, number>()

  for (const n of referenced) ringById.set(n.id, 1)

  let ring = 2
  let ringCapacity = 10
  let countInRing = 0

  for (const n of othersSorted) {
    ringById.set(n.id, ring)
    countInRing += 1
    if (countInRing >= ringCapacity) {
      ring += 1
      countInRing = 0
      ringCapacity += 6
    }
  }

  const layout: Record<string, NodeLayout> = {}

  if (activeId) {
    layout[activeId] = {
      x: 0,
      y: 0,
      z: 0,
      scale: 1.55,
      rotation: 0,
      clusterKey: 'active',
      ring: 0
    }
  }

  const nonActiveNodes = [...referenced, ...others]
  const clusters = clusterByEmotionAndPeople(nonActiveNodes)

  const ringToClusters = new Map<number, Map<string, LayoutNode[]>>()

  for (const [clusterKey, nodes] of clusters.entries()) {
    const nodesByRing = new Map<number, LayoutNode[]>()
    for (const n of nodes) {
      const r = ringById.get(n.id) ?? 2
      const arr = nodesByRing.get(r)
      if (arr) arr.push(n)
      else nodesByRing.set(r, [n])
    }

    for (const [r, list] of nodesByRing.entries()) {
      const m = ringToClusters.get(r) ?? new Map<string, LayoutNode[]>()
      const existing = m.get(clusterKey)
      if (existing) existing.push(...list)
      else m.set(clusterKey, [...list])
      ringToClusters.set(r, m)
    }
  }

  const rings = [...ringToClusters.keys()].sort((a, b) => a - b)

  for (const r of rings) {
    const clusterMap = ringToClusters.get(r)
    if (!clusterMap) continue

    const clusterEntries = [...clusterMap.entries()].map(([clusterKey, nodes]) => {
      const weight = nodes.reduce((sum, n) => sum + n.importance, 0)
      return { clusterKey, nodes, weight }
    })

    clusterEntries.sort((a, b) => {
      const dw = b.weight - a.weight
      if (dw !== 0) return dw
      return a.clusterKey.localeCompare(b.clusterKey)
    })

    const baseR = ringRadius(r)
    const clusterCount = Math.max(1, clusterEntries.length)

    clusterEntries.forEach((c, cIndex) => {
      const clusterAngle = (cIndex / clusterCount) * Math.PI * 2

      const nodesSorted = [...c.nodes].sort((a, b) => {
        const di = b.importance - a.importance
        if (di !== 0) return di
        return a.id.localeCompare(b.id)
      })

      const span = Math.min(0.75, 0.18 + nodesSorted.length * 0.05)

      nodesSorted.forEach((n, i) => {
        const seed = hashStringToU32(`${n.id}|${c.clusterKey}|${r}`)
        const rand = mulberry32(seed)

        const offset = nodesSorted.length <= 1 ? 0 : (i / (nodesSorted.length - 1) - 0.5) * span
        const angle = clusterAngle + offset + (rand() - 0.5) * 0.14

        const importancePull = Math.max(0, Math.min(1, n.importance))
        const radius = baseR - importancePull * (r === 1 ? 0.6 : 0.9)

        const jx = (rand() - 0.5) * 0.65
        const jy = (rand() - 0.5) * 0.55

        const x = Math.cos(angle) * radius + jx
        const y = Math.sin(angle) * radius * 0.78 + jy
        const z = -r * 0.55 + (rand() - 0.5) * 0.25

        const scale = (r === 1 ? 0.95 : 0.9) + importancePull * 0.95
        const rotation = (rand() - 0.5) * 0.35

        layout[n.id] = {
          x,
          y,
          z,
          scale,
          rotation,
          clusterKey: c.clusterKey,
          ring: r
        }
      })
    })
  }

  const movableIds = Object.keys(layout)
    .filter((id) => id !== activeId)
    .sort((a, b) => a.localeCompare(b))

  const iters = Math.min(28, 18 + Math.round(movableIds.length / 2))

  const baseNodeRadius = 1.45
  const minGap = 0.35

  for (let iter = 0; iter < iters; iter += 1) {
    for (let i = 0; i < movableIds.length; i += 1) {
      for (let j = i + 1; j < movableIds.length; j += 1) {
        const a = layout[movableIds[i]]
        const b = layout[movableIds[j]]

        const dx = b.x - a.x
        const dy = b.y - a.y
        const dist = Math.sqrt(dx * dx + dy * dy) + 1e-6

        const ra = baseNodeRadius * a.scale
        const rb = baseNodeRadius * b.scale
        const minDist = ra + rb + minGap

        if (dist >= minDist) continue

        const push = ((minDist - dist) / dist) * 0.5
        const px = dx * push
        const py = dy * push

        a.x -= px
        a.y -= py
        b.x += px
        b.y += py
      }
    }

    for (const id of movableIds) {
      const n = layout[id]
      const target = ringRadius(n.ring)
      if (target <= 0) continue

      const rNow = Math.sqrt(n.x * n.x + n.y * n.y) + 1e-6
      const diff = target - rNow
      const pull = 0.05

      n.x += (n.x / rNow) * diff * pull
      n.y += (n.y / rNow) * diff * pull
    }
  }

  return layout
}
