import type { Emotion } from '../theme/theme'

export type FlashbackImageState = 'sketch' | 'draft' | 'final'

export type FlashbackMeta = {
  timestamp?: string
  tags?: string[]
  [k: string]: unknown
}

export type FlashbackEntity = {
  flashback_id: string
  image_url: string
  image_state: FlashbackImageState
  people: string[]
  emotion: Emotion
  importance: number
  meta?: FlashbackMeta
}

export type PersonEntity = {
  person_id: string
  name?: string
  avatar_url?: string
}

export type SessionEntity = {
  session_id: string
  active_flashback_id: string
}
