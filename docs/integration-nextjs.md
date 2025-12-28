# Next.js integration (workspace / Option A)

This package is designed to live inside your main Next.js monorepo as a workspace package.

## Install (workspace)

1. Put this repo at `packages/lifecanvas`.
2. Ensure your monorepo package manager workspaces include `packages/*`.

## Next config

You should transpile the workspace package in Next:

- Add this package name to `transpilePackages` in `next.config.js`.

## Client-only usage

`@react-three/fiber` scenes are typically client-only.

Recommended:

- Render LifeCanvas via `dynamic(() => import(...), { ssr: false })`.

## Data integration

LifeCanvas does not hardcode API URLs. The host app provides a `LifeCanvasDataAdapter`.

Example using REST:

- flashbacks: `GET /flashbacks`
- people: `GET /people`
- session (optional): `GET /session`

You can use `createFetchAdapter()` or implement the adapter yourself.

## Dev websocket (optional)

WebSocket is intended for dev-only progressive image updates.

- Enabled only when `devWebsocket.enabled` is true AND there is an active session.
- Current default filtering accepts only `flashback_updated` for `session.active_flashback_id`.
