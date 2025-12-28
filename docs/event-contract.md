# LifeCanvas WebSocket event contract (dev-only)

WebSocket is optional and intended for development-time updates (e.g. progressive image refinement).

The primary data source in production is REST (`/flashbacks`, `/people`, etc.) provided by the host application.

If enabled, the playground connects to **`VITE_WS_URL`** using WebSocket and expects **one JSON object per message**.

Every message is a discriminated union:

```json
{ "type": "...", "payload": { "...": "..." } }
```

## Event types

### `session_started`

Payload:

- `session_id`: string
- `active_flashback_id`: string

Example:

```json
{
  "type": "session_started",
  "payload": {
    "session_id": "sess_123",
    "active_flashback_id": "fb_01"
  }
}
```

### `flashback_created`

Payload:

- `flashback_id`: string
- `image_url`: string (absolute URL)
- `image_state`: `"sketch" | "draft" | "final"`
- `people`: string[] (person ids)
- `emotion`: `"joy" | "calm" | "sad" | "angry" | "love"`
- `importance`: number (0..1)
- `meta` (optional): record

Example:

```json
{
  "type": "flashback_created",
  "payload": {
    "flashback_id": "fb_01",
    "image_url": "https://...",
    "image_state": "sketch",
    "people": ["p1", "p3"],
    "emotion": "joy",
    "importance": 0.92,
    "meta": { "timestamp": "2025-01-01T00:00:00.000Z" }
  }
}
```

### `flashback_updated`

Payload:

- `flashback_id`: string
- `image_url`: string
- `image_state`: `"sketch" | "draft" | "final"`
- `importance` (optional): number (0..1)
- `meta` (optional): record

Example:

```json
{
  "type": "flashback_updated",
  "payload": {
    "flashback_id": "fb_01",
    "image_url": "https://...",
    "image_state": "final",
    "importance": 1
  }
}
```

### `referenced_flashbacks`

Payload:

- `referenced`: string[] (flashback ids)
- `confidence` (optional): number (0..1)

Example:

```json
{
  "type": "referenced_flashbacks",
  "payload": {
    "referenced": ["fb_02", "fb_09"],
    "confidence": 0.81
  }
}
```

### `person_updated`

Payload:

- `person_id`: string
- `name` (optional): string
- `avatar_url` (optional): string

Example:

```json
{
  "type": "person_updated",
  "payload": {
    "person_id": "p1",
    "name": "Avery",
    "avatar_url": "https://..."
  }
}
```

### `person_merged`

Payload:

- `target_person_id`: string
- `merged_from`: string[] (old person ids)
- `changed_flashbacks`: string[] (flashback ids impacted)

Example:

```json
{
  "type": "person_merged",
  "payload": {
    "target_person_id": "p1",
    "merged_from": ["p9"],
    "changed_flashbacks": ["fb_02", "fb_05"]
  }
}
```

### `navigate_request`

Payload:

- `flashback_id`: string

Example:

```json
{
  "type": "navigate_request",
  "payload": {
    "flashback_id": "fb_07"
  }
}
```
