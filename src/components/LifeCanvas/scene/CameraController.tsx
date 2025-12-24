import gsap from 'gsap'
import { useEffect, useMemo, useRef } from 'react'
import { PerspectiveCamera, Vector3 } from 'three'

import { useFrame, useThree } from '@react-three/fiber'

import { useLifeCanvasStore } from '@/store/lifeCanvasStore'

function computeDistanceForRadius(radius: number, fovDeg: number) {
  const fov = (fovDeg * Math.PI) / 180
  const half = fov / 2
  return radius / Math.tan(half)
}

export function CameraController() {
  const { camera, gl } = useThree()

  const cameraFov = (camera as PerspectiveCamera).fov ?? 45

  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const isBrowseMode = useLifeCanvasStore((s) => s.session === null)
  const focusFlashbackId = useLifeCanvasStore((s) => s.ui.focusRequest?.flashback_id)
  const focusNonce = useLifeCanvasStore((s) => s.ui.focusRequest?.nonce)
  const focusReason = useLifeCanvasStore((s) => s.ui.focusRequest?.reason)
  const reframeFlashbackIds = useLifeCanvasStore((s) => s.ui.softReframeRequest?.flashback_ids)
  const reframeNonce = useLifeCanvasStore((s) => s.ui.softReframeRequest?.nonce)
  const layoutById = useLifeCanvasStore((s) => s.layoutById)
  const logDebug = useLifeCanvasStore((s) => s.logDebug)

  const target = useRef(new Vector3(0, 0, 0))
  const idleBase = useRef(new Vector3(0, 0, 12))
  const activeTween = useRef<gsap.core.Tween | null>(null)
  const cameraTween = useRef<gsap.core.Tween | null>(null)

  const handledFocus = useRef<{ nonce: number; hadLayout: boolean } | null>(null)
  const handledReframe = useRef<number | null>(null)
  const lastFocusAt = useRef<number>(0)
  const lastFocusReason = useRef<'focus' | 'navigate'>('focus')

  const isPanning = useRef(false)
  const panPointerId = useRef<number | null>(null)
  const panStartClient = useRef({ x: 0, y: 0 })
  const panNowClient = useRef({ x: 0, y: 0 })
  const panStartCamera = useRef(new Vector3())
  const panStartTarget = useRef(new Vector3())
  const panStarted = useRef(false)
  const panRect = useRef({ w: 1, h: 1 })
  const panWorld = useRef({ w: 1, h: 1 })

  const baseEase = useMemo(() => (reducedMotion ? 'none' : 'power3.out'), [reducedMotion])

  useEffect(() => {
    idleBase.current.copy(camera.position)

    return () => {
      activeTween.current?.kill()
      cameraTween.current?.kill()
    }
  }, [camera.position])

  useEffect(() => {
    if (!isBrowseMode) return

    const canvas = gl.domElement

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return

      panPointerId.current = event.pointerId
      panStartClient.current = { x: event.clientX, y: event.clientY }
      panNowClient.current = { x: event.clientX, y: event.clientY }
      panStartCamera.current.copy(camera.position)
      panStartTarget.current.copy(target.current)
      panStarted.current = false
      isPanning.current = true

      const rect = canvas.getBoundingClientRect()
      panRect.current = { w: Math.max(1, rect.width), h: Math.max(1, rect.height) }

      const cam = camera as PerspectiveCamera
      const aspect = panRect.current.w / panRect.current.h
      const fovRad = (cam.fov * Math.PI) / 180
      const planeZ = panStartTarget.current.z
      const d = Math.abs(panStartCamera.current.z - planeZ)
      const worldH = 2 * d * Math.tan(fovRad / 2)
      const worldW = worldH * aspect
      panWorld.current = { w: worldW, h: worldH }

      try {
        canvas.setPointerCapture(event.pointerId)
      } catch {
        // noop
      }
    }

    const onPointerMove = (event: PointerEvent) => {
      if (!isPanning.current) return
      if (panPointerId.current === null || event.pointerId !== panPointerId.current) return

      panNowClient.current = { x: event.clientX, y: event.clientY }

      const dx = panNowClient.current.x - panStartClient.current.x
      const dy = panNowClient.current.y - panStartClient.current.y

      const dragDistSq = dx * dx + dy * dy
      if (!panStarted.current) {
        if (dragDistSq < 16) return
        panStarted.current = true
        activeTween.current?.kill()
        cameraTween.current?.kill()
        logDebug('browse_pan_start')
      }
    }

    const onPointerUp = (event: PointerEvent) => {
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
    }

    const onPointerCancel = (event: PointerEvent) => {
      if (panPointerId.current === null || event.pointerId !== panPointerId.current) return
      panPointerId.current = null
      isPanning.current = false
      panStarted.current = false
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerCancel)

    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerCancel)

      panPointerId.current = null
      isPanning.current = false
      panStarted.current = false
    }
  }, [camera, gl, isBrowseMode])

  useEffect(() => {
    if (!focusFlashbackId || focusNonce === undefined) return

    const layout = layoutById[focusFlashbackId]
    const hadLayout = Boolean(layout)
    const prev = handledFocus.current

    if (prev && prev.nonce === focusNonce && (prev.hadLayout || !hadLayout)) return
    handledFocus.current = { nonce: focusNonce, hadLayout }
    const center = new Vector3(layout?.x ?? 0, layout?.y ?? 0, layout?.z ?? 0)

    const scale = layout?.scale ?? 1
    const distance = 7.5 - Math.min(1.4, Math.max(0, scale - 0.8)) * 1.8

    const dest = new Vector3(center.x, center.y, center.z + distance)

    activeTween.current?.kill()
    cameraTween.current?.kill()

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

    const proxy = {
      cx: target.current.x,
      cy: target.current.y,
      cz: target.current.z
    }

    cameraTween.current = gsap.to(camera.position, {
      x: dest.x,
      y: dest.y,
      z: dest.z,
      duration: 1.25,
      ease: baseEase,
      onComplete: () => {
        idleBase.current.copy(camera.position)
        logDebug('camera_focus_end', { flashback_id: focusFlashbackId })
      }
    })

    activeTween.current = gsap.to(proxy, {
      cx: center.x,
      cy: center.y,
      cz: center.z,
      duration: 1.05,
      ease: baseEase,
      onUpdate: () => {
        target.current.set(proxy.cx, proxy.cy, proxy.cz)
      }
    })
  }, [baseEase, camera.position, focusFlashbackId, focusNonce, focusReason, layoutById, logDebug, reducedMotion])

  useEffect(() => {
    if (!reframeFlashbackIds || reframeFlashbackIds.length === 0 || reframeNonce === undefined) return

    if (handledReframe.current === reframeNonce) return
    handledReframe.current = reframeNonce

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

    const pts = reframeFlashbackIds
      .map((id) => layoutById[id])
      .filter(Boolean)
      .map((l) => new Vector3(l!.x, l!.y, l!.z))

    if (pts.length === 0) return

    const center = pts.reduce((acc, p) => acc.add(p), new Vector3()).multiplyScalar(1 / pts.length)

    let radius = 0.5
    for (const p of pts) {
      radius = Math.max(radius, p.distanceTo(center))
    }

    radius = radius + 1.2

    const dist = computeDistanceForRadius(radius, cameraFov) * 0.9
    const dest = new Vector3(center.x, center.y, center.z + dist)

    activeTween.current?.kill()
    cameraTween.current?.kill()

    logDebug('camera_reframe_start', { flashback_ids: reframeFlashbackIds })

    if (reducedMotion) {
      camera.position.copy(dest)
      target.current.copy(center)
      idleBase.current.copy(dest)
      logDebug('camera_reframe_end', { reducedMotion: true })
      return
    }

    const proxy = {
      cx: target.current.x,
      cy: target.current.y,
      cz: target.current.z
    }

    cameraTween.current = gsap.to(camera.position, {
      x: dest.x,
      y: dest.y,
      z: dest.z,
      duration: 1.35,
      ease: baseEase,
      onComplete: () => {
        idleBase.current.copy(camera.position)
        logDebug('camera_reframe_end')
      }
    })

    activeTween.current = gsap.to(proxy, {
      cx: center.x,
      cy: center.y,
      cz: center.z,
      duration: 1.15,
      ease: baseEase,
      onUpdate: () => {
        target.current.set(proxy.cx, proxy.cy, proxy.cz)
      }
    })
  }, [
    baseEase,
    camera.position,
    cameraFov,
    focusFlashbackId,
    layoutById,
    logDebug,
    reducedMotion,
    reframeNonce,
    reframeFlashbackIds
  ])

  useFrame((state) => {
    if (isBrowseMode && isPanning.current && panStarted.current) {
      const dx = panNowClient.current.x - panStartClient.current.x
      const dy = panNowClient.current.y - panStartClient.current.y

      const wx = (-dx / panRect.current.w) * panWorld.current.w
      const wy = (dy / panRect.current.h) * panWorld.current.h

      camera.position.set(panStartCamera.current.x + wx, panStartCamera.current.y + wy, panStartCamera.current.z)
      target.current.set(panStartTarget.current.x + wx, panStartTarget.current.y + wy, panStartTarget.current.z)
      idleBase.current.copy(camera.position)
    }

    if (
      !isBrowseMode &&
      !reducedMotion &&
      !isPanning.current &&
      !cameraTween.current?.isActive() &&
      !activeTween.current?.isActive()
    ) {
      const t = state.clock.getElapsedTime()
      camera.position.x = idleBase.current.x + Math.sin(t * 0.12) * 0.28
      camera.position.y = idleBase.current.y + Math.cos(t * 0.1) * 0.18
      camera.position.z = idleBase.current.z + Math.sin(t * 0.07) * 0.06
    }

    camera.up.set(0, 1, 0)
    camera.lookAt(target.current)
    camera.rotation.z = 0
  })

  return null
}
