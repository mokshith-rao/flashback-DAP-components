import { useEffect } from 'react'

import { createWsAdapter } from '@/adapters/wsAdapter'
import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

export type LifeCanvasRuntimeOptions = {
  wsUrl: string
  authToken?: string
}

export function useLifeCanvasRuntime({ wsUrl, authToken }: LifeCanvasRuntimeOptions) {
  const applyEvent = useLifeCanvasStore((s) => s.applyEvent)
  const setConnection = useLifeCanvasStore((s) => s.setConnection)
  const setWsUrl = useLifeCanvasStore((s) => s.setWsUrl)
  const setReducedMotion = useLifeCanvasStore((s) => s.setReducedMotion)

  useEffect(() => {
    setWsUrl(wsUrl)

    const adapter = createWsAdapter({
      url: wsUrl,
      authToken,
      onEvent: applyEvent,
      onStatus: setConnection
    })

    adapter.connect()

    return () => {
      adapter.disconnect()
    }
  }, [applyEvent, authToken, setConnection, setWsUrl, wsUrl])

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
