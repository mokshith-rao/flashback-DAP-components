import type { FlashbackEntity, PersonEntity, SessionEntity } from '../types/domain'

export type LifeCanvasInitialData = {
  flashbacks: FlashbackEntity[]
  people: PersonEntity[]
  session?: SessionEntity | null
}

export type LifeCanvasDataAdapter = {
  getInitialData: () => Promise<LifeCanvasInitialData>
}

export type CreateFetchAdapterOptions = {
  baseUrl?: string
  flashbacksPath?: string
  peoplePath?: string
  sessionPath?: string
  fetchInit?: RequestInit
}

export function createFetchAdapter({
  baseUrl = '',
  flashbacksPath = '/flashbacks',
  peoplePath = '/people',
  sessionPath = '/session',
  fetchInit
}: CreateFetchAdapterOptions): LifeCanvasDataAdapter {
  const join = (path: string) => {
    if (!baseUrl) return path
    return `${baseUrl.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`
  }

  return {
    async getInitialData() {
      const [flashbacksRes, peopleRes, sessionRes] = await Promise.all([
        fetch(join(flashbacksPath), fetchInit),
        fetch(join(peoplePath), fetchInit),
        fetch(join(sessionPath), fetchInit).catch(() => null)
      ])

      if (!flashbacksRes.ok) throw new Error(`Failed to load flashbacks: ${flashbacksRes.status}`)
      if (!peopleRes.ok) throw new Error(`Failed to load people: ${peopleRes.status}`)

      const flashbacks = (await flashbacksRes.json()) as FlashbackEntity[]
      const people = (await peopleRes.json()) as PersonEntity[]

      let session: SessionEntity | null | undefined = undefined
      if (sessionRes && 'ok' in sessionRes && sessionRes.ok) {
        session = (await sessionRes.json()) as SessionEntity | null
      }

      return { flashbacks, people, session }
    }
  }
}
