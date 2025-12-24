import gsap from 'gsap'
import { useEffect, useMemo, useRef } from 'react'
import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three'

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
  const reframeFlashbackIds = useLifeCanvasStore((s) => s.ui.softReframeRequest?.flashback_ids)
  const reframeNonce = useLifeCanvasStore((s) => s.ui.softReframeRequest?.nonce)
  const layoutById = useLifeCanvasStore((s) => s.layoutById)

  const target = useRef(new Vector3(0, 0, 0))
  const idleBase = useRef(new Vector3(0, 0, 12))
  const activeTween = useRef<gsap.core.Tween | null>(null)
  const cameraTween = useRef<gsap.core.Tween | null>(null)

  const isPanning = useRef(false)
  const panPointerId = useRef<number | null>(null)
  const panPlane = useRef(new Plane(new Vector3(0, 0, 1), 0))
  const raycasterRef = useRef(new Raycaster())
  const ndcRef = useRef(new Vector2())
  const panStartWorld = useRef(new Vector3())
  const panStartCamera = useRef(new Vector3())
  const panStartTarget = useRef(new Vector3())
  const panTmp = useRef(new Vector3())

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

    const getIntersection = (event: PointerEvent, out: Vector3) => {
      const rect = canvas.getBoundingClientRect()
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1
      const ny = -(((event.clientY - rect.top) / rect.height) * 2 - 1)
      ndcRef.current.set(nx, ny)

      raycasterRef.current.setFromCamera(ndcRef.current, camera)
      return raycasterRef.current.ray.intersectPlane(panPlane.current, out)
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return

      panPointerId.current = event.pointerId
      isPanning.current = true

      panPlane.current.normal.set(0, 0, 1)
      panPlane.current.constant = -target.current.z

      panStartCamera.current.copy(camera.position)
      panStartTarget.current.copy(target.current)

      const hit = getIntersection(event, panStartWorld.current)
      if (!hit) {
        panPointerId.current = null
        isPanning.current = false
        return
      }

      activeTween.current?.kill()
      cameraTween.current?.kill()
    }

    const onPointerMove = (event: PointerEvent) => {
      if (!isPanning.current) return
      if (panPointerId.current === null || event.pointerId !== panPointerId.current) return

      const hit = getIntersection(event, panTmp.current)
      if (!hit) return

      panTmp.current.sub(panStartWorld.current)

      camera.position.copy(panStartCamera.current).sub(panTmp.current)
      target.current.copy(panStartTarget.current).sub(panTmp.current)
      idleBase.current.copy(camera.position)
    }

    const onPointerUp = (event: PointerEvent) => {
      if (panPointerId.current === null || event.pointerId !== panPointerId.current) return

      panPointerId.current = null
      isPanning.current = false
      idleBase.current.copy(camera.position)
    }

    canvas.addEventListener('pointerdown', onPointerDown, { capture: true })
    window.addEventListener('pointermove', onPointerMove, { capture: true })
    window.addEventListener('pointerup', onPointerUp, { capture: true })

    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown, { capture: true })
      window.removeEventListener('pointermove', onPointerMove, { capture: true })
      window.removeEventListener('pointerup', onPointerUp, { capture: true })

      panPointerId.current = null
      isPanning.current = false
    }
  }, [camera, gl, isBrowseMode])

  useEffect(() => {
    if (!focusFlashbackId) return

    const layout = layoutById[focusFlashbackId]
    const center = new Vector3(layout?.x ?? 0, layout?.y ?? 0, layout?.z ?? 0)

    const scale = layout?.scale ?? 1
    const distance = 7.5 - Math.min(1.4, Math.max(0, scale - 0.8)) * 1.8

    const dest = new Vector3(center.x * 0.25, center.y * 0.25, center.z + distance)

    activeTween.current?.kill()
    cameraTween.current?.kill()

    if (reducedMotion) {
      camera.position.copy(dest)
      target.current.copy(center)
      idleBase.current.copy(dest)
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
  }, [baseEase, camera.position, focusFlashbackId, focusNonce, layoutById, reducedMotion])

  useEffect(() => {
    if (!reframeFlashbackIds || reframeFlashbackIds.length === 0) return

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
    const dest = new Vector3(center.x * 0.2, center.y * 0.2, center.z + dist)

    activeTween.current?.kill()
    cameraTween.current?.kill()

    if (reducedMotion) {
      camera.position.copy(dest)
      target.current.copy(center)
      idleBase.current.copy(dest)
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
  }, [baseEase, camera.position, cameraFov, layoutById, reducedMotion, reframeNonce, reframeFlashbackIds])

  useFrame((state) => {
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

    camera.lookAt(target.current)
  })

  return null
}
