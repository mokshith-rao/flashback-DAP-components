import type { ChangeEvent } from 'react'

import { useLifeCanvasStore, type WorldPreset } from '@/store/lifeCanvasStore'

const worldPresets: Array<{ value: WorldPreset; label: string }> = [
  { value: 'default', label: 'Default' },
  { value: 'sunny', label: 'Sunny' },
  { value: 'rain', label: 'Rain' },
  { value: 'snow', label: 'Snow' },
  { value: 'wind', label: 'Wind' },
  { value: 'galaxy', label: 'Galaxy' }
]

export function DevPanel() {
  const open = useLifeCanvasStore((s) => s.ui.devPanelOpen)
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)
  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const session = useLifeCanvasStore((s) => s.session)
  const worldPreset = useLifeCanvasStore((s) => s.ui.worldPreset)
  const peripheralVision = useLifeCanvasStore((s) => s.ui.peripheralVision)

  const setOpen = useLifeCanvasStore((s) => s.setDevPanelOpen)
  const toggleDevSession = useLifeCanvasStore((s) => s.toggleDevSession)
  const setWorldPreset = useLifeCanvasStore((s) => s.setWorldPreset)
  const setPeripheralVisionEnabled = useLifeCanvasStore((s) => s.setPeripheralVisionEnabled)
  const setPeripheralVisionBlur = useLifeCanvasStore((s) => s.setPeripheralVisionBlur)
  const setPeripheralVisionTaper = useLifeCanvasStore((s) => s.setPeripheralVisionTaper)

  const onWorldPresetChange = (e: ChangeEvent<HTMLSelectElement>) => {
    setWorldPreset(e.target.value as WorldPreset)
  }

  const onBlurChange = (e: ChangeEvent<HTMLInputElement>) => {
    setPeripheralVisionBlur(Number.parseFloat(e.target.value))
  }

  const onTaperChange = (e: ChangeEvent<HTMLInputElement>) => {
    setPeripheralVisionTaper(Number.parseFloat(e.target.value))
  }

  return (
    <div className="pointer-events-none absolute bottom-3 right-3 z-40 flex justify-end">
      {!open ? (
        <button
          className="pointer-events-auto rounded-full border border-white/15 bg-[rgba(12,18,32,0.65)] px-3 py-2 text-xs font-semibold text-white/90 shadow-lg backdrop-blur-md"
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open dev panel"
        >
          Dev
        </button>
      ) : (
        <div className="pointer-events-auto w-[290px] rounded-xl border border-white/10 bg-[rgba(12,18,32,0.75)] p-3 text-white shadow-xl backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold tracking-[0.2px] text-white/90">Dev Panel</div>
            <button
              className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-white/80 hover:bg-white/10"
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close dev panel"
            >
              Close
            </button>
          </div>

          <div className="mt-2 text-[11px] text-white/60">
            <div>Quality: {quality}</div>
            <div>Reduced motion: {reducedMotion ? 'on' : 'off'}</div>
          </div>

          <div className="mt-3 grid gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs text-white/85">Session</div>
              <button
                className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-white/85 hover:bg-white/10"
                type="button"
                onClick={toggleDevSession}
                aria-pressed={session !== null}
              >
                {session ? 'End (dev)' : 'Start (dev)'}
              </button>
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs text-white/85" htmlFor="dev-world">
                World preset
              </label>
              <select
                id="dev-world"
                className="w-full rounded-lg border border-white/10 bg-[rgba(6,10,20,0.7)] px-2.5 py-2 text-xs text-white/90 outline-none"
                value={worldPreset}
                onChange={onWorldPresetChange}
              >
                {worldPresets.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <div className="text-xs text-white/85">Peripheral vision</div>
                <button
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                    peripheralVision.enabled
                      ? 'border-white/20 bg-white/10 text-white/90'
                      : 'border-white/10 bg-white/5 text-white/75 hover:bg-white/10'
                  }`}
                  type="button"
                  onClick={() => setPeripheralVisionEnabled(!peripheralVision.enabled)}
                  aria-pressed={peripheralVision.enabled}
                >
                  {peripheralVision.enabled ? 'On' : 'Off'}
                </button>
              </div>

              <div className={peripheralVision.enabled ? 'grid gap-2' : 'grid gap-2 opacity-50 pointer-events-none'}>
                <div className="grid gap-1">
                  <div className="flex items-center justify-between text-[11px] text-white/70">
                    <div>Blur</div>
                    <div>{peripheralVision.blur.toFixed(2)}</div>
                  </div>
                  <input
                    className="w-full"
                    type="range"
                    min={0}
                    max={0.35}
                    step={0.01}
                    value={peripheralVision.blur}
                    onChange={onBlurChange}
                  />
                </div>

                <div className="grid gap-1">
                  <div className="flex items-center justify-between text-[11px] text-white/70">
                    <div>Taper</div>
                    <div>{peripheralVision.taper.toFixed(2)}</div>
                  </div>
                  <input
                    className="w-full"
                    type="range"
                    min={0.05}
                    max={1.2}
                    step={0.01}
                    value={peripheralVision.taper}
                    onChange={onTaperChange}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
