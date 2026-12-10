import { useEffect, useMemo, useState } from 'react'
import { Leva, useControls } from 'leva'
import { Galaxy } from './Galaxy'
import { Story } from './Story'
import { Detail } from './Detail'
import { layout } from './layout'
import { useUI } from './store'
import type { Graph } from './types'

export default function App() {
  const [graph, setGraph] = useState<Graph | null>(null)
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}graph.json`).then((r) => r.json()).then((g: Graph) => {
      setGraph(g)
      // Deep link: ?select=<id> flies straight to that node.
      const id = new URLSearchParams(location.search).get('select')
      if (id) setTimeout(() => useUI.getState().select(id), 300)
    })
  }, [])
  const { spacing } = useControls('Layout', { spacing: { value: 1, min: 0.6, max: 1.8, step: 0.05 } }, { collapsed: true })
  const lay = useMemo(() => (graph ? layout(graph, spacing) : null), [graph, spacing])

  return (
    <div className="app">
      {graph && lay ? <Galaxy graph={graph} lay={lay} /> : <div className="loading">Loading the galaxy…</div>}
      {graph ? (
        <>
          <Story graph={graph} />
          <Legend graph={graph} />
          <Toggles />
          <Detail graph={graph} />
        </>
      ) : null}
      <footer className="hint">
        Drag to orbit · Scroll to zoom · Right-drag to pan · Click anything to open it · ← → step through evidence · Tab next in topic · Esc back
      </footer>
      <div className="leva-wrap"><Leva fill collapsed titleBar={{ title: 'Tune' }} theme={{ colors: { elevation1: '#141833', elevation2: '#1b2042', elevation3: '#262c56', accent2: '#8f7cf0' }, fonts: { mono: 'Inter Variable, sans-serif' } }} /></div>
    </div>
  )
}

function Legend({ graph }: { graph: Graph }) {
  const hidden = useUI((s) => s.hiddenMethods)
  const toggle = useUI((s) => s.toggleMethod)
  const showAll = useUI((s) => s.showAllMethods)
  const counts = useMemo(() => {
    const c = new Map<string, number>()
    for (const n of graph.nodes) if (n.kind === 'passage' && n.kept) c.set(n.method!, (c.get(n.method!) ?? 0) + 1)
    return c
  }, [graph])
  return (
    <section className="glass legend">
      <div className="window-row">
        <div className="eyebrow">Filter by method</div>
        {hidden.length ? <button className="link-btn" onClick={showAll}>Select all</button> : null}
      </div>
      {graph.methods.map((m) => {
        const on = !hidden.includes(m.id)
        return (
          <button key={m.id} className={`legend-row ${on ? '' : 'is-off'}`} onClick={() => toggle(m.id)} aria-pressed={on}>
            <span className="dot" style={{ background: m.color, boxShadow: on ? `0 0 10px ${m.color}` : 'none' }} />
            <span className="legend-name">{m.label}</span>
            <span className="legend-count">{counts.get(m.id) ?? 0}</span>
          </button>
        )
      })}
      <div className="legend-row muted">
        <span className="ring" />
        <span className="legend-name">Reports, insights, searches</span>
      </div>
    </section>
  )
}

function Toggles() {
  const showLeftOut = useUI((s) => s.showLeftOut)
  const showConnections = useUI((s) => s.showConnections)
  const toggleLeftOut = useUI((s) => s.toggleLeftOut)
  const toggleConnections = useUI((s) => s.toggleConnections)
  const goHome = useUI((s) => s.goHome)
  return (
    <section className="glass toggles">
      <button className={showConnections ? 'on' : ''} onClick={toggleConnections}>Where it's been used</button>
      <button className={showLeftOut ? 'on' : ''} onClick={toggleLeftOut}>Left out</button>
      <button onClick={goHome}>Home</button>
    </section>
  )
}
