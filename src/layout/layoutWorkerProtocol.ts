import type { ComputeLayoutInput } from './computeLayout'
import type { NodeLayout } from './layoutTypes'

export type LayoutWorkerRequest = {
  type: 'compute'
  requestId: number
  payload: ComputeLayoutInput
}

export type LayoutWorkerResponse = {
  type: 'result'
  requestId: number
  layout: Record<string, NodeLayout>
}
