# Backend wiring notes

## REST (primary)

LifeCanvas is intended to be embedded in a host application. The host provides a data adapter.

Recommended endpoints:

- `GET /flashbacks`
- `GET /people`
- `GET /session` (optional)

The response shapes should match the types in `src/types/domain.ts`.

## WebSocket (optional, dev-only)

- The playground reads `VITE_WS_URL` and can open a WebSocket connection.
- If `VITE_AUTH_TOKEN` is present, it is appended as a query param: `?token=...`.

## Message framing

- Send **one JSON object per WS message**.
- The frontend validates all inbound messages (see `src/adapters/wsEvents.ts`).

## Recommended startup sequence (legacy playground WS bootstrap)

When a client connects:

1. Send `person_updated` for all known people.
2. Send `flashback_created` for all known flashbacks.
3. Send `session_started` with `active_flashback_id`.
4. Optionally send `referenced_flashbacks` for the active flashback.

This ordering ensures the UI can render the PeopleArc and scene immediately.

## Updates

- **Progressive refinement**: when an image improves (sketch → draft → final) send `flashback_updated` with the new `image_state` and `image_url`.
- **References**: whenever your backend recomputes semantic references for the active flashback, send `referenced_flashbacks`.
- **Navigation**: to request that the UI focuses a particular flashback, send `navigate_request`.
- **Person merges**: if you merge identities, send `person_merged` with `target_person_id`, `merged_from`, and `changed_flashbacks`.

## Local dev

- `npm run dev:mock` starts a local mock server at `ws://localhost:8787` and runs Vite with `VITE_WS_URL` pointed at it.
