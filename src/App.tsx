import { createFetchAdapter } from './adapters/lifeCanvasDataAdapter'
import { AppShell } from './app/AppShell'
import { MissingEnvScreen } from './app/MissingEnvScreen'
import { LifeCanvasRoot } from './components/LifeCanvasRoot'

export function App() {
  const wsUrl = import.meta.env.VITE_WS_URL as string | undefined
  const authToken = import.meta.env.VITE_AUTH_TOKEN as string | undefined
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined

  if (apiBaseUrl) {
    const adapter = createFetchAdapter({ baseUrl: apiBaseUrl })
    return <LifeCanvasRoot adapter={adapter} devWebsocket={wsUrl ? { enabled: true, wsUrl, authToken } : undefined} />
  }

  if (!wsUrl) return <MissingEnvScreen />

  return <AppShell wsUrl={wsUrl} authToken={authToken} />
}
