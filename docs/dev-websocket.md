# Dev websocket behavior

LifeCanvas supports an optional WebSocket connection for development-time updates.

## Goals

- Do not require WebSocket in production.
- Use WebSocket only to update the active (middle) flashback image while in a session.

## When it connects

The WS connection is enabled only when:

- `devWebsocket.enabled === true`
- `session.active_flashback_id` exists

## Event filtering

By default, LifeCanvasRoot only accepts:

- `flashback_updated` where `payload.flashback_id === session.active_flashback_id`

All other events are ignored.
