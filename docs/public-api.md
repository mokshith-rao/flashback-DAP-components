# Public API

The stable entrypoint is `src/index.ts`.

## `LifeCanvasRoot`

A ready-to-mount component that renders:

- `ConnectionBanner` (optional)
- `PeopleArc` (optional)
- `LifeCanvas`
- `DevPanel` (optional)

### Props

- `adapter?: LifeCanvasDataAdapter`
- `initialData?: LifeCanvasInitialData`
- `devWebsocket?: { enabled?: boolean; wsUrl: string; authToken?: string }`
- `showPeopleArc?: boolean`
- `showConnectionBanner?: boolean`
- `showDevPanel?: boolean`
- `className?: string`

## `LifeCanvasDataAdapter`

- `getInitialData(): Promise<{ flashbacks; people; session? }>`

`createFetchAdapter()` is provided for basic REST usage.
