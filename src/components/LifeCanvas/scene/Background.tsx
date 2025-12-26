import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import {
  BackSide,
  BufferAttribute,
  Color,
  EquirectangularReflectionMapping,
  FogExp2,
  LinearFilter,
  LinearSRGBColorSpace,
  type Mesh,
  PMREMGenerator,
  ShaderMaterial,
  SphereGeometry,
  Vector3
} from 'three'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'

import { useLifeCanvasStore, type WorldPreset } from '@/store/lifeCanvasStore'

function buildDomeGeometry(radius: number, segments: number, top: Color, bottom: Color) {
  const g = new SphereGeometry(radius, segments, segments)
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const tmp = new Color()

  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i) / radius
    const t = Math.min(1, Math.max(0, (y + 0.25) / 1.25))
    tmp.copy(bottom).lerp(top, t)
    const j = i * 3
    colors[j + 0] = tmp.r
    colors[j + 1] = tmp.g
    colors[j + 2] = tmp.b
  }

  g.setAttribute('color', new BufferAttribute(colors, 3))
  return g
}

type PresetParams = {
  skyTop: Color
  skyBottom: Color
  cloud: Color
  accent: Color
  cloudScale: number
  cloudAmount: number
  stars: number
  speed: number
  atmosphereDensity: number
  sunGlow: number
}

function getPresetParams(worldPreset: string): PresetParams {
  if (worldPreset === 'sunny') {
    return {
      skyTop: new Color(0x4a7cff),
      skyBottom: new Color(0x070814),
      cloud: new Color(0xffffff),
      accent: new Color(0xffd7b0),
      cloudScale: 1.45,
      cloudAmount: 0.42,
      stars: 0.08,
      speed: 0.6,
      atmosphereDensity: 0.28,
      sunGlow: 1.2
    }
  }

  if (worldPreset === 'rain') {
    return {
      skyTop: new Color(0x0b2248),
      skyBottom: new Color(0x02030a),
      cloud: new Color(0x9fb5d8),
      accent: new Color(0xa9c4ff),
      cloudScale: 1.85,
      cloudAmount: 0.7,
      stars: 0.02,
      speed: 0.45,
      atmosphereDensity: 0.55,
      sunGlow: 0.4
    }
  }

  if (worldPreset === 'snow') {
    return {
      skyTop: new Color(0x1f345e),
      skyBottom: new Color(0x02030a),
      cloud: new Color(0xd6e3ff),
      accent: new Color(0xcfe2ff),
      cloudScale: 1.65,
      cloudAmount: 0.58,
      stars: 0.06,
      speed: 0.4,
      atmosphereDensity: 0.42,
      sunGlow: 0.65
    }
  }

  if (worldPreset === 'wind') {
    return {
      skyTop: new Color(0x2a4aa1),
      skyBottom: new Color(0x02030a),
      cloud: new Color(0xcfe0ff),
      accent: new Color(0x7d5cff),
      cloudScale: 1.55,
      cloudAmount: 0.5,
      stars: 0.05,
      speed: 0.8,
      atmosphereDensity: 0.35,
      sunGlow: 0.75
    }
  }

  if (worldPreset === 'galaxy') {
    return {
      skyTop: new Color(0x1b0b55),
      skyBottom: new Color(0x030012),
      cloud: new Color(0xb8a3ff),
      accent: new Color(0x36b7ff),
      cloudScale: 1.1,
      cloudAmount: 0.82,
      stars: 0.95,
      speed: 0.28,
      atmosphereDensity: 0.75,
      sunGlow: 0.25
    }
  }

  return {
    skyTop: new Color(0x2a4aa1),
    skyBottom: new Color(0x02030a),
    cloud: new Color(0xcfe0ff),
    accent: new Color(0x7d5cff),
    cloudScale: 1.35,
    cloudAmount: 0.55,
    stars: 0.45,
    speed: 0.45,
    atmosphereDensity: 0.45,
    sunGlow: 0.7
  }
}

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 world = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

const skyFrag = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uOpacity;
uniform vec3 uSkyTop;
uniform vec3 uSkyBottom;
uniform vec3 uCloud;
uniform vec3 uAccent;
uniform vec3 uSunDir;
uniform float uSunStrength;
uniform float uAtmosphere;
uniform float uSunGlow;
uniform float uCloudScale;
uniform float uCloudAmount;
uniform float uStars;
uniform float uQuality;

varying vec3 vDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  mat2 m = mat2(1.6, -1.2, 1.2, 1.6);
  for (int i = 0; i < 5; i += 1) {
    v += a * noise2(p);
    p = m * p;
    a *= 0.52;
  }
  return v;
}

float terrainLine(float x) {
  float v = 0.0;
  float a = 0.55;
  float f = 1.0;
  for (int i = 0; i < 5; i += 1) {
    v += a * noise2(vec2(x * f, 0.0));
    f *= 2.0;
    a *= 0.55;
  }
  return v;
}

float starField(vec2 p) {
  float n = noise2(p);
  float s = smoothstep(0.985, 0.999, n);
  return s;
}

void main() {
  vec3 dir = normalize(vDir);
  float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

  float horizonBlend = smoothstep(0.0, 0.35, h);
  float skyGradient = pow(horizonBlend, 0.95);
  vec3 base = mix(uSkyBottom, uSkyTop, skyGradient);

  float atmosphereHaze = exp(-pow(max(0.0, 1.0 - h), 1.8) * 3.8) * uAtmosphere;
  vec3 atmosphereColor = mix(uSkyBottom, uAccent, 0.4);
  base = mix(base, atmosphereColor, atmosphereHaze * 0.35);

  float t = uTime;
  vec2 p = vec2(dir.x, dir.z);
  float swirl = fbm(p * (1.35 * uCloudScale) + vec2(t * 0.03, -t * 0.024));
  float bands = fbm(p * (2.9 * uCloudScale) + vec2(-t * 0.02, t * 0.016));

  float cloudMask = smoothstep(0.42, 0.92, swirl + 0.6 * bands);
  cloudMask *= smoothstep(0.05, 0.62, h);
  cloudMask *= uCloudAmount;

  vec3 cloudCol = mix(uCloud * 0.65, uAccent, clamp(bands, 0.0, 1.0));
  vec3 col = base + cloudCol * cloudMask * 0.58;

  float hazeGlow = exp(-pow(max(0.0, 1.0 - h), 2.05) * 4.0) * uAtmosphere;
  col += uAccent * hazeGlow * 0.14;

  vec3 sdir = normalize(uSunDir);
  float sd = max(0.0, dot(dir, sdir));
  float sunDisk = pow(sd, 900.0);
  float sunHalo = pow(sd, 18.0) * uSunGlow;
  float sunGlow = pow(sd, 4.5) * uSunGlow * 0.5;
  col += uAccent * (sunGlow + sunHalo * 0.22 + sunDisk * 0.85) * uSunStrength;

  float neb = fbm(p * (2.0 * uCloudScale) + vec2(-t * 0.015, t * 0.012));
  float nebMask = smoothstep(0.55, 0.92, neb) * smoothstep(0.18, 0.85, h);
  col += mix(uAccent, uCloud, 0.35) * nebMask * 0.14;

  if (uQuality > 0.5) {
    float s1 = starField(p * 210.0 + vec2(17.0, 3.0));
    float s2 = starField(p * 340.0 + vec2(-9.0, 11.0));
    float stars = (s1 * 0.8 + s2) * smoothstep(0.25, 0.85, h);
    col += vec3(1.0) * stars * (0.55 * uStars);
  }

  float grain = (hash21(p * 1200.0 + vec2(t * 0.5, -t * 0.35)) - 0.5) * 0.02;
  col += grain;

  col *= uOpacity;
  gl_FragColor = vec4(col, 1.0);
}
`

const HDRI_BY_PRESET: Partial<Record<WorldPreset, string>> = {
  sunny: '/sunny_view.hdr',
  rain: '/rain_view.hdr',
  snow: '/snow_view.hdr',
  galaxy: '/galaxcy_view.hdr'
}

const envMapCache = new Map<string, any>()

function getClearColor(worldPreset: string) {
  return worldPreset === 'galaxy'
    ? 0x020012
    : worldPreset === 'sunny'
      ? 0x070b18
      : worldPreset === 'rain'
        ? 0x02040c
        : worldPreset === 'snow'
          ? 0x04060f
          : 0x0a1022
}

function getFogColor(worldPreset: string) {
  return worldPreset === 'galaxy'
    ? 0x020012
    : worldPreset === 'sunny'
      ? 0x0b1230
      : worldPreset === 'rain'
        ? 0x060b18
        : worldPreset === 'snow'
          ? 0x070b16
          : worldPreset === 'wind'
            ? 0x070b16
            : 0x0b1430
}

function getFogDensity(worldPreset: string, quality: 'medium' | 'high') {
  return worldPreset === 'galaxy'
    ? quality === 'high'
      ? 0.024
      : 0.028
    : worldPreset === 'sunny'
      ? quality === 'high'
        ? 0.028
        : 0.033
      : worldPreset === 'rain'
        ? quality === 'high'
          ? 0.055
          : 0.061
        : worldPreset === 'snow'
          ? quality === 'high'
            ? 0.044
            : 0.05
          : worldPreset === 'wind'
            ? quality === 'high'
              ? 0.042
              : 0.047
            : quality === 'high'
              ? 0.036
              : 0.041
}

function ProceduralSky({
  preset,
  quality,
  reducedMotion,
  opacityFn
}: {
  preset: string
  quality: 'medium' | 'high'
  reducedMotion: boolean
  opacityFn: () => number
}) {
  const camera = useThree((s) => s.camera)

  const domeColors = useMemo(() => {
    const topHex =
      preset === 'sunny'
        ? 0x3656a8
        : preset === 'rain'
          ? 0x0b2248
          : preset === 'snow'
            ? 0x1b2e52
            : preset === 'galaxy'
              ? 0x180a46
              : 0x2a4aa1

    const bottomHex =
      preset === 'sunny'
        ? 0x070814
        : preset === 'rain'
          ? 0x02030a
          : preset === 'snow'
            ? 0x02030a
            : preset === 'galaxy'
              ? 0x030012
              : 0x02030a

    return {
      top: new Color(topHex),
      bottom: new Color(bottomHex)
    }
  }, [preset])

  const domeSegments = quality === 'high' ? 56 : 40
  const domeGeo = useMemo(
    () => buildDomeGeometry(190, domeSegments, domeColors.top, domeColors.bottom),
    [domeColors.bottom, domeColors.top, domeSegments]
  )

  useEffect(() => {
    return () => {
      domeGeo.dispose()
    }
  }, [domeGeo])

  const skyRef = useRef<Mesh>(null)
  const tmpVec = useMemo(() => new Vector3(), [])

  const animSpeed = useMemo(() => {
    if (reducedMotion) return 0
    return getPresetParams(preset).speed
  }, [preset, reducedMotion])

  const material = useMemo(() => {
    const params = getPresetParams(preset)
    const sunDir =
      preset === 'sunny'
        ? new Vector3(0.35, 0.82, 0.45)
        : preset === 'rain'
          ? new Vector3(0.12, 0.62, 0.72)
          : preset === 'snow'
            ? new Vector3(-0.15, 0.72, 0.68)
            : preset === 'galaxy'
              ? new Vector3(0.25, 0.15, 0.95)
              : new Vector3(0.25, 0.7, 0.65)

    const sunStrength = preset === 'galaxy' ? 0.15 : preset === 'rain' ? 0.42 : preset === 'sunny' ? 1.0 : 0.65

    const m = new ShaderMaterial({
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1 },
        uSkyTop: { value: params.skyTop.clone() },
        uSkyBottom: { value: params.skyBottom.clone() },
        uCloud: { value: params.cloud.clone() },
        uAccent: { value: params.accent.clone() },
        uSunDir: { value: sunDir.normalize() },
        uSunStrength: { value: sunStrength },
        uAtmosphere: { value: params.atmosphereDensity },
        uSunGlow: { value: params.sunGlow },
        uCloudScale: { value: params.cloudScale },
        uCloudAmount: { value: params.cloudAmount },
        uStars: { value: params.stars },
        uQuality: { value: quality === 'high' ? 1 : 0 }
      },
      side: BackSide,
      transparent: false,
      depthWrite: false,
      depthTest: false,
      fog: false,
      toneMapped: false
    })
    return m
  }, [preset, quality])

  useEffect(() => {
    return () => {
      material.dispose()
    }
  }, [material])

  useFrame((state) => {
    const m = material
    if (!m) return

    m.uniforms.uTime.value = state.clock.getElapsedTime() * animSpeed
    m.uniforms.uOpacity.value = opacityFn()

    const mesh = skyRef.current
    if (mesh) {
      tmpVec.set(camera.position.x, camera.position.y, camera.position.z)
      mesh.position.copy(tmpVec)
    }
  })

  return <mesh ref={skyRef} geometry={domeGeo} material={material} frustumCulled={false} renderOrder={-1000} />
}

function HdriSceneBackground({
  texture,
  cacheKey,
  intensityFn
}: {
  texture: any
  cacheKey: string
  intensityFn: () => number
}) {
  const { gl, scene } = useThree()

  const bgRef = useRef<any>(null)
  const envRef = useRef<any>(null)

  useEffect(() => {
    texture.mapping = EquirectangularReflectionMapping
    texture.colorSpace = LinearSRGBColorSpace
    texture.needsUpdate = true

    let envMap = envMapCache.get(cacheKey)
    if (!envMap) {
      const pmrem = new PMREMGenerator(gl)
      envMap = pmrem.fromEquirectangular(texture).texture
      pmrem.dispose()
      envMapCache.set(cacheKey, envMap)
    }

    bgRef.current = texture
    envRef.current = envMap

    scene.background = texture
    scene.environment = envMap

    return () => {
      if (scene.background === texture) scene.background = null
      if (scene.environment === envMap) scene.environment = null
      bgRef.current = null
      envRef.current = null
    }
  }, [cacheKey, gl, scene, texture])

  useFrame(() => {
    const intensity = intensityFn()
    // backgroundIntensity/environmentIntensity exist in newer three versions;
    // if they are missing, this is a no-op.
    const envBoost = 1.25
    ;(scene as any).backgroundIntensity = intensity
    ;(scene as any).environmentIntensity = intensity * envBoost
  })

  return null
}

function HdriBackground({ preset, intensityFn }: { preset: WorldPreset; intensityFn: () => number }) {
  const url = HDRI_BY_PRESET[preset] as string
  const texture = useLoader(RGBELoader, url)

  useEffect(() => {
    texture.minFilter = LinearFilter
    texture.magFilter = LinearFilter
    ;(texture as any).generateMipmaps = false
    texture.colorSpace = LinearSRGBColorSpace
    texture.needsUpdate = true
  }, [texture])

  return <HdriSceneBackground texture={texture} cacheKey={url} intensityFn={intensityFn} />
}

export function Background() {
  const { gl, scene } = useThree()
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)
  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const worldPreset = useLifeCanvasStore((s) => s.ui.worldPreset)

  const glintLightRef = useRef<any>(null)

  useEffect(() => {
    const url = HDRI_BY_PRESET[worldPreset]
    if (!url) return
    useLoader.preload(RGBELoader, url)
  }, [worldPreset])

  const [activePreset, setActivePreset] = useState<WorldPreset>(worldPreset)
  const activePresetRef = useRef<WorldPreset>(activePreset)
  const pendingPresetRef = useRef<WorldPreset | null>(null)
  const fadingOutRef = useRef(false)
  const fadeRef = useRef(1)

  useEffect(() => {
    activePresetRef.current = activePreset
  }, [activePreset])

  useEffect(() => {
    if (quality === 'low') {
      pendingPresetRef.current = null
      fadingOutRef.current = false
      fadeRef.current = 1
      setActivePreset(worldPreset)
      return
    }

    if (reducedMotion) {
      pendingPresetRef.current = null
      fadingOutRef.current = false
      fadeRef.current = 1
      setActivePreset(worldPreset)
      return
    }

    if (worldPreset === activePresetRef.current) return
    pendingPresetRef.current = worldPreset
    fadingOutRef.current = true
  }, [quality, reducedMotion, worldPreset])

  const fogRef = useRef<FogExp2 | null>(null)
  const tmp = useMemo(() => new Color(), [])

  useEffect(() => {
    if (quality === 'low') {
      scene.fog = null
      fogRef.current = null
      return
    }

    const fog = new FogExp2(getFogColor(activePresetRef.current), getFogDensity(activePresetRef.current, quality))
    scene.fog = fog
    fogRef.current = fog

    return () => {
      if (scene.fog === fog) scene.fog = null
      fogRef.current = null
    }
  }, [quality, scene])

  useFrame((_, delta) => {
    const half = 0.35

    if (quality === 'low') return

    if (pendingPresetRef.current) {
      if (fadingOutRef.current) {
        fadeRef.current = Math.max(0, fadeRef.current - delta / half)
        if (fadeRef.current <= 0) {
          setActivePreset(pendingPresetRef.current)
          pendingPresetRef.current = null
          fadingOutRef.current = false
        }
      } else {
        fadeRef.current = Math.min(1, fadeRef.current + delta / half)
      }
    } else if (!fadingOutRef.current && fadeRef.current < 1) {
      fadeRef.current = Math.min(1, fadeRef.current + delta / half)
    }

    const preset = activePresetRef.current
    tmp.setHex(getClearColor(preset))
    gl.setClearColor(tmp, 1)

    const fog = fogRef.current
    if (fog) {
      fog.color.setHex(getFogColor(preset))
      fog.density = getFogDensity(preset, quality)
    }

    const glint = glintLightRef.current
    if (glint) {
      if (reducedMotion) {
        glint.position.set(7, 6, 12)
        glint.intensity = 0
      } else {
        const t = performance.now() * 0.00025
        const r = worldPreset === 'galaxy' ? 12 : 10
        glint.position.set(Math.cos(t) * r, 5.5 + Math.sin(t * 0.8) * 1.2, 10 + Math.sin(t) * 2.5)
        glint.intensity = worldPreset === 'rain' ? 0.22 : worldPreset === 'sunny' ? 0.28 : 0.25
      }
    }
  })

  const proceduralQuality = quality === 'high' ? 'high' : 'medium'

  return (
    <>
      {quality === 'low' ? (
        HDRI_BY_PRESET[worldPreset] ? (
          <Suspense
            fallback={<ProceduralSky preset={worldPreset} quality={proceduralQuality} reducedMotion={reducedMotion} opacityFn={() => 1} />}
          >
            <HdriBackground preset={worldPreset} intensityFn={() => 1} />
          </Suspense>
        ) : (
          <ProceduralSky preset={worldPreset} quality={proceduralQuality} reducedMotion={reducedMotion} opacityFn={() => 1} />
        )
      ) : (
        <>
          {HDRI_BY_PRESET[activePreset] ? (
            <HdriBackground preset={activePreset} intensityFn={() => fadeRef.current} />
          ) : (
            <ProceduralSky
              preset={activePreset}
              quality={proceduralQuality}
              reducedMotion={reducedMotion}
              opacityFn={() => fadeRef.current}
            />
          )}
        </>
      )}

      <ambientLight intensity={worldPreset === 'sunny' ? 0.62 : worldPreset === 'rain' ? 0.46 : 0.52} />
      <hemisphereLight
        intensity={worldPreset === 'sunny' ? 0.75 : worldPreset === 'rain' ? 0.6 : 0.72}
        groundColor={worldPreset === 'galaxy' ? '#050014' : '#040511'}
        color={worldPreset === 'sunny' ? '#ffffff' : worldPreset === 'rain' ? '#c9d4ff' : '#dbe4ff'}
      />
      <directionalLight
        position={worldPreset === 'sunny' ? [9, 8, 11] : [7, 6, 12]}
        intensity={worldPreset === 'sunny' ? 1.25 : worldPreset === 'rain' ? 0.85 : 1.05}
        color={worldPreset === 'sunny' ? 0xfff0d9 : 0xd4e0ff}
      />
      <directionalLight
        position={[-8, 5, -9]}
        intensity={worldPreset === 'sunny' ? 0.35 : worldPreset === 'rain' ? 0.28 : 0.3}
        color={worldPreset === 'galaxy' ? 0x8f64ff : 0xcfe0ff}
      />
      <pointLight
        position={[-10, -4, 11]}
        intensity={worldPreset === 'galaxy' ? 0.7 : 0.55}
        color={worldPreset === 'galaxy' ? 0x8f64ff : 0x7d5cff}
      />
      <pointLight
        position={[9, -6, 9]}
        intensity={worldPreset === 'rain' ? 0.44 : worldPreset === 'galaxy' ? 0.55 : 0.35}
        color={worldPreset === 'galaxy' ? 0x36b7ff : 0x36b7ff}
      />

      <pointLight ref={glintLightRef} position={[7, 6, 12]} intensity={0} color={0xffffff} distance={18} decay={2} />
    </>
  )
}
