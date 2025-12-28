import { useMemo, useState } from 'react'

import { useLifeCanvasStore } from '../../store/lifeCanvasStore'

export function PeopleArc() {
  const peopleById = useLifeCanvasStore((s) => s.peopleById)
  const flashbacksById = useLifeCanvasStore((s) => s.flashbacksById)
  const highlightedPersonId = useLifeCanvasStore((s) => s.ui.highlightedPersonId)
  const setHighlightedPersonId = useLifeCanvasStore((s) => s.setHighlightedPersonId)

  const [collapsed, setCollapsed] = useState(false)

  const entries = useMemo(() => {
    const counts = new Map<string, number>()
    for (const fb of Object.values(flashbacksById)) {
      for (const pid of fb.people) counts.set(pid, (counts.get(pid) ?? 0) + 1)
    }

    return Object.entries(peopleById)
      .map(([person_id, p]) => ({
        person_id,
        name: p.name ?? person_id,
        avatar_url: p.avatar_url,
        count: counts.get(person_id) ?? 0
      }))
      .filter((p) => p.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 12)
  }, [flashbacksById, peopleById])

  if (entries.length === 0) return null

  return (
    <div className="pointer-events-none absolute left-3 right-3 top-3 z-20 flex justify-center">
      <div
        className="pointer-events-auto flex w-full max-w-[980px] items-start gap-2.5 justify-between sm:justify-start"
        role="navigation"
        aria-label="People"
      >
        <button
          className="cursor-pointer rounded-full border border-white/20 bg-white/5 px-3 py-2 text-xs text-white/90"
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? 'Expand people list' : 'Collapse people list'}
        >
          {collapsed ? 'People' : 'Hide'}
        </button>
        {!collapsed ? (
          <div className="flex max-w-[calc(100vw-140px)] items-center gap-2.5 overflow-x-auto rounded-full border border-white/10 bg-[rgba(12,18,32,0.55)] px-3 py-2.5 backdrop-blur-md sm:max-w-none">
            {entries.map((p) => {
              const active = highlightedPersonId === p.person_id
              return (
                <button
                  key={p.person_id}
                  className={`flex cursor-pointer items-center gap-2 rounded-full px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/20 ${
                    active ? 'bg-white/10' : 'hover:bg-white/5'
                  }`}
                  type="button"
                  onClick={() => setHighlightedPersonId(active ? null : p.person_id)}
                  aria-pressed={active}
                  aria-label={`${p.name} (${p.count})`}
                >
                  <div className="grid h-7 w-7 place-items-center overflow-hidden rounded-full border border-white/20 bg-white/10">
                    {p.avatar_url ? (
                      <img className="block h-full w-full object-cover" src={p.avatar_url} alt="" />
                    ) : (
                      <span className="text-xs font-semibold opacity-90">{p.name[0]}</span>
                    )}
                  </div>
                  <div className="flex flex-col leading-[1.05]">
                    <div className="max-w-[110px] truncate text-xs opacity-90">{p.name}</div>
                    <div className="text-[11px] opacity-70">{p.count}</div>
                  </div>
                </button>
              )
            })}
          </div>
        ) : null}
      </div>
    </div>
  )
}
