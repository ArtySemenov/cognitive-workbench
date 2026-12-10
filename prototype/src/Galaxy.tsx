import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CameraControls, Html, Line, Stars } from '@react-three/drei'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { useControls } from 'leva'
import type { Graph, MethodId, Placed } from './types'
import type { Layout } from './layout'
import { reduceMotion, useUI } from './store'

const STATION_COLOR = '#E6E2F5'
const QUESTION_COLOR = '#FFF4E0'

/* ---------- Nebula: a slow, soft gradient sphere far behind everything ---------- */

const nebulaVert = /* glsl */ `
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

const nebulaFrag = /* glsl */ `
uniform float uStrength;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main() {
  vec3 d = vDir;
  vec3 base = mix(vec3(0.012, 0.014, 0.040), vec3(0.030, 0.024, 0.075), d.y * 0.5 + 0.5);
  float a = pow(fbm(d * 2.1), 3.0);
  float b = pow(fbm(d * 3.3 + 7.0), 3.2);
  float c = pow(fbm(d * 1.4 - 3.0), 4.0);
  vec3 col = base
    + vec3(0.20, 0.11, 0.40) * a * 0.9 * uStrength
    + vec3(0.04, 0.20, 0.30) * b * 0.8 * uStrength
    + vec3(0.30, 0.10, 0.22) * c * 0.7 * uStrength;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`

function Nebula({ strength }: { strength: number }) {
  const uniforms = useMemo(() => ({ uStrength: { value: strength } }), [])
  uniforms.uStrength.value = strength
  return (
    <mesh>
      <sphereGeometry args={[900, 48, 32]} />
      <shaderMaterial side={THREE.BackSide} depthWrite={false} vertexShader={nebulaVert} fragmentShader={nebulaFrag} uniforms={uniforms} />
    </mesh>
  )
}

/* ---------- Orbs: one draw call for every node, soft glow in the shader ---------- */

const orbVert = /* glsl */ `
attribute vec3 color;
attribute float size;
attribute float shape;
attribute float phase;
attribute float alpha;
uniform float uTime, uScale, uBreath, uMaxPx;
varying vec3 vColor; varying float vShape; varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float breathe = 1.0 + uBreath * sin(uTime * 0.7 + phase);
  gl_PointSize = min(size * uScale * breathe / -mv.z, uMaxPx);
  gl_Position = projectionMatrix * mv;
  vColor = color; vShape = shape; vAlpha = alpha;
}`

const orbFrag = /* glsl */ `
uniform float uGlow;
varying vec3 vColor; varying float vShape; varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float core; float halo;
  if (vShape < 0.5) {            // evidence: a solid orb with a soft halo
    core = smoothstep(0.30, 0.24, r);
    halo = pow(1.0 - r, 2.4) * uGlow;
  } else if (vShape < 1.5) {     // report, insight, search: a pale ring
    core = smoothstep(0.05, 0.0, abs(r - 0.26)) * 0.9;
    halo = pow(1.0 - r, 3.0) * 0.45 * uGlow;
  } else if (vShape < 2.5) {     // study: a planet with a thin orbit ring
    core = smoothstep(0.20, 0.15, r) + smoothstep(0.03, 0.0, abs(r - 0.42)) * 0.55;
    halo = pow(1.0 - r, 2.6) * 0.8 * uGlow;
  } else {                       // the question: a star with soft spikes
    float spikes = (smoothstep(0.035, 0.0, abs(p.x)) + smoothstep(0.035, 0.0, abs(p.y))) * pow(1.0 - r, 2.0);
    core = smoothstep(0.16, 0.10, r) + spikes * 0.8;
    halo = pow(1.0 - r, 1.8) * uGlow;
  }
  // Light shading on the orb so it reads as a sphere, not a disc.
  float shade = 0.75 + 0.35 * (1.0 - length(p - vec2(-0.1, 0.12)) / 0.3);
  vec3 col = vColor * halo * 0.8 + mix(vColor, vec3(1.0), 0.08) * core * clamp(shade, 0.6, 1.05);
  gl_FragColor = vec4(col * vAlpha, 1.0);
  #include <colorspace_fragment>
}`

export type Vis = 'hidden' | 'dim' | 'normal'
export function visibility(n: Placed, st: { showLeftOut: boolean; showConnections: boolean; hiddenMethods: MethodId[] }): Vis {
  if (n.direction === 'left-out' && !st.showLeftOut) return 'hidden'
  const station = n.kind === 'report' || n.kind === 'insight' || n.kind === 'search'
  if ((station || n.direction === 'context') && !st.showConnections) return 'hidden'
  if (n.method && st.hiddenMethods.includes(n.method)) return 'dim'
  return 'normal'
}
const useVisState = () => ({
  showLeftOut: useUI((s) => s.showLeftOut),
  showConnections: useUI((s) => s.showConnections),
  hiddenMethods: useUI((s) => s.hiddenMethods),
})

function Orbs({ graph, lay, glow, orbSize, breath }: { graph: Graph; lay: Layout; glow: number; orbSize: number; breath: number }) {
  const { size, viewport, camera } = useThree()
  const hovered = useUI((s) => s.hovered)
  const selected = useUI((s) => s.selected)
  const vs = useVisState()
  const methodColor = useMemo(() => new Map(graph.methods.map((m) => [m.id, new THREE.Color(m.color)])), [graph])
  const all = lay.nodes

  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const n = all.length
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(all.flatMap((d) => [d.x, d.y, d.z])), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(n), 1))
    g.setAttribute('shape', new THREE.BufferAttribute(new Float32Array(n), 1))
    g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(n), 1))
    g.setAttribute('phase', new THREE.BufferAttribute(new Float32Array(all.map(() => Math.random() * 6.28)), 1))
    return g
  }, [all])

  useEffect(() => {
    const col = geom.getAttribute('color') as THREE.BufferAttribute
    const sz = geom.getAttribute('size') as THREE.BufferAttribute
    const sh = geom.getAttribute('shape') as THREE.BufferAttribute
    const al = geom.getAttribute('alpha') as THREE.BufferAttribute
    const station = new THREE.Color(STATION_COLOR)
    const star = new THREE.Color(QUESTION_COLOR)
    all.forEach((d, i) => {
      let c = station, s = 7, shape = 1, a = 0.75
      if (d.kind === 'question') { c = star; s = 19; shape = 3; a = 1 }
      else if (d.kind === 'study') { c = methodColor.get(d.method!) ?? station; s = 15; shape = 2; a = 0.9 }
      else if (d.kind === 'passage') {
        c = methodColor.get(d.method!) ?? station
        shape = 0
        const w = d.weight ?? 0.3
        s = 5 + w * 7
        a = 0.55 + w * 0.45
        if (d.direction === 'context') { s = 4.5; a = 0.35 }
        if (d.direction === 'left-out') { s = 3.5; a = 0.3 }
      }
      const v = visibility(d, vs)
      if (v === 'hidden') a = 0
      if (v === 'dim') a *= 0.12
      if (v === 'normal' && (d.id === hovered || d.id === selected)) { s *= 1.15; a = Math.min(1, a + 0.15) }
      col.setXYZ(i, c.r, c.g, c.b)
      sz.setX(i, s * orbSize)
      sh.setX(i, shape)
      al.setX(i, a)
    })
    col.needsUpdate = sz.needsUpdate = sh.needsUpdate = al.needsUpdate = true
  }, [all, geom, methodColor, hovered, selected, vs.showLeftOut, vs.showConnections, vs.hiddenMethods, orbSize])

  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uScale: { value: 1 }, uBreath: { value: 0 }, uGlow: { value: 1 }, uMaxPx: { value: 120 } }), [])
  const fov = (camera as THREE.PerspectiveCamera).fov
  uniforms.uScale.value = (size.height * viewport.dpr) / (2 * Math.tan((fov * Math.PI) / 360))
  uniforms.uGlow.value = glow
  uniforms.uMaxPx.value = 110 * viewport.dpr
  uniforms.uBreath.value = reduceMotion ? 0 : breath
  useFrame((_, dt) => { uniforms.uTime.value += dt })

  return (
    <points geometry={geom} frustumCulled={false}>
      <shaderMaterial vertexShader={orbVert} fragmentShader={orbFrag} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

/* ---------- Topic nebulae: a soft cloud behind each topic, tinted by the methods inside it ---------- */

const cloudVert = /* glsl */ `
attribute vec3 color;
attribute float size;
attribute float seed;
attribute float alpha;
uniform float uScale;
varying vec3 vColor; varying float vSeed; varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = min(size * uScale / -mv.z, 900.0);
  gl_Position = projectionMatrix * mv;
  vColor = color; vSeed = seed; vAlpha = alpha;
}`

const cloudFrag = /* glsl */ `
uniform float uTime, uStrength;
varying vec3 vColor; varying float vSeed; varying float vAlpha;
// Hash without sin(): sin-based hashes lose precision on many GPUs and return garbage.
float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.1 + 3.7; a *= 0.5; } return v; }
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  vec2 q = p * 1.8 + vSeed * 17.0 + vec2(uTime * 0.012, -uTime * 0.008);
  float n = clamp(fbm(q + fbm(q * 1.3)), 0.0, 1.0);   // a little domain warp for wispy edges
  float fall = pow(1.0 - smoothstep(0.0, 1.0, r), 1.6);
  // Faint added light with a hard cap: it can never go black, and overlapping clouds
  // stay well below white and below the bloom threshold.
  float a = clamp(fall * (0.25 + 1.1 * n * n) * vAlpha * uStrength, 0.0, 0.1);
  gl_FragColor = vec4(vColor * a, 1.0);
  #include <colorspace_fragment>
}`

function TopicNebulae({ graph, lay, strength }: { graph: Graph; lay: Layout; strength: number }) {
  const { size, viewport, camera } = useThree()
  const vs = useVisState()
  const selected = useUI((s) => s.selected)
  const sel = selected ? lay.byId.get(selected) : undefined
  const methodColor = useMemo(() => new Map(graph.methods.map((m) => [m.id, new THREE.Color(m.color)])), [graph])
  const blobs = useMemo(() => {
    const out: { x: number; y: number; z: number; color: THREE.Color; size: number; base: number; member?: Placed; topic: string }[] = []
    for (const t of lay.topics) {
      out.push({ ...t.centre, color: new THREE.Color('#B9B2E8'), size: 85, base: 0.35, topic: t.id })
      for (const m of t.members) out.push({ x: m.x, y: m.y, z: m.z, color: methodColor.get(m.method!) ?? new THREE.Color('#fff'), size: 46, base: 0.4, member: m, topic: t.id })
    }
    return out
  }, [lay, methodColor])
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(blobs.flatMap((b) => [b.x, b.y, b.z])), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(blobs.flatMap((b) => [b.color.r, b.color.g, b.color.b])), 3))
    g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(blobs.map((b) => b.size)), 1))
    g.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(blobs.map((_, i) => (i * 0.6180339) % 1)), 1))
    g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(blobs.length), 1))
    return g
  }, [blobs])
  useEffect(() => {
    const al = geom.getAttribute('alpha') as THREE.BufferAttribute
    blobs.forEach((b, i) => {
      let a = b.base
      if (b.member && visibility(b.member, vs) === 'dim') a *= 0.15
      if (sel?.position && sel.position === b.topic) a *= 1.6
      al.setX(i, a)
    })
    al.needsUpdate = true
  }, [blobs, geom, vs.hiddenMethods, vs.showLeftOut, vs.showConnections, sel])
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uScale: { value: 1 }, uStrength: { value: 1 } }), [])
  uniforms.uScale.value = (size.height * viewport.dpr) / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
  uniforms.uStrength.value = strength
  useFrame((_, dt) => { if (!reduceMotion) uniforms.uTime.value += dt })
  return (
    <points geometry={geom} frustumCulled={false} renderOrder={-1}>
      <shaderMaterial vertexShader={cloudVert} fragmentShader={cloudFrag} uniforms={uniforms} transparent depthWrite={false} depthTest={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

/* ---------- Lines ---------- */

interface Seg { key: string; a: Placed; b: Placed; color: string; opacity: number; width: number; dashed?: boolean }

function Links({ graph, lay, strongFrom, spokes }: { graph: Graph; lay: Layout; strongFrom: number; spokes: boolean }) {
  const vs = useVisState()
  const selected = useUI((s) => s.selected)
  const methodColor = useMemo(() => new Map(graph.methods.map((m) => [m.id, m.color])), [graph])
  const sel = selected ? lay.byId.get(selected) : undefined

  const segs: Seg[] = []
  const factor = (a: Placed, b: Placed, base: number) => {
    const va = visibility(a, vs), vb = visibility(b, vs)
    if (va === 'hidden' || vb === 'hidden') return 0
    const touches = selected && (a.id === selected || b.id === selected)
    let o = base * (touches ? 3 : selected ? 0.6 : 1)
    if (va === 'dim' || vb === 'dim') o *= 0.15
    return Math.min(o, 0.9)
  }

  // Spokes: each quote to the centre of its topic. Membership, not a link between quotes.
  if (spokes) {
    for (const t of lay.topics) {
      const c = { ...t.centre, id: `topic:${t.id}`, kind: 'question' } as Placed
      const inSel = sel?.position === t.id
      for (const m of t.members) {
        segs.push({ key: `k-${m.id}`, a: m, b: c, color: '#F4F1FF', opacity: factor(m, m, inSel ? 0.45 : 0.16), width: 1 })
      }
    }
  }
  // Where each quote came from: quote to study, in the method colour.
  for (const n of lay.nodes) {
    if (n.kind !== 'passage' || !n.study) continue
    const st = lay.byId.get(n.study)!
    // Only strong evidence shows its source at rest; the rest when you select it or its study.
    const related = selected === n.id || selected === n.study
    const strong = n.kept && (n.weight ?? 0) >= strongFrom
    if (!strong && !related) continue
    segs.push({ key: `s-${n.id}`, a: n, b: st, color: methodColor.get(n.method!) ?? '#fff', opacity: factor(n, st, related ? 0.3 : 0.09), width: related ? 1.4 : 1 })
  }
  // Where it has been used: reports, insights and searches to the quotes they cite.
  for (const l of graph.links) {
    if (l.type === 'similar') continue
    const a = lay.byId.get(l.source), b = lay.byId.get(l.target)
    if (!a || !b) continue
    const mis = l.verdict === 'misframed'
    segs.push({ key: `l-${l.source}-${l.target}`, a, b, color: mis ? '#E0787A' : '#CFC8EE', opacity: factor(a, b, mis ? 0.4 : 0.08), width: selected && (l.source === selected || l.target === selected) ? 1.5 : 1 })
  }

  return (
    <group>
      {segs.filter((s) => s.opacity > 0.001).map((s) => (
        <Line key={s.key} points={[[s.a.x, s.a.y, s.a.z], [s.b.x, s.b.y, s.b.z]]} color={s.color} transparent opacity={s.opacity}
          lineWidth={s.width} dashed={s.dashed} depthWrite={false} />
      ))}
    </group>
  )
}

/* ---------- Flat labels over the scene ---------- */

function shortText(n: Placed) {
  const t = n.kind === 'passage' ? n.text ?? '' : n.title ?? ''
  return t.length > 120 ? t.slice(0, 118).trimEnd() + '…' : t
}

export const KIND_LABEL: Record<string, string> = { insight: 'Insight', report: 'Report', search: 'Earlier search', study: 'Study', question: 'Your question' }

function Labels({ graph, lay }: { graph: Graph; lay: Layout }) {
  const hovered = useUI((s) => s.hovered)
  const selected = useUI((s) => s.selected)
  const studies = useMemo(() => new Map(graph.studies.map((s) => [s.id, s])), [graph])
  const methods = useMemo(() => new Map(graph.methods.map((m) => [m.id, m])), [graph])
  const ids = [...new Set([selected, hovered].filter(Boolean) as string[])]
  const fixed = [
    ...lay.sides.map((s) => ({ key: s.label, pos: [s.x, s.y, s.z], cls: 'side-label', text: s.label })),
    ...lay.years.map((y) => ({ key: `y-${y.label}`, pos: [y.x, y.y, y.z], cls: 'cluster-label', text: y.label })),
    ...lay.anchors.map((a) => ({ key: a.id, pos: [a.x, a.y, a.z], cls: 'pos-label', text: a.label })),
    { key: 'q', pos: [0, 10, 0], cls: 'q-label', text: graph.question.text },
  ]

  return (
    <>
      {/* The first drei <Html> in the scene never reaches the page (a mount race), so an empty one goes first. */}
      <Html position={[0, 0, 0]} style={{ display: 'none' }}><span /></Html>
      {fixed.map((f) => (
        <Html key={f.key} position={f.pos as [number, number, number]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className={f.cls}>{f.text}</div>
        </Html>
      ))}
      {ids.map((id) => {
        const n = lay.byId.get(id)
        if (!n || n.kind === 'question') return null
        const m = n.method ? methods.get(n.method) : undefined
        const st = n.study ? studies.get(n.study) : undefined
        const meta = n.kind === 'passage' ? `${m?.label ?? ''} · ${n.participant ?? ''} · ${st?.date ?? ''}`
          : n.kind === 'study' ? `Study · ${m?.label ?? ''} · ${n.date ?? ''}` : `${KIND_LABEL[n.kind]} · ${n.date ?? ''}`
        return (
          <Html key={id} position={[n.x, n.y, n.z]} zIndexRange={[20, 10]} style={{ pointerEvents: 'none' }}>
            <div className={`target ${id === selected ? 'is-selected' : ''}`} />
            {(
              <div className="orb-label">
                <div className="orb-meta">
                  {m ? <span className="dot" style={{ background: m.color }} /> : null}
                  {meta}
                </div>
                <div className="orb-text">{n.kind === 'passage' ? `“${shortText(n)}”` : n.kind === 'study' ? graph.studies.find((x) => x.id === n.id)?.title : shortText(n)}</div>
              </div>
            )}
          </Html>
        )
      })}
    </>
  )
}

/* ---------- Navigation: snap to the nearest orb on screen, click to fly ---------- */

export const HOME = { pos: [-40, -14, 345] as const, target: [-40, -40, 0] as const }

function Navigator({ lay }: { lay: Layout }) {
  const { camera, gl } = useThree()
  const controls = useRef<CameraControls>(null)
  const setHovered = useUI((s) => s.setHovered)
  const select = useUI((s) => s.select)
  const selected = useUI((s) => s.selected)
  const homeTick = useUI((s) => s.homeTick)
  const vs = useVisState()

  const pickable = useMemo(() => lay.nodes.filter((n) => visibility(n, vs) === 'normal'), [lay, vs.showLeftOut, vs.showConnections, vs.hiddenMethods])

  // Kept evidence in reading order, for keyboard stepping.
  const order = useMemo(
    () => lay.nodes.filter((n) => n.kind === 'passage' && n.kept).sort((a, b) => (a.position ?? '').localeCompare(b.position ?? '') || b.y - a.y),
    [lay],
  )

  useEffect(() => {
    const el = gl.domElement
    const v = new THREE.Vector3()
    let down: { x: number; y: number } | null = null
    const nearest = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      let best: string | null = null
      let bestD = 34 // px: a generous target, so you never have to hit a pixel
      for (const n of pickable) {
        v.set(n.x, n.y, n.z).project(camera)
        if (v.z > 1) continue
        const sx = (v.x * 0.5 + 0.5) * r.width + r.left
        const sy = (-v.y * 0.5 + 0.5) * r.height + r.top
        const d = Math.hypot(sx - e.clientX, sy - e.clientY)
        if (d < bestD) { bestD = d; best = n.id }
      }
      return best
    }
    const onMove = (e: PointerEvent) => {
      const id = nearest(e)
      setHovered(id)
      el.style.cursor = id ? 'pointer' : 'grab'
    }
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY } }
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return
      select(nearest(e))
    }
    const onLeave = () => setHovered(null)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointerleave', onLeave)
    return () => {
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointerleave', onLeave)
    }
  }, [camera, gl, pickable, setHovered, select])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea, .leva-wrap')) return
      if (e.key === 'Escape' || e.key === 'h' || e.key === 'Home') { useUI.getState().goHome(); return }
      if (e.key === 'Tab' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        const back = e.shiftKey || e.key === 'ArrowLeft'
        const cur = useUI.getState().selected
        const curNode = cur ? lay.byId.get(cur) : undefined
        // Tab stays inside the current topic; arrows walk through all kept evidence.
        const list = e.key === 'Tab' && curNode?.position ? order.filter((n) => n.position === curNode.position) : order
        const i = list.findIndex((n) => n.id === cur)
        const next = list[(i + (back ? -1 : 1) + list.length) % list.length]
        if (next) select(next.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lay, order, select])

  // Fly to the selected orb, keeping the current viewing angle. Offset it left of centre
  // so the detail panel on the right doesn't cover it.
  useEffect(() => {
    const c = controls.current
    if (!c || !selected) return
    const n = lay.byId.get(selected)
    if (!n) return
    const target = new THREE.Vector3()
    c.getTarget(target)
    const dir = camera.position.clone().sub(target).normalize()
    const dist = n.kind === 'study' || n.kind === 'question' ? 90 : 48
    const right = new THREE.Vector3().crossVectors(camera.up, dir).normalize()
    const look = new THREE.Vector3(n.x, n.y, n.z).addScaledVector(right, dist * 0.18)
    const p = look.clone().addScaledVector(dir, dist)
    c.setLookAt(p.x, p.y, p.z, look.x, look.y, look.z, !reduceMotion)
  }, [selected, lay, camera])

  useEffect(() => {
    controls.current?.setLookAt(...HOME.pos, ...HOME.target, !reduceMotion && homeTick > 0)
  }, [homeTick])

  return (
    <CameraControls ref={controls} makeDefault smoothTime={0.55} minDistance={12} maxDistance={420} dollySpeed={0.6} />
  )
}

/* ---------- The scene ---------- */

export function Galaxy({ graph, lay }: { graph: Graph; lay: Layout }) {
  const look = useControls('Look', {
    glow: { value: 1.0, min: 0, max: 2.5, step: 0.05 },
    orbSize: { value: 1.0, min: 0.4, max: 2.5, step: 0.05, label: 'orb size' },
    bloom: { value: 0.9, min: 0, max: 3, step: 0.05 },
    nebula: { value: 1.0, min: 0, max: 2.5, step: 0.05 },
    stars: { value: 1.0, min: 0, max: 3, step: 0.1 },
    breath: { value: 0.04, min: 0, max: 0.2, step: 0.01, label: 'breathing' },
    topicCloud: { value: 1.0, min: 0, max: 3, step: 0.05, label: 'topic nebula' },
    spokes: { value: true, label: 'topic spokes' },
    strongFrom: { value: 0.75, min: 0, max: 1, step: 0.05, label: 'study lines from strength' },
  }, { collapsed: true })

  return (
    <Canvas camera={{ position: [...HOME.pos], fov: 45, near: 0.5, far: 3000 }} dpr={[1, 2]} gl={{ antialias: true }} resize={{ scroll: false, debounce: { scroll: 0, resize: 0 } }}>
      <Nebula strength={look.nebula} />
      <Stars radius={420} depth={160} count={Math.round(3000 * look.stars)} factor={4} saturation={0.2} fade speed={reduceMotion ? 0 : 0.3} />
      <TopicNebulae graph={graph} lay={lay} strength={look.topicCloud} />
      <Links graph={graph} lay={lay} strongFrom={look.strongFrom} spokes={look.spokes} />
      <Orbs graph={graph} lay={lay} glow={look.glow} orbSize={look.orbSize} breath={look.breath} />
      <Labels graph={graph} lay={lay} />
      <Navigator lay={lay} />
      <EffectComposer>
        <Bloom intensity={look.bloom} luminanceThreshold={0.3} luminanceSmoothing={0.3} mipmapBlur />
        <Vignette offset={0.25} darkness={0.75} />
      </EffectComposer>
    </Canvas>
  )
}
