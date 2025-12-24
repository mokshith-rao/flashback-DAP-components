import gsap from 'gsap'
import { useEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Texture
} from 'three'

import { useFrame } from '@react-three/fiber'

import { acquireTexture, releaseTexture } from '@/components/LifeCanvas/scene/textureCache'
import type { NodeLayout } from '@/layout/layoutTypes'
import { useLifeCanvasStore } from '@/store/lifeCanvasStore'
import type { FlashbackEntity } from '@/types/domain'
import { emotionGlow } from '@/theme/theme'

export type FlashbackNodeProps = {
  flashback: FlashbackEntity
  layout?: NodeLayout
  isActive: boolean
  isReferenced: boolean
  isHighlighted: boolean
  onSelect: () => void
  onNavigate?: () => void
}

type MaterialSlot = {
  mat: MeshBasicMaterial | null
  url: string | null
  tex: Texture | null
}

function applyCoverToSquare(tex: Texture) {
  const img = tex.image as unknown as { width?: number; height?: number } | undefined
  const w = img?.width
  const h = img?.height
  if (!w || !h) return

  const aspect = w / h
  if (aspect > 1) {
    const rx = 1 / aspect
    tex.repeat.set(rx, 1)
    tex.offset.set((1 - rx) / 2, 0)
  } else {
    const ry = aspect
    tex.repeat.set(1, ry)
    tex.offset.set(0, (1 - ry) / 2)
  }

  tex.needsUpdate = true
}

function getStateTone(image_state: FlashbackEntity['image_state']) {
  if (image_state === 'sketch') return 0.9
  if (image_state === 'draft') return 0.96
  return 1
}

export function FlashbackNode({
  flashback,
  layout,
  isActive,
  isReferenced,
  isHighlighted,
  onSelect,
  onNavigate
}: FlashbackNodeProps) {
  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const logDebug = useLifeCanvasStore((s) => s.logDebug)

  const groupRef = useRef<Group>(null)
  const frontMeshRef = useRef<Mesh>(null)
  const backMeshRef = useRef<Mesh>(null)
  const haloMatRef = useRef<MeshBasicMaterial>(null)

  const slotA = useRef<MaterialSlot>({ mat: null, url: null, tex: null })
  const slotB = useRef<MaterialSlot>({ mat: null, url: null, tex: null })
  const frontSlot = useRef<'a' | 'b'>('a')
  const crossfadeTween = useRef<gsap.core.Tween | null>(null)

  const clickTimeoutRef = useRef<number | null>(null)
  const clickCountRef = useRef(0)

  const tone = getStateTone(flashback.image_state)

  const glowColor = useMemo(() => new Color(emotionGlow[flashback.emotion]), [flashback.emotion])

  useEffect(() => {
    const frontMesh = frontMeshRef.current
    const backMesh = backMeshRef.current
    if (!frontMesh || !backMesh) return

    const a = slotA.current
    const b = slotB.current

    const frontMat = new MeshBasicMaterial({
      color: new Color(tone, tone, tone),
      transparent: true,
      opacity: 1,
      side: DoubleSide,
      fog: false,
      toneMapped: false
    })

    const backMat = new MeshBasicMaterial({
      color: new Color(tone, tone, tone),
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      fog: false,
      toneMapped: false
    })

    frontMesh.material = frontMat
    backMesh.material = backMat

    slotA.current.mat = frontMat
    slotB.current.mat = backMat

    return () => {
      crossfadeTween.current?.kill()

      if (clickTimeoutRef.current) {
        window.clearTimeout(clickTimeoutRef.current)
        clickTimeoutRef.current = null
      }

      const urls = [a.url, b.url].filter(Boolean) as string[]
      for (const url of urls) releaseTexture(url)

      try {
        frontMat.dispose()
      } catch {
        // noop
      }
      try {
        backMat.dispose()
      } catch {
        // noop
      }
    }
  }, [tone])

  const handleNodeClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation()

    clickCountRef.current += 1
    const id = flashback.flashback_id

    if (clickCountRef.current === 1) {
      clickTimeoutRef.current = window.setTimeout(() => {
        clickTimeoutRef.current = null
        clickCountRef.current = 0
        logDebug('node_click', { flashback_id: id })
        onSelect()
      }, 220)
      return
    }

    if (clickTimeoutRef.current) {
      window.clearTimeout(clickTimeoutRef.current)
      clickTimeoutRef.current = null
    }

    clickCountRef.current = 0
    logDebug('node_double_click', { flashback_id: id })
    onNavigate?.()
  }

  useEffect(() => {
    const a = slotA.current.mat
    const b = slotB.current.mat
    if (!a || !b) return

    const t = getStateTone(flashback.image_state)
    const c = new Color(t, t, t)

    a.color.copy(c)
    b.color.copy(c)

    const glow = glowColor

    if (haloMatRef.current) {
      haloMatRef.current.color.copy(glow)
      const base = 0.12 + flashback.importance * 0.14
      const boost = (isActive ? 0.18 : 0) + (isHighlighted ? 0.1 : 0) + (isReferenced ? 0.06 : 0)
      haloMatRef.current.opacity = Math.min(0.46, base + boost)
    }
  }, [flashback.emotion, flashback.image_state, flashback.importance, glowColor, isActive, isHighlighted, isReferenced])

  useEffect(() => {
    const url = flashback.image_url
    const frontKey = frontSlot.current
    const front = frontKey === 'a' ? slotA.current : slotB.current
    const back = frontKey === 'a' ? slotB.current : slotA.current

    if (front.url === url) return

    crossfadeTween.current?.kill()

    let cancelled = false

    const prevBackUrl = back.url
    if (prevBackUrl && prevBackUrl !== url) {
      releaseTexture(prevBackUrl)
      back.url = null
      back.tex = null
    }

    acquireTexture(url)
      .then((tex) => {
        if (cancelled) {
          releaseTexture(url)
          return
        }

        if (!back.mat) {
          releaseTexture(url)
          return
        }

        applyCoverToSquare(tex)
        back.mat.map = tex
        back.mat.needsUpdate = true
        back.tex = tex
        back.url = url

        const runSwap = () => {
          const oldFrontUrl = front.url

          if (front.mat) front.mat.opacity = 0
          if (back.mat) back.mat.opacity = 1

          frontSlot.current = frontKey === 'a' ? 'b' : 'a'

          if (oldFrontUrl) {
            releaseTexture(oldFrontUrl)
          }

          front.url = null
          front.tex = null
        }

        if (reducedMotion) {
          runSwap()
          return
        }

        const frontMat = front.mat
        const backMat = back.mat
        if (!frontMat || !backMat) return

        backMat.opacity = 0

        const proxy = { t: 0 }
        crossfadeTween.current = gsap.to(proxy, {
          t: 1,
          duration: 0.85,
          ease: 'power2.out',
          onUpdate: () => {
            const tt = proxy.t
            backMat.opacity = tt
            frontMat.opacity = 1 - tt
          },
          onComplete: () => {
            runSwap()
          }
        })
      })
      .catch((err) => {
        console.error('[LifeCanvas] Texture load failed', err)
      })

    return () => {
      cancelled = true
    }
  }, [flashback.image_url, reducedMotion])

  useEffect(() => {
    const g = groupRef.current
    if (!g) return

    const l: NodeLayout =
      layout ??
      ({ x: 0, y: 0, z: 0, scale: 0.9, rotation: 0, clusterKey: 'fallback', ring: 2 } satisfies NodeLayout)

    if (reducedMotion) {
      g.position.set(l.x, l.y, l.z)
      g.scale.setScalar(l.scale)
      g.rotation.z = l.rotation
      return
    }

    gsap.to(g.position, {
      x: l.x,
      y: l.y,
      z: l.z,
      duration: 1.05,
      ease: 'power3.out'
    })

    gsap.to(g.scale, {
      x: l.scale,
      y: l.scale,
      z: l.scale,
      duration: 1.05,
      ease: 'power3.out'
    })

    gsap.to(g.rotation, {
      z: l.rotation,
      duration: 1.05,
      ease: 'power3.out'
    })
  }, [layout, reducedMotion])

  useFrame((state) => {
    const g = groupRef.current
    if (!g || reducedMotion) return

    const t = state.clock.getElapsedTime()
    const wobble = isActive ? 0.022 : isHighlighted ? 0.016 : 0.01
    g.rotation.x = Math.sin(t * 0.6 + flashback.flashback_id.length) * wobble
    g.rotation.y = Math.cos(t * 0.55 + flashback.flashback_id.length) * wobble
  })

  return (
    <group ref={groupRef}>
      <mesh position={[0, 0, -0.08]}>
        <ringGeometry args={[1.38, 1.58, 64]} />
        <meshBasicMaterial
          ref={haloMatRef}
          color={glowColor}
          transparent
          opacity={0.16}
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      <mesh
        ref={backMeshRef}
        onClick={handleNodeClick}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <circleGeometry args={[1.32, 54]} />
      </mesh>

      <mesh
        ref={frontMeshRef}
        onClick={handleNodeClick}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <circleGeometry args={[1.32, 54]} />
      </mesh>
    </group>
  )
}
