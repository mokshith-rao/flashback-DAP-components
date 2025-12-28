import { useLifeCanvasStore } from '../../store/lifeCanvasStore'

export function ConnectionBanner() {
  const status = useLifeCanvasStore((s) => s.connection.status)
  const detail = useLifeCanvasStore((s) => s.connection.detail)

  if (status === 'connected' || status === 'idle') return null

  const label =
    status === 'connecting'
      ? 'Connecting…'
      : status === 'disconnected'
        ? 'Disconnected'
        : status === 'error'
          ? 'Connection error'
          : 'Connecting…'

  return (
    <div
      className="pointer-events-none absolute left-0 right-0 top-3 z-30 flex justify-center"
      role="status"
      aria-live="polite"
    >
      <div className="pointer-events-none flex w-[calc(100vw-40px)] max-w-[760px] items-baseline gap-2.5 rounded-full border border-white/10 bg-[rgba(12,18,32,0.7)] px-3 py-2.5 backdrop-blur-md">
        <div className="text-[13px] font-semibold tracking-[0.2px]">{label}</div>
        {detail ? <div className="truncate text-xs opacity-80">{detail}</div> : null}
      </div>
    </div>
  )
}
