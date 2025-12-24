import { create } from 'zustand'

import type { WsEvent } from '@/adapters/wsEvents'
import type { NodeLayout } from '@/layout/layoutTypes'
import type { FlashbackEntity, PersonEntity, SessionEntity } from '@/types/domain'

export type QualityTier = 'low' | 'medium' | 'high'

export type FocusRequest = {
  flashback_id: string
  nonce: number
  reason: 'focus' | 'navigate'
}

export type SoftReframeRequest = {
  flashback_ids: string[]
  nonce: number
  reason: 'references' | 'people'
}

export type LifeCanvasUiState = {
  reducedMotion: boolean
  qualityTier: QualityTier
  isMobile: boolean
  highlightedPersonId: string | null
  highlightedFlashbackIds: string[]
  focusRequest: FocusRequest | null
  softReframeRequest: SoftReframeRequest | null
}

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error'

export type ConnectionState = {
  status: ConnectionStatus
  detail?: string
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

  setWsUrl: (wsUrl: string) => void
  setConnection: (state: ConnectionState) => void
  applyEvent: (event: WsEvent) => void
  setLayoutById: (layoutById: Record<string, NodeLayout>) => void

  requestFocus: (flashback_id: string, reason?: FocusRequest['reason']) => void
  requestSoftReframe: (flashback_ids: string[], reason?: SoftReframeRequest['reason']) => void
  setHighlightedPersonId: (personId: string | null) => void
  setReducedMotion: (v: boolean) => void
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
      qualityTier: detectQualityTier(isMobile),
      highlightedPersonId: null,
      highlightedFlashbackIds: [],
      focusRequest: null,
      softReframeRequest: null
    },

    setWsUrl: (wsUrl) => set({ wsUrl }),

    setConnection: (connection) => set({ connection }),

    setLayoutById: (layoutById) => set({ layoutById }),

    requestFocus: (flashback_id, reason = 'focus') =>
      set((state) => ({
        ui: {
          ...state.ui,
          focusRequest: {
            flashback_id,
            nonce: (state.ui.focusRequest?.nonce ?? 0) + 1,
            reason
          }
        }
      })),

    requestSoftReframe: (flashback_ids, reason = 'references') =>
      set((state) => ({
        ui: {
          ...state.ui,
          softReframeRequest: {
            flashback_ids,
            nonce: (state.ui.softReframeRequest?.nonce ?? 0) + 1,
            reason
          }
        }
      })),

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

    applyEvent: (event) => {
      if (event.type === 'session_started') {
        set({
          session: {
            session_id: event.payload.session_id,
            active_flashback_id: event.payload.active_flashback_id
          }
        })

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
