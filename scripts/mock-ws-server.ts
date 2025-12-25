import WebSocket, { WebSocketServer } from 'ws'

type Emotion = 'joy' | 'calm' | 'sad' | 'angry' | 'love'
type ImageState = 'sketch' | 'draft' | 'final'

type Person = {
  person_id: string
  name?: string
  avatar_url?: string
}

type Flashback = {
  flashback_id: string
  image_url: string
  image_state: ImageState
  people: string[]
  emotion: Emotion
  importance: number
  meta?: Record<string, unknown>
}

type WsEvent =
  | { type: 'session_started'; payload: { session_id: string; active_flashback_id: string } }
  | {
      type: 'flashback_created'
      payload: {
        flashback_id: string
        image_url: string
        image_state: ImageState
        people: string[]
        emotion: Emotion
        importance: number
        meta?: Record<string, unknown>
      }
    }
  | {
      type: 'flashback_updated'
      payload: {
        flashback_id: string
        image_url: string
        image_state: ImageState
        importance?: number
        meta?: Record<string, unknown>
      }
    }
  | {
      type: 'referenced_flashbacks'
      payload: { referenced: string[]; confidence?: number }
    }
  | { type: 'person_updated'; payload: { person_id: string; name?: string; avatar_url?: string } }
  | {
      type: 'person_merged'
      payload: { target_person_id: string; merged_from: string[]; changed_flashbacks: string[] }
    }
  | { type: 'navigate_request'; payload: { flashback_id: string } }

const PORT = 8787

const START_SESSION = String(process.env.MOCK_START_SESSION ?? '').toLowerCase() === 'true'

const EMOTIONS: Emotion[] = ['joy', 'calm', 'sad', 'angry', 'love']
const IMAGE_STATES: ImageState[] = ['sketch', 'draft', 'final']

const people: Person[] = [
  {
    person_id: 'p1',
    name: 'Avery',
    avatar_url: 'https://api.dicebear.com/7.x/thumbs/svg?seed=Avery'
  },
  {
    person_id: 'p2',
    name: 'Jordan',
    avatar_url: 'https://api.dicebear.com/7.x/thumbs/svg?seed=Jordan'
  },
  {
    person_id: 'p3',
    name: 'Sam',
    avatar_url: 'https://api.dicebear.com/7.x/thumbs/svg?seed=Sam'
  },
  {
    person_id: 'p4',
    name: 'Riya',
    avatar_url: 'https://api.dicebear.com/7.x/thumbs/svg?seed=Riya'
  },
  {
    person_id: 'p5',
    name: 'Kai',
    avatar_url: 'https://api.dicebear.com/7.x/thumbs/svg?seed=Kai'
  }
]

function imageUrl(flashbackId: string, state: ImageState, variant: number) {
  const seed = encodeURIComponent(`${flashbackId}-${state}-${variant}`)
  return `https://picsum.photos/seed/${seed}/900/560`
}

function pickPeople(i: number) {
  if (i % 7 === 0) return ['p1', 'p2']
  if (i % 5 === 0) return ['p3']
  if (i % 3 === 0) return ['p4']
  if (i % 2 === 0) return ['p5']
  return ['p1']
}

const flashbacks: Flashback[] = Array.from({ length: 18 }, (_, i) => {
  const id = `fb_${String(i + 1).padStart(2, '0')}`
  const emotion = EMOTIONS[i % EMOTIONS.length]
  const importance = i === 0 ? 1 : Math.max(0.08, 1 - i * 0.055)

  return {
    flashback_id: id,
    image_state: 'sketch',
    image_url: imageUrl(id, 'sketch', 0),
    people: pickPeople(i),
    emotion,
    importance,
    meta: {
      timestamp: new Date(Date.now() - i * 86_400_000).toISOString(),
      tags: i % 4 === 0 ? ['family'] : i % 4 === 1 ? ['travel'] : i % 4 === 2 ? ['home'] : ['school']
    }
  }
})

const flashbackById = new Map<string, Flashback>(flashbacks.map((f) => [f.flashback_id, f]))
const variantById = new Map<string, number>(flashbacks.map((f) => [f.flashback_id, 0]))

let activeId = flashbacks[0]?.flashback_id ?? 'fb_01'

const clients = new Set<WebSocket>()

function send(ws: WebSocket, evt: WsEvent) {
  ws.send(JSON.stringify(evt))
}

function broadcast(evt: WsEvent) {
  const msg = JSON.stringify(evt)
  for (const ws of clients) {
    if (ws.readyState !== WebSocket.OPEN) continue
    ws.send(msg)
  }
}

function sample<T>(arr: T[]) {
  return arr[Math.floor(Math.random() * arr.length)]
}

function pickReferenced(count: number) {
  const ids = flashbacks.map((f) => f.flashback_id).filter((id) => id !== activeId)
  const referenced: string[] = []

  while (referenced.length < Math.min(count, ids.length)) {
    const id = sample(ids)
    if (!referenced.includes(id)) referenced.push(id)
  }

  return referenced
}

const wss = new WebSocketServer({ port: PORT })

wss.on('connection', (ws) => {
  clients.add(ws)

  ws.on('close', () => {
    clients.delete(ws)
  })

  for (const p of people) {
    send(ws, { type: 'person_updated', payload: p })
  }

  for (const fb of flashbacks) {
    send(ws, { type: 'flashback_created', payload: fb })
  }

  if (START_SESSION) {
    send(ws, {
      type: 'session_started',
      payload: {
        session_id: `mock_${Date.now()}`,
        active_flashback_id: activeId
      }
    })

    send(ws, {
      type: 'referenced_flashbacks',
      payload: {
        referenced: pickReferenced(5),
        confidence: 0.84
      }
    })
  }
})

const timers: Array<ReturnType<typeof setInterval>> = []

timers.push(
  setInterval(() => {
    const id = sample(flashbacks).flashback_id
    const fb = flashbackById.get(id)
    if (!fb) return

    const currentStateIndex = IMAGE_STATES.indexOf(fb.image_state)
    const nextStateIndex = Math.min(IMAGE_STATES.length - 1, currentStateIndex + 1)
    const nextState = IMAGE_STATES[nextStateIndex]

    const prevVariant = variantById.get(id) ?? 0
    const nextVariant = nextState === fb.image_state ? prevVariant + 1 : 0
    variantById.set(id, nextVariant)

    fb.image_state = nextState
    fb.image_url = imageUrl(id, nextState, nextVariant)

    broadcast({
      type: 'flashback_updated',
      payload: {
        flashback_id: id,
        image_state: fb.image_state,
        image_url: fb.image_url,
        importance: Math.max(0, Math.min(1, fb.importance + (Math.random() - 0.5) * 0.04)),
        meta: { updated_at: new Date().toISOString() }
      }
    })
  }, 6500)
)

timers.push(
  setInterval(() => {
    if (!START_SESSION) return
    broadcast({
      type: 'referenced_flashbacks',
      payload: {
        referenced: pickReferenced(4),
        confidence: 0.75 + Math.random() * 0.2
      }
    })
  }, 10_000)
)

timers.push(
  setInterval(() => {
    if (!START_SESSION) return
    const id = sample(flashbacks).flashback_id
    activeId = id

    broadcast({
      type: 'navigate_request',
      payload: {
        flashback_id: id
      }
    })
  }, 18_000)
)

setTimeout(() => {
  broadcast({
    type: 'person_merged',
    payload: {
      target_person_id: 'p1',
      merged_from: ['p2'],
      changed_flashbacks: flashbacks.filter((f) => f.people.includes('p2')).map((f) => f.flashback_id)
    }
  })
}, 35_000)

console.log(`[mock-ws] running on ws://localhost:${PORT}`)
