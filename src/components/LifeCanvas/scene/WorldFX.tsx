import { Sparkles } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  LineBasicMaterial,
  NormalBlending,
  PointsMaterial,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Mesh
} from 'three'

import { useLifeCanvasStore, type WorldPreset } from '../../../store/lifeCanvasStore'

const screenOverlayVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

function FlashOverlay({ color, intensityRef }: { color: string; intensityRef: { current: number } }) {
  const mat = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: screenOverlayVert,
      fragmentShader: flashOverlayFrag,
      uniforms: {
        uColor: { value: new Color(color) },
        uIntensity: { value: 0 }
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      toneMapped: false
    })
  }, [color])

  useEffect(() => {
    return () => {
      mat.dispose()
    }
  }, [mat])

  useFrame(() => {
    mat.uniforms.uIntensity.value = intensityRef.current
  })

  return <ScreenOverlay material={mat} distance={0.9} scale={1.15} renderOrder={2300} />
}

function WetLensOverlay({ quality, reducedMotion }: { quality: 'medium' | 'high'; reducedMotion: boolean }) {
  const mat = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: screenOverlayVert,
      fragmentShader: wetLensFrag,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new Color('#cfe6ff') },
        uIntensity: { value: quality === 'high' ? 0.9 : 0.75 }
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: NormalBlending,
      toneMapped: false
    })
  }, [quality])

  useEffect(() => {
    return () => {
      mat.dispose()
    }
  }, [mat])

  useFrame((state) => {
    if (reducedMotion) return
    mat.uniforms.uTime.value = state.clock.getElapsedTime()
  })

  if (reducedMotion) return null
  return <ScreenOverlay material={mat} distance={0.95} scale={1.2} renderOrder={2100} />
}

function FrostOverlay({ quality, reducedMotion, intensityRef }: { quality: 'medium' | 'high'; reducedMotion: boolean; intensityRef: { current: number } }) {
  const mat = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: screenOverlayVert,
      fragmentShader: frostFrag,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new Color('#ffffff') },
        uIntensity: { value: quality === 'high' ? 0.75 : 0.6 }
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      toneMapped: false
    })
  }, [quality])

  useEffect(() => {
    return () => {
      mat.dispose()
    }
  }, [mat])

  useFrame((state) => {
    if (reducedMotion) return
    mat.uniforms.uTime.value = state.clock.getElapsedTime()
    mat.uniforms.uIntensity.value = (quality === 'high' ? 0.75 : 0.6) * intensityRef.current
  })

  if (reducedMotion) return null
  return <ScreenOverlay material={mat} distance={0.95} scale={1.18} renderOrder={2200} />
}

const nebulaFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec3 uA;
uniform vec3 uB;
uniform float uIntensity;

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

void main() {
  vec2 uv = vUv;
  vec2 p = uv * 2.0 - 1.0;
  float t = uTime;

  float n1 = fbm(p * 1.45 + vec2(t * 0.03, -t * 0.02));
  float n2 = fbm(p * 2.8 + vec2(-t * 0.018, t * 0.024));
  float m = smoothstep(0.22, 0.95, 0.55 * n1 + 0.55 * n2);

  float r = length(p);
  float fade = smoothstep(1.2, 0.18, r);
  vec3 col = mix(uA, uB, smoothstep(-0.55, 0.75, p.x));

  float alpha = m * fade * 0.08 * uIntensity;
  gl_FragColor = vec4(col, alpha);
}
`

function NebulaOverlay({ quality, reducedMotion, intensityRef }: { quality: 'medium' | 'high'; reducedMotion: boolean; intensityRef: { current: number } }) {
  const mat = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: screenOverlayVert,
      fragmentShader: nebulaFrag,
      uniforms: {
        uTime: { value: 0 },
        uA: { value: new Color('#8a74ff') },
        uB: { value: new Color('#4fc2ff') },
        uIntensity: { value: 0.55 }
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      toneMapped: false
    })
  }, [])

  useEffect(() => {
    return () => {
      mat.dispose()
    }
  }, [mat])

  useFrame((state) => {
    if (reducedMotion) return
    mat.uniforms.uTime.value = state.clock.getElapsedTime() * 0.85
    const base = quality === 'high' ? 1.0 : 0.82
    mat.uniforms.uIntensity.value = base * intensityRef.current
  })

  if (reducedMotion) return null
  return <ScreenOverlay material={mat} distance={1.0} scale={1.18} renderOrder={2050} />
}

const sunShaftFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec3 uColor;
uniform float uIntensity;
uniform vec2 uOrigin;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise1(float x) {
  float i = floor(x);
  float f = fract(x);
  float a = hash21(vec2(i, 1.0));
  float b = hash21(vec2(i + 1.0, 1.0));
  float u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u);
}

float rays1D(float a01, float t) {
  float v = 0.0;
  v += 0.65 * noise1(a01 * 36.0 + t * 0.25);
  v += 0.35 * noise1(a01 * 72.0 - t * 0.18);
  v += 0.22 * noise1(a01 * 128.0 + t * 0.11);
  return v;
}

void main() {
  vec2 uv = vUv;
  vec2 p = uv - uOrigin;
  float r = length(p);
  float a = atan(p.y, p.x);

  float t = uTime;
  float a01 = (a + 3.14159265) / 6.2831853;

  float rays = rays1D(a01, t);
  rays = smoothstep(0.48, 0.98, rays);
  rays = pow(rays, 2.0);

  float falloff = smoothstep(1.15, 0.06, r);
  float soft = smoothstep(1.0, 0.0, r);
  float beam = rays * falloff * soft;

  float edge = smoothstep(0.92, 0.32, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
  float alpha = beam * 0.16 * uIntensity * edge;
  gl_FragColor = vec4(uColor, alpha);
}
`

const dimOverlayFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uIntensity;
void main() {
  float edge = smoothstep(0.95, 0.35, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
  gl_FragColor = vec4(vec3(0.0), uIntensity * edge);
}
`

function DimOverlay({ intensityRef }: { intensityRef: { current: number } }) {
  const mat = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: screenOverlayVert,
      fragmentShader: dimOverlayFrag,
      uniforms: {
        uIntensity: { value: 0 }
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false
    })
  }, [])

  useEffect(() => {
    return () => {
      mat.dispose()
    }
  }, [mat])

  useFrame(() => {
    mat.uniforms.uIntensity.value = intensityRef.current
  })

  return <ScreenOverlay material={mat} distance={0.92} scale={1.18} renderOrder={1600} />
}

const cloudShadowFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uIntensity;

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

void main() {
  vec2 uv = vUv;
  float t = uTime;
  vec2 p = vec2(uv.x * 2.0, uv.y * 1.15);
  p += vec2(t * 0.02, -t * 0.012);
  float n = fbm(p * 2.25);
  float m = smoothstep(0.52, 0.92, n);
  float top = smoothstep(0.18, 0.92, uv.y);
  float edge = smoothstep(0.95, 0.35, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
  float a = m * top * 0.22 * uIntensity * edge;
  gl_FragColor = vec4(vec3(0.0), a);
}
`

function CloudShadowOverlay({ reducedMotion, intensityRef }: { reducedMotion: boolean; intensityRef: { current: number } }) {
  const mat = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: screenOverlayVert,
      fragmentShader: cloudShadowFrag,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.35 }
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false
    })
  }, [])

  useEffect(() => {
    return () => {
      mat.dispose()
    }
  }, [mat])

  useFrame((state) => {
    if (reducedMotion) return
    mat.uniforms.uTime.value = state.clock.getElapsedTime()
    mat.uniforms.uIntensity.value = intensityRef.current
  })

  if (reducedMotion) return null
  return <ScreenOverlay material={mat} distance={0.93} scale={1.18} renderOrder={1650} />
}

const lightningBoltsFrag = /* glsl */ `
precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform float uHue;
uniform float uSpeed;
uniform float uIntensity;
uniform float uSize;
uniform float uAspect;
uniform vec3 uXOffsets;

#define OCTAVE_COUNT 8

vec3 hsv2rgb(vec3 c) {
  vec3 rgb = clamp(abs(mod(c.x * 6.0 + vec3(0.0,4.0,2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return c.z * mix(vec3(1.0), rgb, c.y);
}

float hash11(float p) {
  p = fract(p * .1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

mat2 rotate2d(float theta) {
  float c = cos(theta);
  float s = sin(theta);
  return mat2(c, -s, s, c);
}

float noise(vec2 p) {
  vec2 ip = floor(p);
  vec2 fp = fract(p);
  float a = hash12(ip);
  float b = hash12(ip + vec2(1.0, 0.0));
  float c = hash12(ip + vec2(0.0, 1.0));
  float d = hash12(ip + vec2(1.0, 1.0));
  vec2 t = smoothstep(0.0, 1.0, fp);
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < OCTAVE_COUNT; i += 1) {
    value += amplitude * noise(p);
    p *= rotate2d(0.45);
    p *= 2.0;
    amplitude *= 0.5;
  }
  return value;
}

float bolt(vec2 uv, float xOffset, float t) {
  vec2 p = uv;
  p.x *= uAspect;
  p.x += xOffset;
  p += 2.0 * fbm(p * uSize + 0.8 * t * uSpeed) - 1.0;
  float dist = abs(p.x);
  return pow(mix(0.0, 0.065, hash11(t * uSpeed)) / max(0.001, dist), 1.0);
}

void main() {
  if (uIntensity <= 0.001) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec2 uv = 2.0 * vUv - 1.0;
  vec3 baseColor = hsv2rgb(vec3(uHue / 360.0, 0.7, 0.9));
  float t = uTime;

  float e = 0.0;
  e += bolt(uv, uXOffsets.x, t);
  e += bolt(uv, uXOffsets.y, t + 0.05);
  e += bolt(uv, uXOffsets.z, t + 0.11);

  float edge = smoothstep(0.98, 0.35, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
  vec3 col = baseColor * e * uIntensity * 0.75;
  gl_FragColor = vec4(col, 1.0 * edge);
}
`

function LightningBoltsOverlay({
  reducedMotion,
  intensityRef,
  hue,
  xOffsetsRef,
  speed,
  boltSize
}: {
  reducedMotion: boolean
  intensityRef: { current: number }
  hue: number
  xOffsetsRef: { current: Vector3 }
  speed: number
  boltSize: number
}) {
  const viewportSize = useThree((s) => s.size)

  const mat = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: screenOverlayVert,
      fragmentShader: lightningBoltsFrag,
      uniforms: {
        uTime: { value: 0 },
        uHue: { value: hue },
        uSpeed: { value: speed },
        uIntensity: { value: 0 },
        uSize: { value: boltSize },
        uAspect: { value: 1 },
        uXOffsets: { value: new Vector3(0, 0, 0) }
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      toneMapped: false
    })
  }, [hue, boltSize, speed])

  useEffect(() => {
    return () => {
      mat.dispose()
    }
  }, [mat])

  useFrame((state) => {
    if (reducedMotion) return
    mat.uniforms.uTime.value = state.clock.getElapsedTime()
    mat.uniforms.uIntensity.value = intensityRef.current
    mat.uniforms.uAspect.value = viewportSize.width / Math.max(1, viewportSize.height)
    mat.uniforms.uXOffsets.value.copy(xOffsetsRef.current)
  })

  if (reducedMotion) return null
  return <ScreenOverlay material={mat} distance={0.94} scale={1.18} renderOrder={2100} />
}

const auroraFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec3 uA;
uniform vec3 uB;
uniform float uIntensity;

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

void main() {
  vec2 uv = vUv;
  float t = uTime;

  float y = uv.y;
  float w = 0.16 + 0.04 * sin(t * 0.35);
  float band = smoothstep(w, 0.0, abs(y - 0.55));

  vec2 p = vec2(uv.x * 2.4, uv.y * 1.35);
  p += vec2(t * 0.03, -t * 0.012);
  float n = fbm(p * 2.2);
  float m = smoothstep(0.35, 0.95, n);

  float flow = 0.4 + 0.6 * smoothstep(0.0, 1.0, sin((uv.x + t * 0.08) * 6.283));
  vec3 col = mix(uA, uB, flow);

  float edge = smoothstep(0.95, 0.35, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
  float a = band * m * 0.12 * uIntensity * edge;
  gl_FragColor = vec4(col, a);
}
`

function AuroraOverlay({ quality, reducedMotion, intensityRef }: { quality: 'medium' | 'high'; reducedMotion: boolean; intensityRef: { current: number } }) {
  const mat = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: screenOverlayVert,
      fragmentShader: auroraFrag,
      uniforms: {
        uTime: { value: 0 },
        uA: { value: new Color('#6b5cff') },
        uB: { value: new Color('#ff7bd5') },
        uIntensity: { value: 0.8 }
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      toneMapped: false
    })
  }, [])

  useEffect(() => {
    return () => {
      mat.dispose()
    }
  }, [mat])

  useFrame((state) => {
    if (reducedMotion) return
    mat.uniforms.uTime.value = state.clock.getElapsedTime() * 0.85
    mat.uniforms.uIntensity.value = (quality === 'high' ? 1.0 : 0.82) * intensityRef.current
  })

  if (reducedMotion) return null
  return <ScreenOverlay material={mat} distance={0.98} scale={1.18} renderOrder={2040} />
}

const flashOverlayFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uColor;
uniform float uIntensity;
void main() {
  float edge = smoothstep(0.88, 0.25, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
  gl_FragColor = vec4(uColor, uIntensity * 0.85 * edge);
}
`

const wetLensFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec3 uColor;
uniform float uIntensity;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float droplet(vec2 uv, vec2 c, float r) {
  vec2 p = uv - c;
  p.x *= 1.0 + 0.25 * sin((c.y + c.x) * 19.0);
  p.y *= 1.0 + 0.18 * cos((c.x + c.y) * 23.0);
  float d = length(p);
  float body = smoothstep(r, r * 0.28, d);
  float spec = pow(max(0.0, 1.0 - d / max(0.0001, r)), 5.0);
  return body * 0.25 + spec * 0.85;
}

void main() {
  vec2 uv = vUv;
  float t = uTime;

  float a = 0.0;
  for (int i = 0; i < 14; i += 1) {
    float fi = float(i);
    vec2 seed = vec2(fi * 1.37, fi * 2.11);
    vec2 c = vec2(hash21(seed + 1.0), hash21(seed + 2.0));
    c.y = fract(c.y + t * (0.045 + 0.03 * hash21(seed + 3.0)));
    float r = 0.008 + 0.014 * hash21(seed + 4.0);
    a += droplet(uv, c, r);
  }

  float streak = 0.0;
  for (int j = 0; j < 5; j += 1) {
    float fj = float(j);
    float x = hash21(vec2(fj * 9.1, 2.2));
    float w = 0.006 + 0.007 * hash21(vec2(fj * 7.4, 9.3));
    float m = smoothstep(w, 0.0, abs(uv.x - x));
    float travel = fract(uv.y + t * (0.085 + 0.035 * fj));
    streak += m * smoothstep(0.0, 0.25, travel) * smoothstep(1.0, 0.72, travel);
  }

  float edge = smoothstep(0.82, 0.25, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
  float alpha = (a * 0.07 + streak * 0.05) * edge * uIntensity;
  gl_FragColor = vec4(uColor, alpha);
}
`

const frostFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec3 uColor;
uniform float uIntensity;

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

void main() {
  vec2 uv = vUv;
  vec2 p = uv * 2.0 - 1.0;
  float edge = smoothstep(0.42, 0.98, max(abs(p.x), abs(p.y)));
  float t = uTime;
  float n = fbm(p * 3.2 + vec2(t * 0.03, -t * 0.02));
  float crystals = smoothstep(0.52, 0.95, n);
  float alpha = edge * crystals * 0.22 * uIntensity;
  gl_FragColor = vec4(uColor, alpha);
}
`

function ScreenOverlay({ material, distance, scale, renderOrder }: { material: ShaderMaterial; distance: number; scale: number; renderOrder: number }) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const meshRef = useRef<Mesh>(null)
  const lastCameraRef = useRef<any>(null)

  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return

    const nextCamera = camera as any
    if (lastCameraRef.current === nextCamera) return

    if (lastCameraRef.current && mesh.parent === lastCameraRef.current) {
      lastCameraRef.current.remove(mesh)
    }

    nextCamera.add(mesh)
    lastCameraRef.current = nextCamera

    return () => {
      if (mesh.parent === nextCamera) nextCamera.remove(mesh)
      if (lastCameraRef.current === nextCamera) lastCameraRef.current = null
    }
  }, [camera])

  useFrame(() => {
    const mesh = meshRef.current
    if (!mesh) return

    mesh.position.set(0, 0, -distance)

    const aspect = size.width / Math.max(1, size.height)
    const fov = (camera as any).fov ?? 45
    const h = 2 * Math.tan((fov * Math.PI) / 360) * distance
    const w = h * aspect
    mesh.scale.set(w * scale, h * scale, 1)
  })

  return (
    <mesh ref={meshRef} frustumCulled={false} renderOrder={renderOrder}>
      <planeGeometry args={[1, 1, 1, 1]} />
      <primitive object={material} attach="material" />
    </mesh>
  )
}

type MeteorSim = {
  geometry: BufferGeometry
  material: LineBasicMaterial
  lines: BufferAttribute
  x: Float32Array
  y: Float32Array
  z: Float32Array
  vx: Float32Array
  vy: Float32Array
  vz: Float32Array
  life: Float32Array
  len: Float32Array
  count: number
}

function useMeteorSim(count: number): MeteorSim {
  return useMemo(() => {
    const x = new Float32Array(count)
    const y = new Float32Array(count)
    const z = new Float32Array(count)
    const vx = new Float32Array(count)
    const vy = new Float32Array(count)
    const vz = new Float32Array(count)
    const life = new Float32Array(count)
    const len = new Float32Array(count)

    const positions = new Float32Array(count * 2 * 3)

    for (let i = 0; i < count; i += 1) {
      life[i] = -Math.random() * 6
      len[i] = 0.6 + Math.random() * 1.6

      const j = i * 6
      positions[j + 0] = 0
      positions[j + 1] = 0
      positions[j + 2] = 0
      positions[j + 3] = 0
      positions[j + 4] = 0
      positions[j + 5] = 0
    }

    const geometry = new BufferGeometry()
    const lines = new BufferAttribute(positions, 3)
    geometry.setAttribute('position', lines)

    const material = new LineBasicMaterial({
      color: 0xb8a3ff,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: AdditiveBlending
    })

    return { geometry, material, lines, x, y, z, vx, vy, vz, life, len, count }
  }, [count])
}

function MeteorFX({ count, reducedMotion, flashRef }: { count: number; reducedMotion: boolean; flashRef?: { current: number } }) {
  const sim = useMeteorSim(count)

  useFrame((_, delta) => {
    if (reducedMotion) return
    const dt = Math.min(0.05, delta)
    const positions = sim.lines.array as Float32Array

    for (let i = 0; i < sim.count; i += 1) {
      sim.life[i] -= dt

      if (sim.life[i] <= 0) {
        const delay = -2 - Math.random() * 9
        if (sim.life[i] <= delay) {
          sim.life[i] = 1.2 + Math.random() * 0.9
          sim.x[i] = (Math.random() - 0.5) * 36
          sim.y[i] = 6 + Math.random() * 14
          sim.z[i] = -22 - Math.random() * 24
          sim.vx[i] = -6 - Math.random() * 7
          sim.vy[i] = -2.5 - Math.random() * 2.5
          sim.vz[i] = 1.8 + Math.random() * 2.5
          sim.len[i] = 0.8 + Math.random() * 2.0
          if (flashRef) flashRef.current = Math.min(0.55, flashRef.current + 0.22)
        }

        const j = i * 6
        positions[j + 0] = 0
        positions[j + 1] = 0
        positions[j + 2] = 0
        positions[j + 3] = 0
        positions[j + 4] = 0
        positions[j + 5] = 0
        continue
      }

      sim.x[i] += sim.vx[i] * dt
      sim.y[i] += sim.vy[i] * dt
      sim.z[i] += sim.vz[i] * dt

      const j = i * 6
      positions[j + 0] = sim.x[i]
      positions[j + 1] = sim.y[i]
      positions[j + 2] = sim.z[i]
      positions[j + 3] = sim.x[i] - sim.vx[i] * sim.len[i] * 0.08
      positions[j + 4] = sim.y[i] - sim.vy[i] * sim.len[i] * 0.08
      positions[j + 5] = sim.z[i] - sim.vz[i] * sim.len[i] * 0.08
    }

    sim.lines.needsUpdate = true
  })

  if (reducedMotion) return null
  return <lineSegments frustumCulled={false} geometry={sim.geometry} material={sim.material} />
}

function GalaxyWorldFX({ quality, reducedMotion, base }: { quality: 'medium' | 'high'; reducedMotion: boolean; base: JSX.Element }) {
  const nebulaIntensityRef = useRef(0)
  const auroraIntensityRef = useRef(0)
  const dimRef = useRef(0)

  useFrame((state, delta) => {
    if (reducedMotion) {
      nebulaIntensityRef.current = 0
      auroraIntensityRef.current = 0
      dimRef.current = 0
      return
    }

    const t = state.clock.getElapsedTime()
    const pulse = 0.65 + 0.35 * Math.sin(t * 0.18)
    nebulaIntensityRef.current = pulse
    auroraIntensityRef.current = 0.75 + 0.25 * Math.sin(t * 0.12)
    dimRef.current = 0.55
  })

  return (
    <group>
      {base}
      <GalaxyFX quality={quality} reducedMotion={reducedMotion} />
      <MeteorFX count={quality === 'high' ? 16 : 10} reducedMotion={reducedMotion} />
      <DimOverlay intensityRef={dimRef} />
      <AuroraOverlay quality={quality} reducedMotion={reducedMotion} intensityRef={auroraIntensityRef} />
      <NebulaOverlay quality={quality} reducedMotion={reducedMotion} intensityRef={nebulaIntensityRef} />
    </group>
  )
}

const worldGlowVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const worldGlowFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec3 uA;
uniform vec3 uB;
uniform float uIntensity;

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

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float edgeN = noise2(p * 3.6 + vec2(uTime * 0.06, -uTime * 0.045));
  float edgeWarp = (edgeN - 0.5) * 0.14;

  float disc = smoothstep(1.05, 0.18, r + edgeWarp);
  float soft = smoothstep(1.0, 0.28, r);

  float t = uTime;
  float n1 = fbm(p * 1.35 + vec2(t * 0.03, -t * 0.022));
  float n2 = fbm(p * 2.6 + vec2(-t * 0.02, t * 0.028));
  float swirl = smoothstep(0.25, 0.95, 0.6 * n1 + 0.55 * n2);

  float blobs = 0.0;
  blobs += smoothstep(0.92, 1.0, noise2(p * 3.5 + vec2(t * 0.06, t * 0.04)));
  blobs += smoothstep(0.93, 1.0, noise2(p * 4.8 + vec2(-t * 0.05, t * 0.03)));
  blobs *= 0.55;

  vec3 col = mix(uA, uB, smoothstep(-0.55, 0.65, p.x));
  float a = disc * (0.12 * soft + 0.22 * swirl + 0.18 * blobs) * uIntensity;
  a *= smoothstep(0.0, 0.22, 1.0 - abs(p.y));
  gl_FragColor = vec4(col, a);
}
`

const mistVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const mistFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec3 uColor;
uniform float uDensity;
uniform float uDepth;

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

void main() {
  vec2 p = vUv * 2.2 - 1.1;
  float r = length(p);
  float fade = smoothstep(1.05, 0.35, r);

  float t = uTime;
  float n = fbm(p * 2.0 + vec2(t * 0.03, -t * 0.02));
  float n2 = fbm(p * 3.6 + vec2(-t * 0.025, t * 0.03));
  float m = smoothstep(0.28, 0.9, 0.55 * n + 0.55 * n2);

  float depthFade = smoothstep(0.0, 1.0, uDepth);
  float a = fade * m * uDensity * (0.6 + 0.4 * depthFade);
  gl_FragColor = vec4(uColor, a);
}
`

function getWorldPalette(worldPreset: WorldPreset) {
  if (worldPreset === 'sunny') {
    return {
      a: new Color('#a584ff'),
      b: new Color('#ffb38a'),
      mist: new Color('#bba3ff'),
      dustA: '#ffd3a6',
      dustB: '#ffffff'
    }
  }

  if (worldPreset === 'rain') {
    return {
      a: new Color('#6a7dff'),
      b: new Color('#8ad1ff'),
      mist: new Color('#7c95c8'),
      dustA: '#a9c4ff',
      dustB: '#ffffff'
    }
  }

  if (worldPreset === 'snow') {
    return {
      a: new Color('#7aa0ff'),
      b: new Color('#d6e3ff'),
      mist: new Color('#b7caff'),
      dustA: '#d6e3ff',
      dustB: '#ffffff'
    }
  }

  return {
    a: new Color('#8a74ff'),
    b: new Color('#ff6ad5'),
    mist: new Color('#3d1b86'),
    dustA: '#8a74ff',
    dustB: '#4fc2ff'
  }
}

function StoryWorld({ quality, reducedMotion, worldPreset }: { quality: 'medium' | 'high'; reducedMotion: boolean; worldPreset: WorldPreset }) {
  const palette = useMemo(() => getWorldPalette(worldPreset), [worldPreset])
  const speed = reducedMotion ? 0 : worldPreset === 'galaxy' ? 0.85 : 0.6

  const showBackdrop = quality === 'high' && !reducedMotion && (worldPreset === 'rain' || worldPreset === 'snow' || worldPreset === 'galaxy')

  const glowMat = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: worldGlowVert,
      fragmentShader: worldGlowFrag,
      uniforms: {
        uTime: { value: 0 },
        uA: { value: palette.a.clone() },
        uB: { value: palette.b.clone() },
        uIntensity: { value: quality === 'high' ? 1.0 : 0.85 }
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      toneMapped: false
    })
  }, [palette, quality])

  const mistMats = useMemo(() => {
    const base = palette.mist.clone()
    const d0 = quality === 'high' ? 0.18 : 0.14
    const d1 = quality === 'high' ? 0.15 : 0.12
    const d2 = quality === 'high' ? 0.12 : 0.1

    return [
      new ShaderMaterial({
        vertexShader: mistVert,
        fragmentShader: mistFrag,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: base.clone() },
          uDensity: { value: d0 },
          uDepth: { value: 0.0 }
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        toneMapped: false
      }),
      new ShaderMaterial({
        vertexShader: mistVert,
        fragmentShader: mistFrag,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: base.clone().multiplyScalar(0.85) },
          uDensity: { value: d1 },
          uDepth: { value: 0.5 }
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        toneMapped: false
      }),
      new ShaderMaterial({
        vertexShader: mistVert,
        fragmentShader: mistFrag,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: base.clone().multiplyScalar(0.7) },
          uDensity: { value: d2 },
          uDepth: { value: 1.0 }
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        toneMapped: false
      })
    ]
  }, [palette, quality])

  useEffect(() => {
    return () => {
      glowMat.dispose()
      for (const m of mistMats) m.dispose()
    }
  }, [glowMat, mistMats])

  const mistPlanes = useMemo(() => {
    const layers: Array<{ key: string; x: number; y: number; z: number; sx: number; sy: number; rot: number; matIndex: number }> = []
    const counts = quality === 'high' ? [3, 2, 2] : [2, 2, 1]

    for (let layer = 0; layer < 3; layer += 1) {
      const baseZ = -18 - layer * 10
      for (let i = 0; i < counts[layer]; i += 1) {
        const x = (Math.random() - 0.5) * 28
        const y = (Math.random() - 0.5) * 16
        const z = baseZ - Math.random() * 8
        const sx = 14 + Math.random() * 16
        const sy = 8 + Math.random() * 9
        const rot = (Math.random() - 0.5) * 0.5
        layers.push({ key: `m-${layer}-${i}`, x, y, z, sx, sy, rot, matIndex: layer })
      }
    }

    return layers
  }, [quality])

  useEffect(() => {
    glowMat.uniforms.uA.value.copy(palette.a)
    glowMat.uniforms.uB.value.copy(palette.b)
    glowMat.uniforms.uIntensity.value = quality === 'high' ? 1.0 : 0.85

    const base = palette.mist
    const colors = [base.clone(), base.clone().multiplyScalar(0.85), base.clone().multiplyScalar(0.7)]
    const densities = [quality === 'high' ? 0.18 : 0.14, quality === 'high' ? 0.15 : 0.12, quality === 'high' ? 0.12 : 0.1]

    for (let i = 0; i < mistMats.length; i += 1) {
      mistMats[i].uniforms.uColor.value.copy(colors[i])
      mistMats[i].uniforms.uDensity.value = densities[i]
    }
  }, [glowMat, mistMats, palette, quality])

  useFrame((state) => {
    const t = state.clock.getElapsedTime() * speed
    glowMat.uniforms.uTime.value = t
    for (let i = 0; i < mistMats.length; i += 1) {
      mistMats[i].uniforms.uTime.value = t * (1.0 - i * 0.15)
    }
  })

  const dustCountA = quality === 'high' ? 220 : 150
  const dustCountB = quality === 'high' ? 190 : 120

  return (
    <group>
      {showBackdrop ? (
        <>
          <mesh position={[0, -3.1, -1.3]} rotation={[-1.05, 0, 0]} renderOrder={-10} frustumCulled={false}>
            <planeGeometry args={[90, 90, 1, 1]} />
            <primitive object={glowMat} attach="material" />
          </mesh>

          <group position={[0, 0, -30]}>
            {mistPlanes.map((p) => (
              <mesh
                key={p.key}
                position={[p.x, p.y, p.z]}
                rotation={[0, 0, p.rot]}
                renderOrder={-20 - p.matIndex}
                frustumCulled={false}
              >
                <planeGeometry args={[p.sx, p.sy, 1, 1]} />
                <primitive object={mistMats[p.matIndex]} attach="material" />
              </mesh>
            ))}
          </group>
        </>
      ) : null}

      <group position={[0, 0, -6]}>
        <Sparkles
          count={dustCountA}
          speed={reducedMotion ? 0 : 0.35}
          opacity={0.55}
          color={palette.dustA}
          size={quality === 'high' ? 1.7 : 1.35}
          scale={[36, 20, 26]}
          noise={[1.6, 1.1, 0.9]}
        />
        <Sparkles
          count={dustCountB}
          speed={reducedMotion ? 0 : 0.24}
          opacity={0.35}
          color={palette.dustB}
          size={quality === 'high' ? 1.4 : 1.2}
          scale={[32, 18, 24]}
          noise={[1.1, 1.6, 0.8]}
        />
      </group>
    </group>
  )
}

type RainSim = {
  geometry: BufferGeometry
  material: LineBasicMaterial
  lines: BufferAttribute
  x: Float32Array
  y: Float32Array
  z: Float32Array
  speed: Float32Array
  length: Float32Array
  count: number
  minY: number
  maxY: number
  halfX: number
  halfZ: number
}

function useRainSim(count: number): RainSim {
  return useMemo(() => {
    const halfX = 18
    const halfZ = 18
    const minY = -10
    const maxY = 16

    const x = new Float32Array(count)
    const y = new Float32Array(count)
    const z = new Float32Array(count)
    const speed = new Float32Array(count)
    const length = new Float32Array(count)

    const positions = new Float32Array(count * 2 * 3)

    for (let i = 0; i < count; i += 1) {
      x[i] = (Math.random() - 0.5) * halfX * 2
      z[i] = (Math.random() - 0.5) * halfZ * 2 - 4
      y[i] = minY + Math.random() * (maxY - minY)
      speed[i] = 11 + Math.random() * 9
      length[i] = 0.6 + Math.random() * 1.1

      const j = i * 6
      positions[j + 0] = x[i]
      positions[j + 1] = y[i]
      positions[j + 2] = z[i]
      positions[j + 3] = x[i]
      positions[j + 4] = y[i] - length[i]
      positions[j + 5] = z[i]
    }

    const geometry = new BufferGeometry()
    const lines = new BufferAttribute(positions, 3)
    geometry.setAttribute('position', lines)

    const material = new LineBasicMaterial({
      color: 0x8ad1ff,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: AdditiveBlending
    })

    return { geometry, material, lines, x, y, z, speed, length, count, minY, maxY, halfX, halfZ }
  }, [count])
}

function RainFX({ count, lightningRef }: { count: number; lightningRef?: { current: number } }) {
  const sim = useRainSim(count)

  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta)
    const positions = sim.lines.array as Float32Array

    const lightning = lightningRef?.current ?? 0
    sim.material.opacity = 0.16 + lightning * 0.34

    for (let i = 0; i < sim.count; i += 1) {
      sim.y[i] -= sim.speed[i] * dt

      if (sim.y[i] < sim.minY - sim.length[i] - 2) {
        sim.x[i] = (Math.random() - 0.5) * sim.halfX * 2
        sim.z[i] = (Math.random() - 0.5) * sim.halfZ * 2 - 4
        sim.y[i] = sim.maxY + Math.random() * 8
        sim.speed[i] = 11 + Math.random() * 9
        sim.length[i] = 0.6 + Math.random() * 1.1
      }

      const j = i * 6
      positions[j + 0] = sim.x[i]
      positions[j + 1] = sim.y[i]
      positions[j + 2] = sim.z[i]
      positions[j + 3] = sim.x[i]
      positions[j + 4] = sim.y[i] - sim.length[i]
      positions[j + 5] = sim.z[i]
    }

    sim.lines.needsUpdate = true
  })

  return <lineSegments frustumCulled={false} geometry={sim.geometry} material={sim.material} />
}

function RainWorldFX({ quality, reducedMotion, base }: { quality: 'medium' | 'high'; reducedMotion: boolean; base: JSX.Element }) {
  const lightningRef = useRef(0)
  const boltIntensityRef = useRef(0)
  const boltXOffsetsRef = useRef(new Vector3(0, 0, 0))
  const boltsUntilRef = useRef(0)
  const dimRef = useRef(0)
  const cloudRef = useRef(0)
  const nextFlashRef = useRef(0)
  const phaseRef = useRef<'idle' | 'flash' | 'gap' | 'flash2' | 'fade'>('idle')
  const phaseTRef = useRef(0)

  useFrame((state, delta) => {
    if (reducedMotion) {
      lightningRef.current = 0
      return
    }

    const t = state.clock.getElapsedTime()
    if (nextFlashRef.current === 0) nextFlashRef.current = t + 3.5 + Math.random() * 7

    if (phaseRef.current === 'idle' && t >= nextFlashRef.current) {
      phaseRef.current = 'flash'
      phaseTRef.current = 0.12 + Math.random() * 0.1
      lightningRef.current = 1
      boltsUntilRef.current = t + 0.22
      boltXOffsetsRef.current.set((Math.random() - 0.5) * 0.55, (Math.random() - 0.5) * 0.55, (Math.random() - 0.5) * 0.55)
      return
    }

    if (phaseRef.current === 'flash') {
      phaseTRef.current = Math.max(0, phaseTRef.current - delta)
      lightningRef.current = 0.9 + 0.1 * Math.sin(t * 36)
      if (phaseTRef.current <= 0) {
        phaseRef.current = 'gap'
        phaseTRef.current = 0.16 + Math.random() * 0.12
      }
      return
    }

    if (phaseRef.current === 'gap') {
      phaseTRef.current = Math.max(0, phaseTRef.current - delta)
      lightningRef.current = Math.max(0, lightningRef.current - delta * 4)
      if (phaseTRef.current <= 0) {
        phaseRef.current = 'flash2'
        phaseTRef.current = 0.08 + Math.random() * 0.08
      }
      return
    }

    if (phaseRef.current === 'flash2') {
      phaseTRef.current = Math.max(0, phaseTRef.current - delta)
      lightningRef.current = 0.85 + 0.15 * Math.sin(t * 44)
      if (phaseTRef.current <= 0) {
        phaseRef.current = 'fade'
        phaseTRef.current = 0.55
      }
      boltsUntilRef.current = Math.max(boltsUntilRef.current, t + 0.18)
      return
    }

    if (phaseRef.current === 'fade') {
      phaseTRef.current = Math.max(0, phaseTRef.current - delta)
      lightningRef.current = Math.max(0, lightningRef.current - delta * 2.2)
      if (phaseTRef.current <= 0) {
        phaseRef.current = 'idle'
        nextFlashRef.current = t + 5.5 + Math.random() * 12
      }
    }

    boltIntensityRef.current = t < boltsUntilRef.current ? 1 : Math.max(0, boltIntensityRef.current - delta * 8)
    dimRef.current = 0.42 - lightningRef.current * 0.25
    cloudRef.current = 0.58 - lightningRef.current * 0.08
  })

  if (reducedMotion) {
    return (
      <group>
        {base}
        <RainFX count={quality === 'high' ? 360 : 220} />
      </group>
    )
  }

  return (
    <group>
      {base}
      <RainFX count={quality === 'high' ? 360 : 220} lightningRef={lightningRef} />
      <DimOverlay intensityRef={dimRef} />
      <CloudShadowOverlay reducedMotion={reducedMotion} intensityRef={cloudRef} />
      <Sparkles
        count={quality === 'high' ? 140 : 95}
        speed={0.12}
        opacity={0.12}
        color={0x8aa2d6}
        size={quality === 'high' ? 3.8 : 3.2}
        scale={[34, 18, 26]}
        noise={[0.5, 0.45, 0.4]}
      />
      <WetLensOverlay quality={quality} reducedMotion={reducedMotion} />
      <LightningBoltsOverlay
        reducedMotion={reducedMotion}
        intensityRef={boltIntensityRef}
        hue={225}
        speed={1.1}
        boltSize={1.15}
        xOffsetsRef={boltXOffsetsRef}
      />
      <FlashOverlay color={'#cfe6ff'} intensityRef={lightningRef} />
    </group>
  )
}

type SnowSim = {
  geometry: BufferGeometry
  material: PointsMaterial
  points: BufferAttribute
  x: Float32Array
  y: Float32Array
  z: Float32Array
  vx: Float32Array
  vy: Float32Array
  vz: Float32Array
  count: number
  minY: number
  maxY: number
  halfX: number
  halfZ: number
}

function useSnowSim(count: number, size: number): SnowSim {
  return useMemo(() => {
    const halfX = 19
    const halfZ = 19
    const minY = -10
    const maxY = 16

    const x = new Float32Array(count)
    const y = new Float32Array(count)
    const z = new Float32Array(count)
    const vx = new Float32Array(count)
    const vy = new Float32Array(count)
    const vz = new Float32Array(count)

    const positions = new Float32Array(count * 3)

    for (let i = 0; i < count; i += 1) {
      x[i] = (Math.random() - 0.5) * halfX * 2
      z[i] = (Math.random() - 0.5) * halfZ * 2 - 4
      y[i] = minY + Math.random() * (maxY - minY)

      vx[i] = (Math.random() - 0.5) * 0.65
      vy[i] = 0.6 + Math.random() * 1.2
      vz[i] = (Math.random() - 0.5) * 0.35

      const j = i * 3
      positions[j + 0] = x[i]
      positions[j + 1] = y[i]
      positions[j + 2] = z[i]
    }

    const geometry = new BufferGeometry()
    const points = new BufferAttribute(positions, 3)
    geometry.setAttribute('position', points)

    const material = new PointsMaterial({
      color: 0xffffff,
      size,
      transparent: true,
      opacity: 0.32,
      depthWrite: false
    })

    return { geometry, material, points, x, y, z, vx, vy, vz, count, minY, maxY, halfX, halfZ }
  }, [count, size])
}

function SnowFX({ count, size, gustRef }: { count: number; size: number; gustRef?: { current: number } }) {
  const sim = useSnowSim(count, size)

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta)
    const positions = sim.points.array as Float32Array
    const t = state.clock.getElapsedTime()

    const gust = gustRef?.current ?? 0

    for (let i = 0; i < sim.count; i += 1) {
      sim.y[i] -= sim.vy[i] * dt
      sim.x[i] += (sim.vx[i] + Math.sin(t * 0.7 + i) * 0.12 + gust * 2.2) * dt
      sim.z[i] += (sim.vz[i] + Math.cos(t * 0.5 + i) * 0.08) * dt

      if (sim.y[i] < sim.minY - 2) {
        sim.x[i] = (Math.random() - 0.5) * sim.halfX * 2
        sim.z[i] = (Math.random() - 0.5) * sim.halfZ * 2 - 4
        sim.y[i] = sim.maxY + Math.random() * 8
        sim.vx[i] = (Math.random() - 0.5) * 0.65
        sim.vy[i] = 0.6 + Math.random() * 1.2
        sim.vz[i] = (Math.random() - 0.5) * 0.35
      }

      const j = i * 3
      positions[j + 0] = sim.x[i]
      positions[j + 1] = sim.y[i]
      positions[j + 2] = sim.z[i]
    }

    sim.points.needsUpdate = true
  })

  return <points frustumCulled={false} geometry={sim.geometry} material={sim.material} />
}

function SnowWorldFX({ quality, reducedMotion, base }: { quality: 'medium' | 'high'; reducedMotion: boolean; base: JSX.Element }) {
  const gustRef = useRef(0)
  const whiteoutRef = useRef(0)
  const frostIntensityRef = useRef(0)
  const dimRef = useRef(0)
  const nextGustRef = useRef(0)
  const gustUntilRef = useRef(0)

  useFrame((state, delta) => {
    if (reducedMotion) {
      gustRef.current = 0
      whiteoutRef.current = 0
      return
    }

    const t = state.clock.getElapsedTime()
    if (nextGustRef.current === 0) nextGustRef.current = t + 4.5 + Math.random() * 7

    if (gustUntilRef.current === 0 && t >= nextGustRef.current) {
      gustUntilRef.current = t + 0.9 + Math.random() * 0.7
      gustRef.current = 1
    }

    if (gustUntilRef.current > 0) {
      if (t < gustUntilRef.current) {
        gustRef.current = Math.max(gustRef.current, 0.75 + 0.25 * Math.sin(t * 9.0))
      } else {
        gustUntilRef.current = 0
        nextGustRef.current = t + 5.5 + Math.random() * 10
      }
    }

    gustRef.current = Math.max(0, gustRef.current - delta * 0.75)
    frostIntensityRef.current = 0.18 + gustRef.current * 0.45
    whiteoutRef.current = Math.max(0, (gustRef.current - 0.68) * 0.35)
    dimRef.current = 0.4
  })

  if (reducedMotion) return base

  return (
    <group>
      {base}
      <SnowFX count={quality === 'high' ? 900 : 620} size={quality === 'high' ? 0.095 : 0.082} gustRef={gustRef} />
      <DimOverlay intensityRef={dimRef} />
      <Sparkles
        count={quality === 'high' ? 85 : 55}
        speed={0.18}
        opacity={0.08}
        color={0xffffff}
        size={quality === 'high' ? 1.8 : 1.5}
        scale={[30, 18, 26]}
        noise={[1.4, 1.0, 0.9]}
      />
      <FrostOverlay quality={quality} reducedMotion={reducedMotion} intensityRef={frostIntensityRef} />
      <FlashOverlay color={'#ffffff'} intensityRef={whiteoutRef} />
    </group>
  )
}

function SunnyFX({ quality, reducedMotion }: { quality: 'medium' | 'high'; reducedMotion: boolean }) {
  const [breakActive, setBreakActive] = useState(false)
  const nextBreakRef = useRef(0)
  const breakUntilRef = useRef(0)

  const sunMat = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: screenOverlayVert,
      fragmentShader: sunShaftFrag,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new Color('#ffe2c2') },
        uIntensity: { value: 1 },
        uOrigin: { value: new Vector2(0.18, 0.84) }
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      toneMapped: false
    })
  }, [])

  useEffect(() => {
    return () => {
      sunMat.dispose()
    }
  }, [sunMat])

  useFrame((state) => {
    if (reducedMotion) return
    const t = state.clock.getElapsedTime()
    sunMat.uniforms.uTime.value = t

    if (nextBreakRef.current === 0) {
      nextBreakRef.current = t + 5 + Math.random() * 9
    }

    if (!breakActive && t >= nextBreakRef.current) {
      setBreakActive(true)
      breakUntilRef.current = t + 1.4 + Math.random() * 1.1
    }

    if (breakActive && t >= breakUntilRef.current) {
      setBreakActive(false)
      nextBreakRef.current = t + 6 + Math.random() * 10
    }

    const base = quality === 'high' ? 1.0 : 0.82
    const bump = breakActive ? 0.42 : 0.0
    sunMat.uniforms.uIntensity.value = base + bump
  })

  const pollenCount = quality === 'high' ? 160 : 110
  const pollenSpeed = reducedMotion ? 0 : quality === 'high' ? 0.35 : 0.22

  return (
    <group>
      {!reducedMotion ? <ScreenOverlay material={sunMat} distance={1.1} scale={1.18} renderOrder={2000} /> : null}
      <Sparkles
        count={pollenCount}
        speed={pollenSpeed}
        opacity={0.28}
        color={0xfff0d9}
        size={quality === 'high' ? 1.45 : 1.15}
        scale={[30, 18, 30]}
        noise={[1, 1, 0.7]}
      />
      <Sparkles
        count={quality === 'high' ? 70 : 45}
        speed={reducedMotion ? 0 : 0.12}
        opacity={0.22}
        color={0xffffff}
        size={quality === 'high' ? 2.0 : 1.6}
        scale={[18, 10, 18]}
        noise={[0.8, 1.0, 0.8]}
      />
    </group>
  )
}

function GalaxyFX({ quality, reducedMotion }: { quality: 'medium' | 'high'; reducedMotion: boolean }) {
  if (reducedMotion) return null
  if (quality !== 'high') return null
  const speed = 0.25

  return (
    <group>
      <Sparkles
        count={90}
        speed={speed}
        opacity={0.06}
        color={0x8a74ff}
        size={1.45}
        scale={[44, 26, 44]}
        noise={[1.3, 1.6, 1.15]}
      />
    </group>
  )
}

export function WorldFX() {
  const quality = useLifeCanvasStore((s) => s.ui.qualityTier)
  const reducedMotion = useLifeCanvasStore((s) => s.ui.reducedMotion)
  const worldPreset = useLifeCanvasStore((s) => s.ui.worldPreset)

  if (quality === 'low') return null

  const base = <StoryWorld quality={quality} reducedMotion={reducedMotion} worldPreset={worldPreset} />

  if (worldPreset === 'rain') {
    return <RainWorldFX quality={quality} reducedMotion={reducedMotion} base={base} />
  }

  if (worldPreset === 'snow') {
    return <SnowWorldFX quality={quality} reducedMotion={reducedMotion} base={base} />
  }

  if (worldPreset === 'sunny') {
    return (
      <group>
        {base}
        <SunnyFX quality={quality} reducedMotion={reducedMotion} />
      </group>
    )
  }

  if (worldPreset === 'galaxy') {
    return <GalaxyWorldFX quality={quality} reducedMotion={reducedMotion} base={base} />
  }

  return base
}
