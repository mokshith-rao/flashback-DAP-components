import { parseWsEvent, type WsEvent } from '@/adapters/wsEvents'

export type WsConnectionStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error'

export type WsConnectionState = {
  status: WsConnectionStatus
  detail?: string
}

export type WsAdapterOptions = {
  url: string
  authToken?: string
  onEvent: (event: WsEvent) => void
  onStatus: (status: WsConnectionState) => void
}

function withToken(url: string, authToken?: string) {
  if (!authToken) return url
  const u = new URL(url)
  u.searchParams.set('token', authToken)
  return u.toString()
}

function backoffDelayMs(attempt: number) {
  const base = 600
  const max = 12_000
  const exp = Math.min(max, base * Math.pow(1.6, attempt))
  const jitter = exp * (0.12 + Math.random() * 0.18)
  return Math.round(exp + jitter)
}

export function createWsAdapter({ url, authToken, onEvent, onStatus }: WsAdapterOptions) {
  let ws: WebSocket | null = null
  let reconnectTimer: number | null = null
  let attempt = 0
  let shouldReconnect = true

  const setStatus = (status: WsConnectionStatus, detail?: string) => {
    onStatus({ status, detail })
  }

  const cleanup = () => {
    if (reconnectTimer != null) {
      window.clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
    if (ws) {
      ws.onopen = null
      ws.onmessage = null
      ws.onerror = null
      ws.onclose = null
      ws.close()
      ws = null
    }
  }

  const open = () => {
    cleanup()
    setStatus('connecting')

    const wsUrl = withToken(url, authToken)
    ws = new WebSocket(wsUrl)

    ws.onopen = () => {
      attempt = 0
      setStatus('connected')
    }

    ws.onmessage = (message) => {
      let parsed: unknown
      try {
        parsed = JSON.parse(String(message.data))
      } catch (e) {
        console.error('[LifeCanvas] WS message not valid JSON', e)
        return
      }

      const evt = parseWsEvent(parsed)
      if (!evt) return
      onEvent(evt)
    }

    ws.onerror = () => {
      setStatus('error')
    }

    ws.onclose = (ev) => {
      setStatus('disconnected', ev.reason ? `${ev.code} ${ev.reason}` : String(ev.code))
      if (!shouldReconnect) return
      attempt += 1
      const delay = backoffDelayMs(attempt)
      setStatus('connecting', `retrying in ${Math.round(delay / 100) / 10}s`)
      reconnectTimer = window.setTimeout(() => open(), delay)
    }
  }

  return {
    connect() {
      shouldReconnect = true
      attempt = 0
      open()
    },
    disconnect() {
      shouldReconnect = false
      cleanup()
      setStatus('disconnected', 'manual')
    }
  }
}
