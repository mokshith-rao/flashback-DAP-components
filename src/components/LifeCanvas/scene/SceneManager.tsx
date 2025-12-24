import { useEffect, useMemo, useRef } from 'react'

import type { LayoutWorkerRequest, LayoutWorkerResponse } from '@/layout/layoutWorkerProtocol'
import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

import { FlashbackNode } from './FlashbackNode'

export function SceneManager() {
  const flashbacksById = useLifeCanvasStore((s) => s.flashbacksById)
  const layoutById = useLifeCanvasStore((s) => s.layoutById)
  const referencedIds = useLifeCanvasStore((s) => s.referencedFlashbackIds)
  const sessionActiveId = useLifeCanvasStore((s) => s.session?.active_flashback_id)
  const focusedId = useLifeCanvasStore((s) => s.ui.focusRequest?.flashback_id)
  const activeId = focusedId ?? sessionActiveId
  const highlightedIds = useLifeCanvasStore((s) => s.ui.highlightedFlashbackIds)

  const setLayoutById = useLifeCanvasStore((s) => s.setLayoutById)
  const requestFocus = useLifeCanvasStore((s) => s.requestFocus)

  const workerRef = useRef<Worker | null>(null)
  const requestIdRef = useRef(0)

  const nodes = useMemo(() => {
    return Object.values(flashbacksById).map((fb) => ({
      id: fb.flashback_id,
      importance: fb.importance,
      emotion: fb.emotion,
      people: fb.people
    }))
  }, [flashbacksById])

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

    const w = workerRef.current
    if (!w) return

    requestIdRef.current += 1
    const requestId = requestIdRef.current

    const msg: LayoutWorkerRequest = {
      type: 'compute',
      requestId,
      payload: {
        nodes,
        activeId,
        referencedIds
      }
    }

    w.postMessage(msg)
  }, [activeId, nodes, referencedIds, setLayoutById])

  return (
    <group>
      {Object.values(flashbacksById).map((fb) => {
        const id = fb.flashback_id
        const isActive = id === activeId
        const isReferenced = referencedIds.includes(id)
        const isHighlighted = highlightedIds.includes(id)

        return (
          <FlashbackNode
            key={id}
            flashback={fb}
            layout={layoutById[id]}
            isActive={isActive}
            isReferenced={isReferenced}
            isHighlighted={isHighlighted}
            onSelect={() => requestFocus(id, 'focus')}
          />
        )
      })}
    </group>
  )
}
