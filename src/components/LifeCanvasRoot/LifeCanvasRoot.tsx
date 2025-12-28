import { useEffect, useMemo } from 'react'

import type { LifeCanvasDataAdapter, LifeCanvasInitialData } from '../../adapters/lifeCanvasDataAdapter'
import type { WsEvent } from '../../adapters/wsEvents'
import { ConnectionBanner } from '../ConnectionBanner/ConnectionBanner'
import { DevPanel } from '../DevPanel/DevPanel'
import { LifeCanvas } from '../LifeCanvas/LifeCanvas'
import { PeopleArc } from '../PeopleArc/PeopleArc'
import { useLifeCanvasRuntime } from '../../runtime/useLifeCanvasRuntime'
import { useLifeCanvasStore } from '../../store/lifeCanvasStore'

export type LifeCanvasDevWebsocket = {
  enabled?: boolean
  wsUrl: string
  authToken?: string
}

export type LifeCanvasRootProps = {
  adapter?: LifeCanvasDataAdapter
  initialData?: LifeCanvasInitialData
  devWebsocket?: LifeCanvasDevWebsocket
  showPeopleArc?: boolean
  showConnectionBanner?: boolean
  showDevPanel?: boolean
  className?: string
}

export function LifeCanvasRoot({
  adapter,
  initialData,
  devWebsocket,
  showPeopleArc = true,
  showConnectionBanner = true,
  showDevPanel = true,
  className
}: LifeCanvasRootProps) {
  const setEntities = useLifeCanvasStore((s) => s.setEntities)
  const logDebug = useLifeCanvasStore((s) => s.logDebug)
  const sessionActiveId = useLifeCanvasStore((s) => s.session?.active_flashback_id)

  useEffect(() => {
    if (initialData) {
      setEntities(initialData)
      return
    }

    if (!adapter) {
      return
    }

    let cancelled = false
    adapter
      .getInitialData()
      .then((data) => {
        if (cancelled) return
        setEntities(data)
      })
      .catch((e) => {
        if (cancelled) return
        logDebug('initial_data_error', { message: String(e) }, 'error')
      })

    return () => {
      cancelled = true
    }
  }, [adapter, initialData, logDebug, setEntities])

  const wsEnabled = useMemo(() => {
    if (!devWebsocket?.enabled) return false
    if (!sessionActiveId) return false
    return true
  }, [devWebsocket?.enabled, sessionActiveId])

  useLifeCanvasRuntime({
    enabled: wsEnabled,
    wsUrl: devWebsocket?.wsUrl ?? '',
    authToken: devWebsocket?.authToken,
    filterEvent: (e: WsEvent) => {
      if (!sessionActiveId) return false
      return e.type === 'flashback_updated' && e.payload.flashback_id === sessionActiveId
    }
  })

  return (
    <div className={className ?? 'relative h-full'}>
      {showConnectionBanner ? <ConnectionBanner /> : null}
      {showPeopleArc ? <PeopleArc /> : null}
      <LifeCanvas />
      {showDevPanel ? <DevPanel /> : null}
    </div>
  )
}
