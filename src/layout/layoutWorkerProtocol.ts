import type { ComputeLayoutInput } from '@/layout/computeLayout'
import type { NodeLayout } from '@/layout/layoutTypes'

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
