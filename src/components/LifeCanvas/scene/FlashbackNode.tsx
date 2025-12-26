import gsap from 'gsap'
import { useEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  ShaderMaterial,
  Texture
} from 'three'

import { useFrame } from '@react-three/fiber'

import { acquireTexture, releaseTexture } from '@/components/LifeCanvas/scene/textureCache'
import type { NodeLayout } from '@/layout/layoutTypes'
import { useLifeCanvasStore } from '@/store/lifeCanvasStore'
import type { FlashbackEntity } from '@/types/domain'
import { emotionGlow } from '@/theme/theme'

 const NODE_SEGMENTS_HIGH = [54, 36] as const
 const NODE_SEGMENTS_LOW = [24, 16] as const

 const NODE_GEOS_HIGH = {
   rim: new SphereGeometry(1.425, NODE_SEGMENTS_HIGH[0], NODE_SEGMENTS_HIGH[1]),
   glass: new SphereGeometry(1.42, NODE_SEGMENTS_HIGH[0], NODE_SEGMENTS_HIGH[1]),
   image: new SphereGeometry(1.33, NODE_SEGMENTS_HIGH[0], NODE_SEGMENTS_HIGH[1])
 }

 const NODE_GEOS_LOW = {
   rim: new SphereGeometry(1.425, NODE_SEGMENTS_LOW[0], NODE_SEGMENTS_LOW[1]),
   glass: new SphereGeometry(1.42, NODE_SEGMENTS_LOW[0], NODE_SEGMENTS_LOW[1]),
   image: new SphereGeometry(1.33, NODE_SEGMENTS_LOW[0], NODE_SEGMENTS_LOW[1])
 }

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

function configureLensMaterial(mat: MeshBasicMaterial) {
  if ((mat as any).userData?.lensConfigured) return

  ;(mat as any).userData = {
    ...((mat as any).userData ?? {}),
    lensConfigured: true,
    lensShader: null as any
  }

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLensDistort = { value: 0.24 }
    shader.uniforms.uChromAb = { value: 0.006 }

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      /* glsl */ `
#include <common>
uniform float uLensDistort;
uniform float uChromAb;
`
    )

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      /* glsl */ `
#ifdef USE_MAP
  vec2 uv = vMapUv;

  vec2 p = uv - vec2(0.5);
  float r = length(p);
  float edge = smoothstep(0.18, 0.5, r);
  float k = uLensDistort * edge;
  uv = vec2(0.5) + p * (1.0 - k * r * r);
  vec2 dir = normalize(p + vec2(1e-6));
  vec2 ca = dir * (uChromAb * edge);

  vec4 tr = texture2D(map, clamp(uv + ca, vec2(0.0), vec2(1.0)));
  vec4 tg = texture2D(map, clamp(uv, vec2(0.0), vec2(1.0)));
  vec4 tb = texture2D(map, clamp(uv - ca, vec2(0.0), vec2(1.0)));

  vec4 sampledDiffuseColor = vec4(tr.r, tg.g, tb.b, tg.a);
  sampledDiffuseColor = mapTexelToLinear(sampledDiffuseColor);
  diffuseColor *= sampledDiffuseColor;
#endif
`
    )

    ;(mat as any).userData.lensShader = shader
  }

  mat.customProgramCacheKey = () => 'lens_v1'
  mat.needsUpdate = true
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
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)
  const logDebug = useLifeCanvasStore((s) => s.logDebug)

  const groupRef = useRef<Group>(null)
  const frontMeshRef = useRef<Mesh>(null)
  const backMeshRef = useRef<Mesh>(null)

  const slotA = useRef<MaterialSlot>({ mat: null, url: null, tex: null })
  const slotB = useRef<MaterialSlot>({ mat: null, url: null, tex: null })
  const frontSlot = useRef<'a' | 'b'>('a')
  const crossfadeTween = useRef<gsap.core.Tween | null>(null)

  const clickTimeoutRef = useRef<number | null>(null)
  const clickCountRef = useRef(0)

  const tone = getStateTone(flashback.image_state)

  const glowColor = useMemo(() => new Color(emotionGlow[flashback.emotion]), [flashback.emotion])
  const rimWhite = useMemo(() => new Color(0xffffff), [])

  const rimMaterial = useMemo(() => {
    const c = glowColor.clone().lerp(rimWhite, 0.6)

    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      blending: AdditiveBlending,
      uniforms: {
        uColor: { value: c },
        uIntensity: { value: 0.32 }
      },
      vertexShader: `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,
      fragmentShader: `
uniform vec3 uColor;
uniform float uIntensity;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  float fres = pow(1.0 - max(dot(normalize(vWorldNormal), V), 0.0), 2.6);
  float a = fres * uIntensity;
  gl_FragColor = vec4(uColor * a, a);
}
`,
      toneMapped: false
    })

    return m
  }, [glowColor, rimWhite])

  useEffect(() => {
    const baseBoost = (isActive ? 0.18 : 0) + (isHighlighted ? 0.12 : 0) + (isReferenced ? 0.08 : 0)
    const intensity = 0.32 + baseBoost * 0.55

    rimMaterial.uniforms.uIntensity.value = intensity
    ;(rimMaterial.uniforms.uColor.value as Color).copy(glowColor).lerp(rimWhite, 0.6)
  }, [glowColor, isActive, isHighlighted, isReferenced, rimMaterial, rimWhite])

  useEffect(() => {
    return () => {
      rimMaterial.dispose()
    }
  }, [rimMaterial])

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
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
      fog: false,
      toneMapped: false
    })

    const backMat = new MeshBasicMaterial({
      color: new Color(tone, tone, tone),
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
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
  }, [flashback.image_state])

  const glassParams = useMemo(() => {
    const isHigh = quality !== 'low'
    const baseBoost = (isActive ? 0.18 : 0) + (isHighlighted ? 0.12 : 0) + (isReferenced ? 0.08 : 0)
    const tint = glowColor.clone().lerp(new Color(0xffffff), 0.72)

    return {
      opacity: isHigh ? 0.55 : 0.42,
      envMapIntensity: (isHigh ? 1.55 : 0.95) + baseBoost,
      roughness: isHigh ? 0.06 : 0.14,
      metalness: 0,
      transmission: isHigh ? 1 : 0,
      thickness: isHigh ? 0.85 : 0,
      ior: isHigh ? 1.47 : 1.1,
      clearcoat: isHigh ? 1 : 0.65,
      clearcoatRoughness: isHigh ? 0.09 : 0.18,
      iridescence: isHigh ? 0.18 + baseBoost * 0.35 : 0,
      iridescenceIOR: isHigh ? 1.2 : 1.0,
      color: tint,
      attenuationColor: tint,
      attenuationDistance: isHigh ? 1.6 : 0
    }
  }, [glowColor, isActive, isHighlighted, isReferenced, quality])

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

    if (quality !== 'high' && !isActive && !isHighlighted) return

    const t = state.clock.getElapsedTime()
    const wobble = isActive ? 0.022 : isHighlighted ? 0.016 : 0.01
    g.rotation.x = Math.sin(t * 0.6 + flashback.flashback_id.length) * wobble
    g.rotation.y = Math.cos(t * 0.55 + flashback.flashback_id.length) * wobble
  })

  const geos = quality === 'low' ? NODE_GEOS_LOW : NODE_GEOS_HIGH

  return (
    <group ref={groupRef}>
      <mesh renderOrder={3} geometry={geos.rim} dispose={null}>
        <primitive object={rimMaterial} attach="material" />
      </mesh>

      <mesh
        onClick={handleNodeClick}
        onPointerDown={(e) => e.stopPropagation()}
        renderOrder={2}
        dispose={null}
      >
        {quality !== 'low' ? (
          <>
            <primitive object={geos.glass} attach="geometry" dispose={null} />
            <meshPhysicalMaterial
              transparent
              opacity={glassParams.opacity}
              color={glassParams.color}
              roughness={glassParams.roughness}
              metalness={glassParams.metalness}
              transmission={glassParams.transmission}
              thickness={glassParams.thickness}
              ior={glassParams.ior}
              clearcoat={glassParams.clearcoat}
              clearcoatRoughness={glassParams.clearcoatRoughness}
              iridescence={glassParams.iridescence}
              iridescenceIOR={glassParams.iridescenceIOR}
              attenuationColor={glassParams.attenuationColor}
              attenuationDistance={glassParams.attenuationDistance}
              envMapIntensity={glassParams.envMapIntensity}
              specularIntensity={1}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={1}
              polygonOffsetUnits={1}
            />
          </>
        ) : null}
      </mesh>

      <mesh
        ref={backMeshRef}
        onClick={handleNodeClick}
        onPointerDown={(e) => e.stopPropagation()}
        renderOrder={0}
        dispose={null}
      >
        <primitive object={geos.image} attach="geometry" dispose={null} />
      </mesh>

      <mesh
        ref={frontMeshRef}
        onClick={handleNodeClick}
        onPointerDown={(e) => e.stopPropagation()}
        renderOrder={1}
        dispose={null}
      >
        <primitive object={geos.image} attach="geometry" dispose={null} />
      </mesh>
    </group>
  )
}
