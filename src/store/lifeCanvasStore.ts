import { create } from 'zustand'

import type { WsEvent } from '../adapters/wsEvents'
import type { NodeLayout } from '../layout/layoutTypes'
import type { FlashbackEntity, PersonEntity, SessionEntity } from '../types/domain'

export type QualityTier = 'low' | 'medium' | 'high'

export type QualityMode = 'auto' | 'manual'

export type WorldPreset = 'sunny' | 'rain' | 'snow' | 'galaxy'

export type PeripheralVisionState = {
  enabled: boolean
  blur: number
  taper: number
}

export type FocusRequest = {
  flashback_id: string
  nonce: number
  reason: 'focus' | 'navigate'
}

export type SoftReframeRequest = {
  flashback_ids: string[]
  nonce: number
  reason: 'references' | 'people' | 'all'
}

export type LifeCanvasUiState = {
  reducedMotion: boolean
  qualityTier: QualityTier
  qualityMode: QualityMode
  isMobile: boolean
  highlightedPersonId: string | null
  highlightedFlashbackIds: string[]
  focusRequest: FocusRequest | null
  softReframeRequest: SoftReframeRequest | null
  devPanelOpen: boolean
  worldPreset: WorldPreset
  peripheralVision: PeripheralVisionState
}

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error'

export type ConnectionState = {
  status: ConnectionStatus
  detail?: string
}

export type DebugLogLevel = 'info' | 'warn' | 'error'

export type DebugLog = {
  ts: number
  level: DebugLogLevel
  event: string
  data?: unknown
}

export type DebugState = {
  enabled: boolean
  logs: DebugLog[]
}

export type LifeCanvasState = {
  wsUrl?: string
  connection: ConnectionState
  session: SessionEntity | null
  flashbacksById: Record<string, FlashbackEntity>
  peopleById: Record<string, PersonEntity>
  layoutById: Record<string, NodeLayout>
  referencedFlashbackIds: string[]
  ui: LifeCanvasUiState
  debug: DebugState

  setWsUrl: (wsUrl: string) => void
  setConnection: (state: ConnectionState) => void
  setSession: (session: SessionEntity | null) => void
  setEntities: (data: {
    flashbacks: FlashbackEntity[]
    people: PersonEntity[]
    session?: SessionEntity | null
  }) => void
  applyEvent: (event: WsEvent) => void
  setLayoutById: (layoutById: Record<string, NodeLayout>) => void

  requestFocus: (flashback_id: string, reason?: FocusRequest['reason']) => void
  requestSoftReframe: (flashback_ids: string[], reason?: SoftReframeRequest['reason']) => void
  setHighlightedPersonId: (personId: string | null) => void
  setReducedMotion: (v: boolean) => void

  setQualityTier: (tier: QualityTier) => void
  setQualityAuto: () => void

  setDevPanelOpen: (open: boolean) => void
  setWorldPreset: (preset: WorldPreset) => void
  setPeripheralVisionEnabled: (enabled: boolean) => void
  setPeripheralVisionBlur: (blur: number) => void
  setPeripheralVisionTaper: (taper: number) => void
  toggleDevSession: () => void

  setDebugEnabled: (enabled: boolean) => void
  logDebug: (event: string, data?: unknown, level?: DebugLogLevel) => void
  clearDebugLogs: () => void
}

function detectReducedMotion() {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
}

function detectMobile() {
  if (typeof navigator === 'undefined') return false
  return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)
}

function detectQualityTier(isMobile: boolean): QualityTier {
  if (typeof navigator === 'undefined') return 'high'
  const cores = navigator.hardwareConcurrency ?? 4
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4

  if (isMobile) return 'low'
  if (cores <= 4 || mem <= 4) return 'low'
  if (cores <= 8 || mem <= 8) return 'medium'
  return 'high'
}

export const useLifeCanvasStore = create<LifeCanvasState>((set, get) => {
  const isMobile = detectMobile()
  const autoQuality = detectQualityTier(isMobile)
  const maxLogs = 80

  let lastFocusKey: string | null = null
  let lastFocusAt = 0

  return {
    wsUrl: undefined,
    connection: { status: 'idle' },
    session: null,
    flashbacksById: {},
    peopleById: {},
    layoutById: {},
    referencedFlashbackIds: [],
    ui: {
      reducedMotion: detectReducedMotion(),
      isMobile,
      qualityTier: autoQuality,
      qualityMode: 'auto',
      highlightedPersonId: null,
      highlightedFlashbackIds: [],
      focusRequest: null,
      softReframeRequest: null,
      devPanelOpen: false,
      worldPreset: 'sunny',
      peripheralVision: {
        enabled: false,
        blur: 0.16,
        taper: 0.52
      }
    },

    debug: {
      enabled: true,
      logs: []
    },

    setWsUrl: (wsUrl) => set({ wsUrl }),

    setConnection: (connection) => set({ connection }),

    setSession: (session) =>
      set((state) => ({
        session,
        referencedFlashbackIds: [],
        ui: {
          ...state.ui,
          focusRequest: null,
          softReframeRequest: null
        }
      })),

    setEntities: ({ flashbacks, people, session }) => {
      const flashbacksById: Record<string, FlashbackEntity> = {}
      for (const fb of flashbacks) flashbacksById[fb.flashback_id] = fb

      const peopleById: Record<string, PersonEntity> = {}
      for (const p of people) peopleById[p.person_id] = p

      const nextSession = session ?? null

      set((state) => ({
        session: nextSession,
        flashbacksById,
        peopleById,
        referencedFlashbackIds: [],
        layoutById: {},
        ui: {
          ...state.ui,
          focusRequest: null,
          softReframeRequest: null
        }
      }))

      get().logDebug('entities_hydrated', {
        flashbacks: flashbacks.length,
        people: people.length,
        session: nextSession ? nextSession.session_id : null
      })
    },

    setLayoutById: (layoutById) => set({ layoutById }),

    requestFocus: (flashback_id, reason = 'focus') => {
      if (get().session === null && reason !== 'focus') return

      const now = Date.now()
      const key = `${flashback_id}:${reason}`
      if (lastFocusKey === key && now - lastFocusAt < 250) return
      lastFocusKey = key
      lastFocusAt = now

      const nonce = (get().ui.focusRequest?.nonce ?? 0) + 1
      set((state) => ({
        ui: {
          ...state.ui,
          focusRequest: {
            flashback_id,
            nonce,
            reason
          }
        }
      }))
      get().logDebug('focus_request', { flashback_id, reason, nonce })
    },

    requestSoftReframe: (flashback_ids, reason = 'references') => {
      if (get().session === null) return
      const nonce = (get().ui.softReframeRequest?.nonce ?? 0) + 1
      set((state) => ({
        ui: {
          ...state.ui,
          softReframeRequest: {
            flashback_ids,
            nonce,
            reason
          }
        }
      }))
      get().logDebug('soft_reframe_request', { flashback_ids, reason, nonce })
    },

    setHighlightedPersonId: (personId) => {
      const flashbacks = Object.values(get().flashbacksById)
      const highlightedFlashbackIds = personId
        ? flashbacks.filter((fb) => fb.people.includes(personId)).map((fb) => fb.flashback_id)
        : []

      set((state) => ({
        ui: {
          ...state.ui,
          highlightedPersonId: personId,
          highlightedFlashbackIds
        }
      }))

      if (personId && highlightedFlashbackIds.length > 0) {
        get().requestSoftReframe(highlightedFlashbackIds, 'people')
      }
    },

    setReducedMotion: (reducedMotion) => set((state) => ({ ui: { ...state.ui, reducedMotion } })),

    setQualityTier: (tier) => {
      set((state) => ({ ui: { ...state.ui, qualityTier: tier, qualityMode: 'manual' } }))
      get().logDebug('quality_set', { mode: 'manual', tier })
    },

    setQualityAuto: () => {
      const tier = detectQualityTier(isMobile)
      set((state) => ({ ui: { ...state.ui, qualityTier: tier, qualityMode: 'auto' } }))
      get().logDebug('quality_set', { mode: 'auto', tier })
    },

    setDevPanelOpen: (open) => set((state) => ({ ui: { ...state.ui, devPanelOpen: open } })),

    setWorldPreset: (worldPreset) => set((state) => ({ ui: { ...state.ui, worldPreset } })),

    setPeripheralVisionEnabled: (enabled) =>
      set((state) => ({
        ui: { ...state.ui, peripheralVision: { ...state.ui.peripheralVision, enabled } }
      })),

    setPeripheralVisionBlur: (blur) =>
      set((state) => ({
        ui: { ...state.ui, peripheralVision: { ...state.ui.peripheralVision, blur } }
      })),

    setPeripheralVisionTaper: (taper) =>
      set((state) => ({
        ui: { ...state.ui, peripheralVision: { ...state.ui.peripheralVision, taper } }
      })),

    toggleDevSession: () => {
      const current = get().session
      if (current) {
        set((state) => ({
          session: null,
          referencedFlashbackIds: [],
          ui: {
            ...state.ui,
            focusRequest: null,
            softReframeRequest: null
          }
        }))
        get().logDebug('dev_session_end')
        return
      }

      const focused = get().ui.focusRequest?.flashback_id
      const fallback = Object.keys(get().flashbacksById)[0]
      const active = focused ?? fallback
      if (!active) return

      set({ session: { session_id: 'dev', active_flashback_id: active } })
      get().requestFocus(active, 'focus')
      get().logDebug('dev_session_start', { active_flashback_id: active })
    },

    setDebugEnabled: (enabled) => set((state) => ({ debug: { ...state.debug, enabled } })),

    logDebug: (event, data, level = 'info') => {
      if (!get().debug.enabled) return
      const now = Date.now()
      set((state) => {
        const next: DebugLog = { ts: now, level, event, data }
        const logs = [next, ...state.debug.logs].slice(0, maxLogs)
        return { debug: { ...state.debug, logs } }
      })
    },

    clearDebugLogs: () => set((state) => ({ debug: { ...state.debug, logs: [] } })),

    applyEvent: (event) => {
      if (event.type === 'session_started') {
        set((state) => ({
          session: {
            session_id: event.payload.session_id,
            active_flashback_id: event.payload.active_flashback_id
          },
          referencedFlashbackIds: [],
          ui: {
            ...state.ui,
            focusRequest: null,
            softReframeRequest: null
          }
        }))

        const active = event.payload.active_flashback_id
        if (get().flashbacksById[active]) get().requestFocus(active, 'focus')
        return
      }

      if (event.type === 'flashback_created') {
        const fb: FlashbackEntity = {
          flashback_id: event.payload.flashback_id,
          image_url: event.payload.image_url,
          image_state: event.payload.image_state,
          people: event.payload.people,
          emotion: event.payload.emotion,
          importance: event.payload.importance,
          meta: event.payload.meta
        }

        set((state) => ({
          flashbacksById: {
            ...state.flashbacksById,
            [fb.flashback_id]: fb
          }
        }))

        if (get().session?.active_flashback_id === fb.flashback_id) {
          get().requestFocus(fb.flashback_id, 'focus')
        }
        return
      }

      if (event.type === 'flashback_updated') {
        const id = event.payload.flashback_id
        const existing = get().flashbacksById[id]

        if (!existing) {
          console.error('[LifeCanvas] flashback_updated for unknown id', id)
          return
        }

        set((state) => ({
          flashbacksById: {
            ...state.flashbacksById,
            [id]: {
              ...existing,
              image_url: event.payload.image_url,
              image_state: event.payload.image_state,
              importance: event.payload.importance ?? existing.importance,
              meta: event.payload.meta ?? existing.meta
            }
          }
        }))

        return
      }

      if (event.type === 'referenced_flashbacks') {
        const referenced = event.payload.referenced
        set({ referencedFlashbackIds: referenced })

        const active = get().session?.active_flashback_id
        if (active && referenced.includes(active)) {
          get().requestFocus(active, 'focus')
        } else if (referenced.length > 0) {
          get().requestSoftReframe(referenced, 'references')
        }
        return
      }

      if (event.type === 'navigate_request') {
        if (!get().session) return
        get().requestFocus(event.payload.flashback_id, 'navigate')
        return
      }

      if (event.type === 'person_updated') {
        const p: PersonEntity = {
          person_id: event.payload.person_id,
          name: event.payload.name,
          avatar_url: event.payload.avatar_url
        }

        set((state) => ({
          peopleById: {
            ...state.peopleById,
            [p.person_id]: {
              ...state.peopleById[p.person_id],
              ...p
            }
          }
        }))

        return
      }

      if (event.type === 'person_merged') {
        const { target_person_id, merged_from } = event.payload

        set((state) => {
          const nextPeople = { ...state.peopleById }
          for (const from of merged_from) delete nextPeople[from]

          const nextFlashbacks: Record<string, FlashbackEntity> = {}
          for (const [id, fb] of Object.entries(state.flashbacksById)) {
            const nextPeopleIds = fb.people.map((pid) => (merged_from.includes(pid) ? target_person_id : pid))
            nextFlashbacks[id] = {
              ...fb,
              people: Array.from(new Set(nextPeopleIds))
            }
          }

          return {
            peopleById: nextPeople,
            flashbacksById: nextFlashbacks
          }
        })

        const highlighted = get().ui.highlightedPersonId
        if (highlighted && merged_from.includes(highlighted)) {
          get().setHighlightedPersonId(target_person_id)
        }

        return
      }

      const _exhaustive: never = event
      void _exhaustive
    }
  }
})
