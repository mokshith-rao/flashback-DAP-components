import { z } from 'zod'

const emotionSchema = z.enum(['joy', 'calm', 'sad', 'angry', 'love'])
const imageStateSchema = z.enum(['sketch', 'draft', 'final'])

const sessionStartedSchema = z.object({
  type: z.literal('session_started'),
  payload: z.object({
    session_id: z.string().min(1),
    active_flashback_id: z.string().min(1)
  })
})

const flashbackCreatedSchema = z.object({
  type: z.literal('flashback_created'),
  payload: z.object({
    flashback_id: z.string().min(1),
    image_url: z.string().min(1),
    image_state: imageStateSchema,
    people: z.array(z.string()).default([]),
    emotion: emotionSchema,
    importance: z.number().min(0).max(1),
    meta: z.record(z.unknown()).optional()
  })
})

const flashbackUpdatedSchema = z.object({
  type: z.literal('flashback_updated'),
  payload: z.object({
    flashback_id: z.string().min(1),
    image_url: z.string().min(1),
    image_state: imageStateSchema,
    importance: z.number().min(0).max(1).optional(),
    meta: z.record(z.unknown()).optional()
  })
})

const referencedFlashbacksSchema = z.object({
  type: z.literal('referenced_flashbacks'),
  payload: z.object({
    referenced: z.array(z.string()).default([]),
    confidence: z.number().min(0).max(1).optional()
  })
})

const personUpdatedSchema = z.object({
  type: z.literal('person_updated'),
  payload: z.object({
    person_id: z.string().min(1),
    name: z.string().optional(),
    avatar_url: z.string().optional()
  })
})

const personMergedSchema = z.object({
  type: z.literal('person_merged'),
  payload: z.object({
    target_person_id: z.string().min(1),
    merged_from: z.array(z.string()).default([]),
    changed_flashbacks: z.array(z.string()).default([])
  })
})

const navigateRequestSchema = z.object({
  type: z.literal('navigate_request'),
  payload: z.object({
    flashback_id: z.string().min(1)
  })
})

export const wsEventSchema = z.discriminatedUnion('type', [
  sessionStartedSchema,
  flashbackCreatedSchema,
  flashbackUpdatedSchema,
  referencedFlashbacksSchema,
  personUpdatedSchema,
  personMergedSchema,
  navigateRequestSchema
])

export type WsEvent = z.infer<typeof wsEventSchema>

export function parseWsEvent(input: unknown): WsEvent | null {
  const result = wsEventSchema.safeParse(input)
  if (!result.success) {
    console.error('[LifeCanvas] Invalid WS message', result.error.flatten())
    return null
  }
  return result.data
}
