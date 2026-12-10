import { useMemo, useState } from 'react'
import { useUI } from './store'
import { Window } from './Window'
import type { Graph } from './types'

export function Story({ graph }: { graph: Graph }) {
  const [open, setOpen] = useState(true)
  const selected = useUI((s) => s.selected)
  const hovered = useUI((s) => s.hovered)
  const select = useUI((s) => s.select)
  const setHovered = useUI((s) => s.setHovered)
  const hidden = useUI((s) => s.hiddenMethods)
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph])
  const color = useMemo(() => new Map(graph.methods.map((m) => [m.id, m.color])), [graph])
  const kept = graph.nodes.filter((n) => n.kind === 'passage' && n.kept).length

  return (
    <Window
      className={`story ${open ? '' : 'is-closed'}`}
      header={
        <>
          <div className="window-row">
            <div className="eyebrow">Your question · write-up</div>
            <button className="icon-btn" onClick={() => setOpen(!open)} aria-label={open ? 'Collapse' : 'Expand'}>{open ? '–' : '+'}</button>
          </div>
          <h1>{graph.question.text}</h1>
          <div className="sub">{kept} passages kept from {graph.studies.length} studies · written from the evidence below</div>
        </>
      }
    >
      {open ? (
        <div className="window-body story-body">
          {graph.story.map((para, i) => (
            <p key={i} className={i === 0 ? 'lead' : ''}>
              {para.map((seg, j) => {
                if (!seg.ref) return <span key={j}>{seg.text}</span>
                const n = byId.get(seg.ref)
                const c = color.get(n?.method ?? 'other') ?? '#fff'
                const dim = n?.method && hidden.includes(n.method)
                return (
                  <span
                    key={j}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); select(seg.ref!) } }}
                    className={`quote ${selected === seg.ref ? 'is-selected' : ''} ${hovered === seg.ref ? 'is-hovered' : ''} ${dim ? 'is-dim' : ''}`}
                    style={{ ['--c' as string]: c }}
                    onClick={() => select(seg.ref!)}
                    onPointerEnter={() => setHovered(seg.ref!)}
                    onPointerLeave={() => setHovered(null)}
                  >
                    “{seg.text}”
                  </span>
                )
              })}
            </p>
          ))}
        </div>
      ) : null}
    </Window>
  )
}
