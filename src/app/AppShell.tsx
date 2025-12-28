import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useMemo } from 'react'

import { ConnectionBanner } from '../components/ConnectionBanner/ConnectionBanner'
import { DevPanel } from '../components/DevPanel/DevPanel'
import { LifeCanvas } from '../components/LifeCanvas/LifeCanvas'
import { PeopleArc } from '../components/PeopleArc/PeopleArc'
import { useLifeCanvasRuntime } from '../runtime/useLifeCanvasRuntime'

export type AppShellProps = {
  wsUrl: string
  authToken?: string
}

export function AppShell({ wsUrl, authToken }: AppShellProps) {
  const queryClient = useMemo(() => new QueryClient(), [])

  useLifeCanvasRuntime({ wsUrl, authToken })

  return (
    <QueryClientProvider client={queryClient}>
      <div className="relative h-full">
        <ConnectionBanner />
        <PeopleArc />
        <LifeCanvas />
        <DevPanel />
      </div>
    </QueryClientProvider>
  )
}
