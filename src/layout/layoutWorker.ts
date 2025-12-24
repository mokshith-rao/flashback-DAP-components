import { computeLayout } from '@/layout/computeLayout'
import type { LayoutWorkerRequest, LayoutWorkerResponse } from '@/layout/layoutWorkerProtocol'

type WorkerCtx = {
  postMessage: (message: LayoutWorkerResponse) => void
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<LayoutWorkerRequest>) => void
  ) => void
}

const ctx = self as unknown as WorkerCtx

ctx.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'compute') return

  const layout = computeLayout(event.data.payload)

  const response: LayoutWorkerResponse = {
    type: 'result',
    requestId: event.data.requestId,
    layout
  }

  ctx.postMessage(response)
})
