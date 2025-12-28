import { useEffect } from 'react'

import { createWsAdapter } from '../adapters/wsAdapter'
import type { WsEvent } from '../adapters/wsEvents'
import { useLifeCanvasStore } from '../store/lifeCanvasStore'

export type LifeCanvasRuntimeOptions = {
  enabled?: boolean
  wsUrl: string
  authToken?: string
  filterEvent?: (event: WsEvent) => boolean
}

export function useLifeCanvasRuntime({ enabled = true, wsUrl, authToken, filterEvent }: LifeCanvasRuntimeOptions) {
  const applyEvent = useLifeCanvasStore((s) => s.applyEvent)
  const setConnection = useLifeCanvasStore((s) => s.setConnection)
  const setWsUrl = useLifeCanvasStore((s) => s.setWsUrl)
  const setReducedMotion = useLifeCanvasStore((s) => s.setReducedMotion)

  useEffect(() => {
    if (!enabled) return
    if (!wsUrl) return

    setWsUrl(wsUrl)

    const adapter = createWsAdapter({
      url: wsUrl,
      authToken,
      onEvent: (evt) => {
        if (filterEvent && !filterEvent(evt)) return
        applyEvent(evt)
      },
      onStatus: setConnection
    })

    adapter.connect()

    return () => {
      adapter.disconnect()
    }
  }, [applyEvent, authToken, enabled, filterEvent, setConnection, setWsUrl, wsUrl])

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!window.matchMedia) return

    const mql = window.matchMedia('(prefers-reduced-motion: reduce)')

    const update = () => {
      setReducedMotion(mql.matches)
    }

    update()

    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', update)
      return () => {
        mql.removeEventListener('change', update)
      }
    }

    const legacy = mql as unknown as {
      addListener: (listener: () => void) => void
      removeListener: (listener: () => void) => void
    }

    legacy.addListener(update)
    return () => {
      legacy.removeListener(update)
    }
  }, [setReducedMotion])
}
