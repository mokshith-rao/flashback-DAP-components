import { AppShell } from '@/app/AppShell'
import { MissingEnvScreen } from '@/app/MissingEnvScreen'

export function App() {
  const wsUrl = import.meta.env.VITE_WS_URL as string | undefined
  const authToken = import.meta.env.VITE_AUTH_TOKEN as string | undefined

  if (!wsUrl) return <MissingEnvScreen />

  return <AppShell wsUrl={wsUrl} authToken={authToken} />
}
