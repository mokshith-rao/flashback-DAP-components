import { useEffect, useMemo, useRef } from 'react'

import type { LayoutWorkerRequest, LayoutWorkerResponse } from '../../../layout/layoutWorkerProtocol'
import type { NodeLayout } from '../../../layout/layoutTypes'
import { useLifeCanvasStore } from '../../../store/lifeCanvasStore'

import { FlashbackNode } from './FlashbackNode'

const SQRT3 = Math.sqrt(3)

 const BROWSE_HEX_SIZE = 2.35

const axialDirs = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1]
] as const

function buildHexSpiral(count: number) {
  const coords: Array<{ q: number; r: number; ring: number }> = []
  if (count <= 0) return coords

  coords.push({ q: 0, r: 0, ring: 0 })

  let k = 1
  while (coords.length < count) {
    let q = axialDirs[4][0] * k
    let r = axialDirs[4][1] * k

    for (let dir = 0; dir < 6; dir += 1) {
      const [dq, dr] = axialDirs[dir]
      for (let step = 0; step < k; step += 1) {
        if (coords.length >= count) break
        coords.push({ q, r, ring: k })
        q += dq
        r += dr
      }
    }

    k += 1
  }

  return coords
}

function computeBrowseLayout(
  nodes: Array<{ id: string; importance: number }>,
  activeId: string | undefined
): Record<string, NodeLayout> {
  const sorted = [...nodes].sort((a, b) => a.id.localeCompare(b.id))
  const coords = buildHexSpiral(sorted.length)

  const size = BROWSE_HEX_SIZE
  const layout: Record<string, NodeLayout> = {}

  for (let i = 0; i < sorted.length; i += 1) {
    const n = sorted[i]
    const c = coords[i]

    const x = size * SQRT3 * (c.q + c.r / 2)
    const y = size * 1.5 * c.r
    const baseScale = 0.74 + n.importance * 0.22
    const scale = Math.min(1.15, baseScale + (n.id === activeId ? 0.22 : 0))

    layout[n.id] = {
      x,
      y,
      z: -c.ring * 0.12,
      scale,
      rotation: 0,
      clusterKey: 'browse',
      ring: c.ring
    }
  }

  return layout
}

export function SceneManager() {
  const flashbacksById = useLifeCanvasStore((s) => s.flashbacksById)
  const layoutById = useLifeCanvasStore((s) => s.layoutById)
  const referencedIds = useLifeCanvasStore((s) => s.referencedFlashbackIds)
  const sessionActiveId = useLifeCanvasStore((s) => s.session?.active_flashback_id)
  const isBrowseMode = useLifeCanvasStore((s) => s.session === null)
  const focusedId = useLifeCanvasStore((s) => s.ui.focusRequest?.flashback_id)
  const activeId = focusedId ?? sessionActiveId
  const layoutActiveId = isBrowseMode ? focusedId : sessionActiveId
  const highlightedIds = useLifeCanvasStore((s) => s.ui.highlightedFlashbackIds)

  const setLayoutById = useLifeCanvasStore((s) => s.setLayoutById)
  const requestFocus = useLifeCanvasStore((s) => s.requestFocus)

  const workerRef = useRef<Worker | null>(null)
  const requestIdRef = useRef(0)

  const referencedSet = useMemo(() => new Set(referencedIds), [referencedIds])
  const highlightedSet = useMemo(() => new Set(highlightedIds), [highlightedIds])

  const flashbacks = useMemo(() => Object.values(flashbacksById), [flashbacksById])

  const nodes = useMemo(() => {
    return flashbacks.map((fb) => ({
      id: fb.flashback_id,
      importance: fb.importance,
      emotion: fb.emotion,
      people: fb.people
    }))
  }, [flashbacks])

  const browseSortedNodes = useMemo(() => {
    if (!isBrowseMode) return [] as Array<{ id: string; importance: number }>
    return [...nodes].sort((a, b) => a.id.localeCompare(b.id))
  }, [isBrowseMode, nodes])

  const browseBaseLayout = useMemo(() => {
    if (!isBrowseMode) return {} as Record<string, NodeLayout>
    const coords = buildHexSpiral(browseSortedNodes.length)

    const size = BROWSE_HEX_SIZE
    const layout: Record<string, NodeLayout> = {}

    for (let i = 0; i < browseSortedNodes.length; i += 1) {
      const n = browseSortedNodes[i]
      const c = coords[i]

      const x = size * SQRT3 * (c.q + c.r / 2)
      const y = size * 1.5 * c.r
      const scale = 0.74 + n.importance * 0.22

      layout[n.id] = {
        x,
        y,
        z: -c.ring * 0.12,
        scale,
        rotation: 0,
        clusterKey: 'browse',
        ring: c.ring
      }
    }

    return layout
  }, [browseSortedNodes, isBrowseMode])

  useEffect(() => {
    const worker = new Worker(new URL('../../../layout/layoutWorker.ts', import.meta.url), {
      type: 'module'
    })

    workerRef.current = worker

    worker.addEventListener('message', (event: MessageEvent<LayoutWorkerResponse>) => {
      const data = event.data
      if (!data || data.type !== 'result') return
      if (data.requestId !== requestIdRef.current) return
      setLayoutById(data.layout)
    })

    return () => {
      worker.terminate()
      workerRef.current = null
    }
  }, [setLayoutById])

  useEffect(() => {
    if (nodes.length === 0) {
      setLayoutById({})
      return
    }

    if (isBrowseMode) {
      if (!layoutActiveId || !browseBaseLayout[layoutActiveId]) {
        setLayoutById(browseBaseLayout)
        return
      }

      const base = browseBaseLayout[layoutActiveId]
      const bump = 0.22
      const scale = Math.min(1.15, (base.scale ?? 1) + bump)
      setLayoutById({
        ...browseBaseLayout,
        [layoutActiveId]: {
          ...base,
          scale
        }
      })
      return
    }

    const w = workerRef.current
    if (!w) return

    requestIdRef.current += 1
    const requestId = requestIdRef.current

    const msg: LayoutWorkerRequest = {
      type: 'compute',
      requestId,
      payload: {
        nodes,
        activeId: layoutActiveId,
        referencedIds
      }
    }

    w.postMessage(msg)
  }, [browseBaseLayout, isBrowseMode, layoutActiveId, nodes, referencedIds, setLayoutById])

  return (
    <group>
      {flashbacks.map((fb) => {
        const id = fb.flashback_id
        const isActive = id === activeId
        const isReferenced = referencedSet.has(id)
        const isHighlighted = highlightedSet.has(id)

        return (
          <FlashbackNode
            key={id}
            flashback={fb}
            layout={layoutById[id]}
            isActive={isActive}
            isReferenced={isReferenced}
            isHighlighted={isHighlighted}
            onSelect={() => {
              requestFocus(id, 'focus')
            }}
            onNavigate={() => {
              if (isBrowseMode) {
                requestFocus(id, 'focus')
                return
              }
              requestFocus(id, 'navigate')
            }}
          />
        )
      })}
    </group>
  )
}
