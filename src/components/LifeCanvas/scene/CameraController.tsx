import gsap from 'gsap'
import { useEffect, useMemo, useRef } from 'react'
import { PerspectiveCamera, Vector3 } from 'three'

import { useFrame, useThree } from '@react-three/fiber'

import { useLifeCanvasStore } from '../../../store/lifeCanvasStore'

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v))
}

 function computePlanarSide(from: Vector3, to: Vector3) {
   const dx = from.x - to.x
   const dy = from.y - to.y

   const len = Math.sqrt(dx * dx + dy * dy)
   if (len < 1e-6) return new Vector3(1, 0, 0)

   const nx = dx / len
   const ny = dy / len

   return new Vector3(-ny, nx, 0)
 }

 function smoothstep01(t: number) {
   const x = clamp(t, 0, 1)
   return x * x * (3 - 2 * x)
 }

 function evalQuadraticBezier(out: Vector3, a: Vector3, b: Vector3, c: Vector3, t01: number) {
   const t = clamp(t01, 0, 1)
   const it = 1 - t
   out.set(
     it * it * a.x + 2 * it * t * b.x + t * t * c.x,
     it * it * a.y + 2 * it * t * b.y + t * t * c.y,
     it * it * a.z + 2 * it * t * b.z + t * t * c.z
   )
 }

type Bounds2D = {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

type LayoutLike = {
  x: number
  y: number
  scale?: number
  clusterKey?: string
}

function computeWorldBounds(layoutById: Record<string, LayoutLike>, isBrowseMode: boolean, isMobile: boolean): Bounds2D | null {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity

  for (const k of Object.keys(layoutById)) {
    const l = layoutById[k]
    if (!l) continue

    const isBrowseLayout = l.clusterKey === 'browse'
    if (isBrowseMode ? !isBrowseLayout : isBrowseLayout) continue

    const scale = l.scale ?? 1
    const r = 0.9 + scale * 0.75

    minX = Math.min(minX, l.x - r)
    maxX = Math.max(maxX, l.x + r)
    minY = Math.min(minY, l.y - r)
    maxY = Math.max(maxY, l.y + r)
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minY) || !Number.isFinite(maxY)) return null

  const w = Math.max(0.0001, maxX - minX)
  const h = Math.max(0.0001, maxY - minY)
  const diag = Math.sqrt(w * w + h * h)
  const padding = isMobile ? clamp(diag * 0.11, 2, 8) : clamp(diag * 0.15, 3, 12)

  return {
    minX: minX - padding,
    maxX: maxX + padding,
    minY: minY - padding,
    maxY: maxY + padding
  }
}

function clampVecToBounds(v: Vector3, b: Bounds2D) {
  v.x = clamp(v.x, b.minX, b.maxX)
  v.y = clamp(v.y, b.minY, b.maxY)
}

function rubberBand(v: number, min: number, max: number) {
  if (v < min) {
    const d = min - v
    return min - (d * 0.35) / (1 + d * 0.15)
  }
  if (v > max) {
    const d = v - max
    return max + (d * 0.35) / (1 + d * 0.15)
  }
  return v
}

function rubberBandVecToBounds(v: Vector3, b: Bounds2D) {
  v.x = rubberBand(v.x, b.minX, b.maxX)
  v.y = rubberBand(v.y, b.minY, b.maxY)
}

function computeDistanceForRadius(radius: number, fovDeg: number) {
  const fov = (fovDeg * Math.PI) / 180
  const half = fov / 2
  return radius / Math.tan(half)
}

export function CameraController() {
  const { camera, gl } = useThree()

  const cameraFov = (camera as PerspectiveCamera).fov ?? 45
  const baseFovRef = useRef<number>(cameraFov)

  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const isMobile = useLifeCanvasStore((s) => s.ui.isMobile)
  const isBrowseMode = useLifeCanvasStore((s) => s.session === null)
  const focusFlashbackId = useLifeCanvasStore((s) => s.ui.focusRequest?.flashback_id)
  const focusNonce = useLifeCanvasStore((s) => s.ui.focusRequest?.nonce)
  const focusReason = useLifeCanvasStore((s) => s.ui.focusRequest?.reason)
  const reframeFlashbackIds = useLifeCanvasStore((s) => s.ui.softReframeRequest?.flashback_ids)
  const reframeNonce = useLifeCanvasStore((s) => s.ui.softReframeRequest?.nonce)
  const reframeReason = useLifeCanvasStore((s) => s.ui.softReframeRequest?.reason)
  const layoutById = useLifeCanvasStore((s) => s.layoutById)
  const logDebug = useLifeCanvasStore((s) => s.logDebug)

  const target = useRef(new Vector3(0, 0, 0))
  const idleBase = useRef(new Vector3(0, 0, 12))
  const activeTween = useRef<gsap.core.Animation | null>(null)
  const cameraTween = useRef<gsap.core.Animation | null>(null)

  const targetPlaneZ = 0

  const handledFocus = useRef<{ nonce: number; hadLayout: boolean } | null>(null)
  const handledReframe = useRef<number | null>(null)
  const lastFocusAt = useRef<number>(0)
  const lastFocusReason = useRef<'focus' | 'navigate'>('focus')

  const minDistance = useRef(2.75)
  const maxDistance = useRef(160)
  const desiredDistance = useRef<number | null>(null)
  const userInputAt = useRef(0)

  const pointers = useRef(new Map<number, { x: number; y: number; type: string }>())
  const pinch = useRef({ active: false, startDist: 0, startDistance: 0 })

  const isPanning = useRef(false)
  const panPointerId = useRef<number | null>(null)
  const panStartClient = useRef({ x: 0, y: 0 })
  const panNowClient = useRef({ x: 0, y: 0 })
  const panStartCamera = useRef(new Vector3())
  const panStartTarget = useRef(new Vector3())
  const panDesiredTarget = useRef(new Vector3())
  const panStarted = useRef(false)
  const panRect = useRef({ w: 1, h: 1 })
  const panWorld = useRef({ w: 1, h: 1 })

  const baseEase = useMemo(() => (reducedMotion ? 'none' : 'power3.out'), [reducedMotion])

  const worldBounds = useMemo(() => {
    return computeWorldBounds(layoutById, isBrowseMode, isMobile)
  }, [isBrowseMode, isMobile, layoutById])

  useEffect(() => {
    if (!isBrowseMode) return

    activeTween.current?.kill()
    cameraTween.current?.kill()

    isPanning.current = false
    panPointerId.current = null
    panStarted.current = false

    pointers.current.clear()
    pinch.current.active = false

    target.current.set(0, 0, targetPlaneZ)
    desiredDistance.current = 12
    camera.position.set(0, 0, targetPlaneZ + 12)
    idleBase.current.copy(camera.position)
  }, [camera.position, isBrowseMode])

  useEffect(() => {
    idleBase.current.copy(camera.position)

    target.current.z = targetPlaneZ

    if (desiredDistance.current === null) {
      desiredDistance.current = Math.max(0.1, Math.abs(camera.position.z - target.current.z))
    }

    return () => {
      activeTween.current?.kill()
      cameraTween.current?.kill()
    }
  }, [camera.position])

  useEffect(() => {
    const canvas = gl.domElement

    const onWheel = (event: WheelEvent) => {
      if (isBrowseMode) return
      if (isPanning.current) return
      if (desiredDistance.current === null) {
        desiredDistance.current = Math.max(0.1, Math.abs(camera.position.z - target.current.z))
      }

      const cur = desiredDistance.current
      const delta = event.deltaY

      if (Math.abs(delta) < 0.01) return
      event.preventDefault()

      activeTween.current?.kill()
      cameraTween.current?.kill()

      const zoomFactor = Math.exp(delta * 0.0012)
      desiredDistance.current = clamp(cur * zoomFactor, minDistance.current, maxDistance.current)
      userInputAt.current = Date.now()
      idleBase.current.copy(camera.position)
    }

    canvas.addEventListener('wheel', onWheel, { passive: false })

    return () => {
      canvas.removeEventListener('wheel', onWheel)
    }
  }, [camera, gl, isBrowseMode])

  useEffect(() => {
    const canvas = gl.domElement

    const prevTouchAction = canvas.style.touchAction
    if (isBrowseMode) {
      canvas.style.touchAction = 'none'
    }

    const updateRect = () => {
      const rect = canvas.getBoundingClientRect()
      panRect.current.w = Math.max(1, rect.width)
      panRect.current.h = Math.max(1, rect.height)

      const cam = camera as PerspectiveCamera
      const aspect = panRect.current.w / panRect.current.h
      const fovRad = (cam.fov * Math.PI) / 180
      const planeZ = panStartTarget.current.z
      const d = Math.abs(panStartCamera.current.z - planeZ)
      const worldH = 2 * d * Math.tan(fovRad / 2)
      const worldW = worldH * aspect
      panWorld.current.w = worldW
      panWorld.current.h = worldH
    }

    const pinchDistance = () => {
      const it = pointers.current.values()
      const a = it.next().value as { x: number; y: number; type: string } | undefined
      const b = it.next().value as { x: number; y: number; type: string } | undefined
      if (!a || !b) return 0
      const dx = a.x - b.x
      const dy = a.y - b.y
      return Math.sqrt(dx * dx + dy * dy)
    }

    const onPointerDown = (event: PointerEvent) => {
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType })

      const isTouch = event.pointerType === 'touch'
      const canStartPan =
        isBrowseMode &&
        (!isTouch ? event.button === 0 : pointers.current.size === 1)

      if (isBrowseMode && canStartPan) {
        activeTween.current?.kill()
        cameraTween.current?.kill()
      }

      if (!isBrowseMode && isTouch && pointers.current.size >= 2) {
        activeTween.current?.kill()
        cameraTween.current?.kill()
        pinch.current.active = true
        pinch.current.startDist = pinchDistance()
        pinch.current.startDistance = desiredDistance.current ?? Math.max(0.1, Math.abs(camera.position.z - target.current.z))
        desiredDistance.current = pinch.current.startDistance

        panPointerId.current = null
        isPanning.current = false
        panStarted.current = false

        try {
          canvas.setPointerCapture(event.pointerId)
        } catch {
          // noop
        }
        return
      }

      if (!canStartPan) {
        try {
          canvas.setPointerCapture(event.pointerId)
        } catch {
          // noop
        }
        return
      }

      panPointerId.current = event.pointerId
      panStartClient.current.x = event.clientX
      panStartClient.current.y = event.clientY
      panNowClient.current.x = event.clientX
      panNowClient.current.y = event.clientY
      panStartCamera.current.copy(camera.position)
      panStartTarget.current.copy(target.current)
      panStarted.current = false
      isPanning.current = true

      updateRect()

      try {
        canvas.setPointerCapture(event.pointerId)
      } catch {
        // noop
      }
    }

    const onPointerMove = (event: PointerEvent) => {
      if (isBrowseMode && event.pointerType === 'touch' && isPanning.current) {
        event.preventDefault()
      }
      const existing = pointers.current.get(event.pointerId)
      if (existing) {
        existing.x = event.clientX
        existing.y = event.clientY
      }

      if (pinch.current.active && pointers.current.size >= 2) {
        if (desiredDistance.current === null) {
          desiredDistance.current = Math.max(0.1, Math.abs(camera.position.z - target.current.z))
        }

        const d0 = Math.max(1, pinch.current.startDist)
        const d1 = Math.max(1, pinchDistance())
        const scale = d0 / d1
        desiredDistance.current = clamp(pinch.current.startDistance * scale, minDistance.current, maxDistance.current)
        userInputAt.current = Date.now()
        return
      }

      if (!isPanning.current) return
      if (panPointerId.current === null || event.pointerId !== panPointerId.current) return

      panNowClient.current.x = event.clientX
      panNowClient.current.y = event.clientY

      const dx = panNowClient.current.x - panStartClient.current.x
      const dy = panNowClient.current.y - panStartClient.current.y

      const dragDistSq = dx * dx + dy * dy
      if (!panStarted.current) {
        if (dragDistSq < 16) return
        panStarted.current = true
        activeTween.current?.kill()
        cameraTween.current?.kill()
        userInputAt.current = Date.now()

        panStartClient.current.x = event.clientX
        panStartClient.current.y = event.clientY
        panNowClient.current.x = event.clientX
        panNowClient.current.y = event.clientY
        panStartCamera.current.copy(camera.position)
        panStartTarget.current.copy(target.current)
        updateRect()
        logDebug('browse_pan_start')
      }
    }

    const onPointerUp = (event: PointerEvent) => {
      pointers.current.delete(event.pointerId)

      if (pinch.current.active) {
        if (pointers.current.size < 2) {
          pinch.current.active = false
        }
      }

      if (panPointerId.current === null || event.pointerId !== panPointerId.current) return

      if (panStarted.current) {
        const dx = event.clientX - panStartClient.current.x
        const dy = event.clientY - panStartClient.current.y
        logDebug('browse_pan_end', { dx, dy })
      }

      try {
        canvas.releasePointerCapture(event.pointerId)
      } catch {
        // noop
      }

      panPointerId.current = null
      isPanning.current = false
      panStarted.current = false
      idleBase.current.copy(camera.position)

      if (isBrowseMode && worldBounds) {
        const inside = new Vector3(target.current.x, target.current.y, targetPlaneZ)
        clampVecToBounds(inside, worldBounds)

        const dx = inside.x - target.current.x
        const dy = inside.y - target.current.y

        if (Math.abs(dx) > 0.0001 || Math.abs(dy) > 0.0001) {
          activeTween.current?.kill()
          cameraTween.current?.kill()

          const offsetX = camera.position.x - target.current.x
          const offsetY = camera.position.y - target.current.y

          if (reducedMotion) {
            target.current.x = inside.x
            target.current.y = inside.y
            camera.position.x = inside.x + offsetX
            camera.position.y = inside.y + offsetY
            idleBase.current.copy(camera.position)
          } else {
            cameraTween.current = gsap.to(camera.position, {
              x: inside.x + offsetX,
              y: inside.y + offsetY,
              duration: 0.75,
              ease: 'elastic.out(1, 0.35)',
              onComplete: () => {
                idleBase.current.copy(camera.position)
              }
            })

            activeTween.current = gsap.to(target.current, {
              x: inside.x,
              y: inside.y,
              duration: 0.75,
              ease: 'elastic.out(1, 0.35)'
            })
          }
        }
      }
    }

    const onPointerCancel = (event: PointerEvent) => {
      pointers.current.delete(event.pointerId)

      if (pinch.current.active) {
        if (pointers.current.size < 2) {
          pinch.current.active = false
        }
      }

      if (panPointerId.current === null || event.pointerId !== panPointerId.current) return
      panPointerId.current = null
      isPanning.current = false
      panStarted.current = false
    }

    canvas.addEventListener('pointerdown', onPointerDown, { passive: false })
    canvas.addEventListener('pointermove', onPointerMove, { passive: false })
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerCancel)

    return () => {
      canvas.style.touchAction = prevTouchAction

      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerCancel)

      panPointerId.current = null
      isPanning.current = false
      panStarted.current = false

      pointers.current.clear()
      pinch.current.active = false
    }
  }, [camera, gl, isBrowseMode, logDebug])

  useEffect(() => {
    if (!focusFlashbackId || focusNonce === undefined) return

    const layout = layoutById[focusFlashbackId]
    if (!layout) return

    const isBrowseLayout = layout.clusterKey === 'browse'
    if (isBrowseMode ? !isBrowseLayout : isBrowseLayout) return

    const hadLayout = true
    const prev = handledFocus.current

    if (prev && prev.nonce === focusNonce && (prev.hadLayout || !hadLayout)) return
    handledFocus.current = { nonce: focusNonce, hadLayout }
    const center = new Vector3(layout.x, layout.y, targetPlaneZ)
    if (worldBounds) {
      clampVecToBounds(center, worldBounds)
    }

    const scale = layout.scale ?? 1
    const distance = 7.5 - Math.min(1.4, Math.max(0, scale - 0.8)) * 1.8

    const dest = new Vector3(center.x, center.y, targetPlaneZ + distance)

    desiredDistance.current = Math.max(minDistance.current, distance)

    activeTween.current?.kill()
    cameraTween.current?.kill()

    panPointerId.current = null
    isPanning.current = false
    panStarted.current = false
    pointers.current.clear()
    pinch.current.active = false

    lastFocusAt.current = Date.now()
    lastFocusReason.current = focusReason ?? 'focus'

    logDebug('camera_focus_start', { flashback_id: focusFlashbackId, reason: focusReason ?? 'focus' })

    if (reducedMotion) {
      camera.position.copy(dest)
      target.current.copy(center)
      idleBase.current.copy(dest)
      logDebug('camera_focus_end', { flashback_id: focusFlashbackId, reducedMotion: true })
      return
    }

    const startCam = camera.position.clone()
    const startTarget = target.current.clone()
    const tmpCam = new Vector3()

    const cam = camera as PerspectiveCamera
    const baseFov = baseFovRef.current

    const side = computePlanarSide(startCam, center)

    const sideMag = isMobile ? clamp(distance * 0.11, 0.55, 1.25) : clamp(distance * 0.28, 1.6, 5.25)
    const pullback = isMobile ? clamp(distance * 0.22, 1.15, 2.25) : clamp(distance * 0.55, 4.25, 10.5)
    const duration = isMobile ? 1.15 : 1.85
    const ease = isMobile ? 'sine.inOut' : 'sine.inOut'

    const fovKick = isMobile ? 0 : clamp(distance * 0.22, 2.2, 5.0)

    const mid = new Vector3(
      (startCam.x + dest.x) * 0.5 + side.x * sideMag,
      (startCam.y + dest.y) * 0.5 + side.y * sideMag,
      Math.max(startCam.z, dest.z) + pullback
    )

    const arc = { t: 0 }

    const finalize = () => {
      cam.fov = baseFov
      cam.updateProjectionMatrix()
    }

    cameraTween.current = gsap.to(arc, {
      t: 1,
      duration,
      ease,
      onUpdate: () => {
        evalQuadraticBezier(tmpCam, startCam, mid, dest, arc.t)
        camera.position.copy(tmpCam)

        if (fovKick > 0) {
          const s = Math.sin(Math.PI * arc.t)
          cam.fov = baseFov - fovKick * s
          cam.updateProjectionMatrix()
        }

        const tt = smoothstep01(arc.t)
        target.current.set(
          startTarget.x + (center.x - startTarget.x) * tt,
          startTarget.y + (center.y - startTarget.y) * tt,
          targetPlaneZ
        )
      },
      onInterrupt: () => {
        finalize()
      },
      onComplete: () => {
        finalize()
        desiredDistance.current = Math.max(0.1, Math.abs(camera.position.z - target.current.z))
        idleBase.current.copy(camera.position)
        logDebug('camera_focus_end', { flashback_id: focusFlashbackId })
      }
    })

    activeTween.current = null
  }, [baseEase, camera.position, focusFlashbackId, focusNonce, focusReason, isBrowseMode, isMobile, layoutById, logDebug, reducedMotion, worldBounds])

  useEffect(() => {
    if (!reframeFlashbackIds || reframeFlashbackIds.length === 0 || reframeNonce === undefined) return
    if (isBrowseMode) return

    if (handledReframe.current === reframeNonce) return
    handledReframe.current = reframeNonce

    if (reframeReason !== 'all') {
      const recentMs = Date.now() - lastFocusAt.current
      if (lastFocusReason.current === 'navigate' && recentMs < 900) {
        logDebug('camera_reframe_skip_recent_navigate', { recentMs, flashback_ids: reframeFlashbackIds })
        return
      }

      if (
        lastFocusReason.current === 'navigate' &&
        focusFlashbackId &&
        !reframeFlashbackIds.includes(focusFlashbackId)
      ) {
        logDebug('camera_reframe_skip_not_includes_focus', {
          focus_flashback_id: focusFlashbackId,
          flashback_ids: reframeFlashbackIds
        })
        return
      }
    }

    const pts = reframeFlashbackIds
      .map((id) => layoutById[id])
      .filter(Boolean)
      .map((l) => new Vector3(l!.x, l!.y, targetPlaneZ))

    if (pts.length === 0) return

    const center = pts.reduce((acc, p) => acc.add(p), new Vector3()).multiplyScalar(1 / pts.length)
    if (worldBounds) {
      clampVecToBounds(center, worldBounds)
    }

    let radius = 0.5
    for (const p of pts) {
      radius = Math.max(radius, p.distanceTo(center))
    }

    radius = radius + 1.2

    const dist = computeDistanceForRadius(radius, cameraFov) * 0.9
    const dest = new Vector3(center.x, center.y, targetPlaneZ + dist)

    desiredDistance.current = clamp(dist, minDistance.current, maxDistance.current)

    activeTween.current?.kill()
    cameraTween.current?.kill()

    logDebug('camera_reframe_start', { flashback_ids: reframeFlashbackIds, reason: reframeReason })

    if (reducedMotion) {
      camera.position.copy(dest)
      target.current.set(center.x, center.y, targetPlaneZ)
      idleBase.current.copy(dest)
      logDebug('camera_reframe_end', { reducedMotion: true })
      return
    }

    const startCam = camera.position.clone()
    const startTarget = target.current.clone()
    const tmpCam = new Vector3()

    const cam = camera as PerspectiveCamera
    const baseFov = baseFovRef.current

    const side = computePlanarSide(startCam, center)

    const dz = Math.max(0.001, dest.z - targetPlaneZ)
    const sideMag = isMobile ? clamp(dz * 0.075, 0.35, 0.9) : clamp(dz * 0.18, 1.25, 4.0)
    const pullback = isMobile ? clamp(dz * 0.16, 1.0, 2.05) : clamp(dz * 0.42, 3.15, 9.0)
    const duration = isMobile ? 1.2 : 2.0
    const ease = isMobile ? 'sine.inOut' : 'sine.inOut'

    const fovKick = isMobile ? 0 : clamp(dz * 0.2, 1.8, 4.25)

    const mid = new Vector3(
      (startCam.x + dest.x) * 0.5 + side.x * sideMag,
      (startCam.y + dest.y) * 0.5 + side.y * sideMag,
      Math.max(startCam.z, dest.z) + pullback
    )

    const arc = { t: 0 }

    const finalize = () => {
      cam.fov = baseFov
      cam.updateProjectionMatrix()
    }

    cameraTween.current = gsap.to(arc, {
      t: 1,
      duration,
      ease,
      onUpdate: () => {
        evalQuadraticBezier(tmpCam, startCam, mid, dest, arc.t)
        camera.position.copy(tmpCam)

        if (fovKick > 0) {
          const s = Math.sin(Math.PI * arc.t)
          cam.fov = baseFov - fovKick * s
          cam.updateProjectionMatrix()
        }

        const tt = smoothstep01(arc.t)
        target.current.set(
          startTarget.x + (center.x - startTarget.x) * tt,
          startTarget.y + (center.y - startTarget.y) * tt,
          targetPlaneZ
        )
      },
      onInterrupt: () => {
        finalize()
      },
      onComplete: () => {
        finalize()
        desiredDistance.current = Math.max(0.1, Math.abs(camera.position.z - target.current.z))
        idleBase.current.copy(camera.position)
        logDebug('camera_reframe_end')
      }
    })

    activeTween.current = null
  }, [
    baseEase,
    camera.position,
    cameraFov,
    focusFlashbackId,
    isBrowseMode,
    isMobile,
    layoutById,
    logDebug,
    reducedMotion,
    reframeNonce,
    reframeReason,
    reframeFlashbackIds,
    worldBounds
  ])

  useFrame((state, delta) => {
    if (isBrowseMode && isPanning.current && panStarted.current) {
      const dx = panNowClient.current.x - panStartClient.current.x
      const dy = panNowClient.current.y - panStartClient.current.y

      const wx = (-dx / panRect.current.w) * panWorld.current.w
      const wy = (dy / panRect.current.h) * panWorld.current.h

      const desiredTarget = panDesiredTarget.current
      desiredTarget.set(panStartTarget.current.x + wx, panStartTarget.current.y + wy, targetPlaneZ)
      if (worldBounds) {
        rubberBandVecToBounds(desiredTarget, worldBounds)
      }

      const offsetX = panStartCamera.current.x - panStartTarget.current.x
      const offsetY = panStartCamera.current.y - panStartTarget.current.y

      camera.position.set(desiredTarget.x + offsetX, desiredTarget.y + offsetY, panStartCamera.current.z)
      target.current.copy(desiredTarget)
      idleBase.current.copy(camera.position)
    }

    if (isBrowseMode && !cameraTween.current?.isActive() && !activeTween.current?.isActive()) {
      desiredDistance.current = Math.max(0.1, Math.abs(camera.position.z - target.current.z))
    }

    if (!cameraTween.current?.isActive() && !activeTween.current?.isActive() && desiredDistance.current !== null) {
      const desiredZ = targetPlaneZ + desiredDistance.current
      const zDelta = desiredZ - camera.position.z
      if (Math.abs(zDelta) > 0.0005) {
        const k = reducedMotion ? 999 : 16
        const alpha = 1 - Math.exp(-k * delta)
        camera.position.z = camera.position.z + zDelta * alpha
        idleBase.current.copy(camera.position)
      }
    }

    if (
      !isBrowseMode &&
      !reducedMotion &&
      !isPanning.current &&
      !cameraTween.current?.isActive() &&
      !activeTween.current?.isActive()
    ) {
      const cam = camera as PerspectiveCamera
      const baseFov = baseFovRef.current
      if (Math.abs(cam.fov - baseFov) > 0.001) {
        cam.fov = baseFov
        cam.updateProjectionMatrix()
      }

      const now = Date.now()
      if (now - userInputAt.current < 6000) {
        camera.up.set(0, 1, 0)
        camera.lookAt(target.current)
        camera.rotation.z = 0
        return
      }

      const t = state.clock.getElapsedTime()
      camera.position.x = idleBase.current.x + Math.sin(t * 0.12) * 0.16
      camera.position.y = idleBase.current.y + Math.cos(t * 0.1) * 0.11
      camera.position.z = idleBase.current.z
    }

    camera.up.set(0, 1, 0)
    camera.lookAt(target.current)
    camera.rotation.z = 0
  })

  return null
}
