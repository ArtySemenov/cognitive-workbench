import { forceSimulation, forceLink, forceManyBody, forceX, forceY, forceZ, forceCollide } from 'd3-force-3d'
import type { Anchor, Direction, Graph, Placed } from './types'

export interface Layout {
  nodes: Placed[]
  byId: Map<string, Placed>
  anchors: Anchor[]
  sides: { label: string; x: number; y: number; z: number }[]
  topics: { id: string; label: string; centre: { x: number; y: number; z: number }; members: Placed[] }[]
  years: { label: string; x: number; y: number; z: number }[]
}

// Where each direction lives. "Points to yes" on the left, "points to no" on the right,
// "complicates" down the middle. The question star sits at the origin.
const SIDE_X: Record<Direction, number> = { supports: -52, contradicts: 52, complicates: 0, 'left-out': 0, context: 0 }

interface SimNode { id: string; x?: number; y?: number; z?: number; fx?: number; fy?: number; fz?: number; tx: number; ty: number; tz: number; k: number; r: number }

export function layout(g: Graph, spacing = 1): Layout {
  // Position anchors: fixed points the members of a position gather round.
  const byDir = new Map<Direction, string[]>()
  for (const p of g.positions) byDir.set(p.direction, [...(byDir.get(p.direction) ?? []), p.id])
  const anchors: Anchor[] = g.positions.map((p) => {
    const list = byDir.get(p.direction)!
    const i = list.indexOf(p.id)
    const n = list.length
    let y = (i - (n - 1) / 2) * 34
    let x = SIDE_X[p.direction]
    if (p.direction === 'complicates') {
      // Keep the middle column clear of the question star.
      y = [-52, -22, 52, 22][i] ?? y
      x = i % 2 ? 10 : -10
    }
    return { id: p.id, label: p.label, direction: p.direction, x: x * spacing, y: y * spacing, z: 6 }
  })
  const anchorOf = new Map(anchors.map((a) => [a.id, a]))

  const sim: SimNode[] = g.nodes.map((n) => {
    const w = n.weight ?? 0.3
    if (n.kind !== 'passage') return { id: n.id, tx: 0, ty: 128 * spacing, tz: -80, k: 0.3, r: 6 }
    if (n.direction === 'left-out') return { id: n.id, tx: 0, ty: 0, tz: -95, k: 0.03, r: 3 }
    if (n.direction === 'context') return { id: n.id, tx: 0, ty: 104 * spacing, tz: -60, k: 0.08, r: 3 }
    const a = n.position ? anchorOf.get(n.position) : undefined
    // Depth is strength: strong evidence floats towards you.
    const tz = (w - 0.5) * 50
    return { id: n.id, tx: a?.x ?? SIDE_X[n.direction!] * spacing, ty: a?.y ?? 0, tz, k: 0.25, r: 3 + w * 2 }
  })
  for (const a of anchors) sim.push({ id: `pos:${a.id}`, fx: a.x, fy: a.y, fz: a.z, tx: a.x, ty: a.y, tz: a.z, k: 0, r: 0 })
  sim.push({ id: 'question', fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, k: 0, r: 10 })

  const links: { source: string; target: string; d: number; s: number }[] = []
  for (const l of g.links) {
    if (l.type === 'cited') links.push({ source: l.source, target: l.target, d: 30 * spacing, s: 0.05 })
    if (l.type === 'similar') links.push({ source: l.source, target: l.target, d: 12 * spacing, s: 0.15 })
    if (l.type === 'builds-on') links.push({ source: l.source, target: l.target, d: 24 * spacing, s: 0.2 })
  }
  for (const n of g.nodes) if (n.position) links.push({ source: n.id, target: `pos:${n.position}`, d: 7 * spacing, s: 0.6 })

  // Two stages, so that where evidence has been used never drags it out of its group.
  // 1. Evidence settles round its positions, with only "similar" and membership links.
  const kept = new Set(g.nodes.filter((n) => n.kind === 'passage' && n.kept).map((n) => n.id))
  const evidenceLinks = links.filter((l) => kept.has(l.source) && (kept.has(l.target) || l.target.startsWith('pos:')))
  const forces = (ls: typeof links) =>
    forceSimulation(sim, 3)
      .force('link', forceLink(ls).id((d: SimNode) => d.id).distance((l: { d: number }) => l.d).strength((l: { s: number }) => l.s))
      .force('charge', forceManyBody().strength(-22 * spacing).distanceMax(120))
      .force('collide', forceCollide((d: SimNode) => d.r * spacing))
      .force('x', forceX((d: SimNode) => d.tx).strength((d: SimNode) => d.k))
      .force('y', forceY((d: SimNode) => d.ty).strength((d: SimNode) => d.k * 0.6))
      .force('z', forceZ((d: SimNode) => d.tz).strength((d: SimNode) => Math.max(d.k, 0.08)))
      .stop()
  const s1 = forces(evidenceLinks)
  for (let i = 0; i < 300; i++) s1.tick()
  // 2. Pin the evidence, then let reports, insights and their other passages settle round it.
  for (const n of sim) if (kept.has(n.id)) { n.fx = n.x; n.fy = n.y; n.fz = n.z }
  const s2 = forces(links.map((l) => ({ ...l })))
  for (let i = 0; i < 300; i++) s2.tick()

  const pos = new Map(sim.map((n) => [n.id, n]))
  const nodes: Placed[] = g.nodes.map((n) => {
    const p = pos.get(n.id)!
    return { ...n, x: p.x ?? 0, y: p.y ?? 0, z: p.z ?? 0 }
  })
  // Put each position's label just above its highest member.
  for (const a of anchors) {
    const ys = nodes.filter((n) => n.position === a.id)
    if (ys.length) {
      const top = ys.reduce((m, n) => (n.y > m.y ? n : m))
      a.x = ys.reduce((t, n) => t + n.x, 0) / ys.length
      a.y = top.y + 6
      a.z = top.z
    }
  }
  // Studies: loose clusters by method along the bottom. Within a cluster, age is depth:
  // newer studies sit nearer and higher, older ones further back and lower.
  const newest = Math.max(...g.studies.map((st) => +st.date.slice(0, 4)))
  const METHOD_X: Record<string, number> = { interviews: -110, surveys: -36, workshops: 38, other: 110 }
  interface SN { id: string; x?: number; y?: number; z?: number; tx: number; ty: number; tz: number }
  const sn: SN[] = g.studies.map((st) => {
    const age = newest - +st.date.slice(0, 4)
    return { id: st.id, tx: METHOD_X[st.method] * spacing, ty: (-96 - age * 6) * spacing, tz: -age * 12 }
  })
  const ss = forceSimulation(sn, 3)
    .force('charge', forceManyBody().strength(-6))
    .force('collide', forceCollide(15 * spacing))
    .force('x', forceX((d: SN) => d.tx).strength(0.12))
    .force('y', forceY((d: SN) => d.ty).strength(0.3))
    .force('z', forceZ((d: SN) => d.tz).strength(0.3))
    .stop()
  for (let i = 0; i < 300; i++) ss.tick()
  g.studies.forEach((st, i) => {
    nodes.push({ id: st.id, kind: 'study', title: `${st.short} ’${st.date.slice(2, 4)}`, method: st.method, date: st.date,
      x: sn[i].x ?? 0, y: sn[i].y ?? 0, z: sn[i].z ?? 0 })
  })
  const yearRows: Layout['years'] = g.methods.map((m) => {
    const ms = nodes.filter((n) => n.kind === 'study' && n.method === m.id)
    if (!ms.length) return null
    const near = ms.reduce((p, q) => (q.z > p.z ? q : p))
    return { label: m.label, x: ms.reduce((t, n) => t + n.x, 0) / ms.length, y: Math.max(...ms.map((n) => n.y)) + 14 * spacing, z: near.z }
  }).filter(Boolean) as Layout['years']
  nodes.push({ id: 'question', kind: 'question', title: g.question.text, x: 0, y: 0, z: 0 })

  // Topics: each position's members and their centre, for the nebula and the spokes.
  const topics = anchors.map((a) => {
    const members = nodes.filter((m) => m.position === a.id)
    const c = members.reduce((t, m) => ({ x: t.x + m.x / members.length, y: t.y + m.y / members.length, z: t.z + m.z / members.length }), { x: 0, y: 0, z: 0 })
    return { id: a.id, label: a.label, centre: c, members }
  })

  return {
    years: yearRows,
    topics,
    nodes,
    byId: new Map(nodes.map((n) => [n.id, n])),
    anchors,
    sides: [
      { label: '← Points to yes', x: -88 * spacing, y: 0, z: 0 },
      { label: 'Points to no →', x: 92 * spacing, y: 0, z: 0 },
    ],
  }
}
