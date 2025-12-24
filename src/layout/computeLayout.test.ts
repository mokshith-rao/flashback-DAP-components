import { describe, expect, it } from 'vitest'

import { computeLayout } from '@/layout/computeLayout'
import type { Emotion } from '@/theme/theme'

describe('computeLayout', () => {
  it('is deterministic for the same input', () => {
    const emotions: Emotion[] = ['joy', 'calm', 'sad', 'angry', 'love']

    const nodes = Array.from({ length: 22 }, (_, i) => ({
      id: `fb_${String(i).padStart(2, '0')}`,
      importance: i === 0 ? 1 : Math.max(0, Math.min(1, (22 - i) / 22)),
      emotion: emotions[i % emotions.length],
      people: i % 4 === 0 ? ['p1'] : i % 4 === 1 ? ['p2'] : []
    }))

    const input = {
      nodes,
      activeId: 'fb_00',
      referencedIds: ['fb_01', 'fb_05', 'fb_08']
    }

    const a = computeLayout(input)
    const b = computeLayout(input)

    expect(a).toEqual(b)
  })

  it('places active and referenced nodes on expected rings', () => {
    const nodes = [
      { id: 'a', importance: 1, emotion: 'joy' as const, people: ['p1'] },
      { id: 'b', importance: 0.6, emotion: 'joy' as const, people: ['p1'] },
      { id: 'c', importance: 0.5, emotion: 'sad' as const, people: ['p2'] },
      { id: 'd', importance: 0.2, emotion: 'calm' as const, people: [] }
    ]

    const layout = computeLayout({ nodes, activeId: 'a', referencedIds: ['b', 'c'] })

    expect(layout.a.ring).toBe(0)
    expect(layout.a.clusterKey).toBe('active')

    expect(layout.b.ring).toBe(1)
    expect(layout.c.ring).toBe(1)

    expect(layout.d.ring).toBeGreaterThanOrEqual(2)
  })

  it('clusters nodes by emotion and shared people', () => {
    const nodes = [
      { id: 'a', importance: 0.9, emotion: 'joy' as const, people: ['p1'] },
      { id: 'b', importance: 0.7, emotion: 'joy' as const, people: ['p1'] },
      { id: 'c', importance: 0.7, emotion: 'joy' as const, people: ['p2'] },
      { id: 'd', importance: 0.7, emotion: 'sad' as const, people: ['p1'] }
    ]

    const layout = computeLayout({ nodes })

    expect(layout.a.clusterKey).toBe(layout.b.clusterKey)
    expect(layout.a.clusterKey.startsWith('joy')).toBe(true)
    expect(layout.d.clusterKey.startsWith('sad')).toBe(true)
  })

  it('never outputs NaN coordinates', () => {
    const nodes = Array.from({ length: 30 }, (_, i) => ({
      id: `fb_${i}`,
      importance: 0.5,
      emotion: 'calm' as const,
      people: i % 3 === 0 ? ['p1'] : []
    }))

    const layout = computeLayout({ nodes, activeId: 'fb_0' })

    for (const v of Object.values(layout)) {
      expect(Number.isFinite(v.x)).toBe(true)
      expect(Number.isFinite(v.y)).toBe(true)
      expect(Number.isFinite(v.z)).toBe(true)
      expect(Number.isFinite(v.scale)).toBe(true)
      expect(Number.isFinite(v.rotation)).toBe(true)
    }
  })
})
