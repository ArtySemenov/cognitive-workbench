import { useMemo } from 'react'
import { useUI } from './store'
import { Window } from './Window'
import type { GLink, GNode, Graph, Study } from './types'

const DIRECTION: Record<string, string> = {
  supports: 'Points to yes',
  contradicts: 'Points to no',
  complicates: 'Complicates the picture',
  'left-out': 'Left out of the answer',
  context: 'Not judged for this question',
}
const VERDICT: Record<string, { label: string; cls: string }> = {
  fair: { label: 'Fair use', cls: 'ok' },
  'one-sided': { label: 'One-sided', cls: 'warn' },
  misframed: { label: 'Possible misframing', cls: 'bad' },
  unchecked: { label: 'Not checked yet', cls: 'muted' },
}
const KIND: Record<string, string> = { insight: 'Insight', report: 'Report', search: 'Earlier search', study: 'Study' }

export function Detail({ graph }: { graph: Graph }) {
  const selected = useUI((s) => s.selected)
  const select = useUI((s) => s.select)
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph])
  const studies = useMemo(() => new Map(graph.studies.map((s) => [s.id, s])), [graph])
  const methods = useMemo(() => new Map(graph.methods.map((m) => [m.id, m])), [graph])
  const positions = useMemo(() => new Map(graph.positions.map((p) => [p.id, p])), [graph])

  if (!selected || selected === 'question') return null
  const study = studies.get(selected)
  const node = byId.get(selected)
  if (!study && !node) return null

  const title = (n: GNode) => n.title ?? n.id
  const ctx = { graph, byId, studies, methods, select, title }
  const body = study ? <StudyBody study={study} {...ctx} />
    : node!.kind === 'passage' ? <PassageBody n={node!} {...ctx} positions={positions} />
    : <StationBody n={node!} {...ctx} />
  const m = methods.get((study ?? node!).method as never)
  const eyebrow = study ? `Study · ${m?.label}` : node!.kind === 'passage' ? `Quote · ${m?.label}` : KIND[node!.kind]

  return (
    <Window
      key={selected}
      className="detail"
      header={
        <div className="window-row">
          <div className="eyebrow">{m ? <span className="dot" style={{ background: m.color }} /> : <span className="ring" />} {eyebrow}</div>
          <button className="icon-btn" onClick={() => select(null)} aria-label="Close">×</button>
        </div>
      }
    >
      <div className="window-body detail-body">{body}</div>
    </Window>
  )
}

interface Ctx {
  graph: Graph
  byId: Map<string, GNode>
  studies: Map<string, Study>
  methods: Map<string, { label: string; color: string }>
  select: (id: string | null) => void
  title: (n: GNode) => string
}

function speakerName(n: GNode, speaker: string, study?: Study) {
  if (speaker === 'participant') return n.participant_note?.split(':')[0] ?? 'Participant'
  if (study?.method === 'surveys') return 'Question'
  if (study?.method === 'workshops') return 'Moderator'
  return 'Interviewer'
}

function PassageBody({ n, studies, byId, select, graph, positions }: Ctx & { n: GNode; positions: Map<string, { label: string }> }) {
  const study = studies.get(n.study!)!
  const uses = graph.links.filter((l) => l.type === 'cited' && l.target === n.id)
  const similar = graph.links.filter((l) => l.type === 'similar' && (l.source === n.id || l.target === n.id))
    .map((l) => byId.get(l.source === n.id ? l.target : l.source)!)
  const w = n.weight ?? 0
  const noTime = study.id === 's1-flu-parents-2020'
  return (
    <>
      <blockquote className="big-quote">“{n.text}”</blockquote>
      <div className="who">{n.participant_note ?? n.participant}</div>

      <div className="clip">
        <div className="clip-play">▶</div>
        <div>
          <div className="clip-title">Clip</div>
          <div className="clip-sub">{noTime ? 'No timestamps in this transcript, so no clip can be cut.' : study.method === 'surveys' ? 'Written survey answer: no recording.' : 'Recording not linked in the prototype.'}</div>
        </div>
      </div>

      <h3>How it was read</h3>
      <div className="facts">
        <div><span>Direction</span>{DIRECTION[n.direction ?? 'context']}</div>
        {n.position ? <div><span>Topic</span>{positions.get(n.position)?.label}</div> : null}
        {n.kept ? <div><span>Strength</span><span className="bar"><i style={{ width: `${w * 100}%` }} /></span></div> : null}
        {n.flags?.length ? <div><span>Flags</span><span>{n.flags.map((f) => <em key={f} className="chip">{f}</em>)}</span></div> : null}
      </div>
      {n.reason ? <p className="reason">{n.reason}</p> : null}

      <h3>In context</h3>
      <div className="context">
        {n.context?.map((t) => (
          <div key={t.id} className={`turn ${t.this ? 'is-this' : ''}`}>
            <span className="turn-who">{speakerName(n, t.speaker, study)}</span>
            <span className="turn-text">{t.text}</span>
          </div>
        ))}
      </div>

      <h3>Used in {uses.length ? `(${uses.length})` : ''}</h3>
      {uses.length ? uses.map((l) => <UseRow key={l.source} l={l} other={byId.get(l.source)!} select={select} />) : <p className="muted-text">Not cited anywhere yet.</p>}
      {uses.length >= 3 ? <p className="note warn">One person's words used in {uses.length} places. Repetition isn't corroboration.</p> : null}

      {similar.length ? (
        <>
          <h3>Similar</h3>
          {similar.map((s) => (
            <button key={s.id} className="row-btn" onClick={() => select(s.id)}>“{(s.text ?? '').slice(0, 110)}…”</button>
          ))}
        </>
      ) : null}

      <h3>Study</h3>
      <button className="study-card" onClick={() => select(study.id)}>
        <div className="study-title">{study.title}</div>
        <div className="study-meta">{study.organisation} · {study.date} · {study.method_detail}</div>
        {study.invented ? <div className="chip">Invented test data</div> : null}
      </button>
    </>
  )
}

function UseRow({ l, other, select }: { l: GLink; other: GNode; select: (id: string) => void }) {
  const v = VERDICT[l.verdict ?? 'unchecked']
  return (
    <button className="use-row" onClick={() => select(other.id)}>
      <div className="use-head"><span className="ring" /> {KIND[other.kind]} · {other.date}<em className={`verdict ${v.cls}`}>{v.label}</em></div>
      <div className="use-title">{other.title}</div>
      {l.framing ? <div className="use-framing">Used to say: {l.framing}</div> : null}
      {l.why ? <div className="use-why">{l.why}</div> : null}
    </button>
  )
}

function StationBody({ n, byId, select, graph, studies, methods }: Ctx & { n: GNode }) {
  const cites = graph.links.filter((l) => l.type === 'cited' && l.source === n.id)
  const builds = graph.links.filter((l) => l.type === 'builds-on' && l.source === n.id).map((l) => byId.get(l.target)!)
  const misframed = cites.filter((l) => l.verdict === 'misframed').length
  return (
    <>
      <h2>{n.title}</h2>
      <div className="who">{n.author} · {n.date}</div>
      {n.summary ? <p className="summary">{n.summary}</p> : null}
      {misframed ? <p className="note bad">{misframed} of its {cites.length} quotes may be misframed.</p> : null}
      <h3>Quotes it cites ({cites.length})</h3>
      {cites.map((l) => {
        const p = byId.get(l.target)!
        const v = VERDICT[l.verdict ?? 'unchecked']
        const m = methods.get(p.method!)
        return (
          <button key={l.target} className="use-row" onClick={() => select(p.id)}>
            <div className="use-head"><span className="dot" style={{ background: m?.color }} /> {studies.get(p.study!)?.short}<em className={`verdict ${v.cls}`}>{v.label}</em></div>
            <div className="use-title">“{l.excerpt}”</div>
            {l.framing ? <div className="use-framing">Used to say: {l.framing}</div> : null}
            {l.why ? <div className="use-why">{l.why}</div> : null}
          </button>
        )
      })}
      {builds.length ? (
        <>
          <h3>Builds on</h3>
          {builds.map((b) => <button key={b.id} className="row-btn" onClick={() => select(b.id)}>{b.title}</button>)}
        </>
      ) : null}
    </>
  )
}

function StudyBody({ study, graph, select, methods }: Ctx & { study: Study }) {
  const quotes = graph.nodes.filter((n) => n.study === study.id && n.kind === 'passage' && n.direction !== 'left-out')
  return (
    <>
      <h2>{study.title}</h2>
      <div className="who">{study.organisation} · {study.date}</div>
      {study.invented ? <div className="chip">Invented test data</div> : null}
      <div className="facts">
        <div><span>Method</span>{methods.get(study.method)?.label}: {study.method_detail}</div>
        {study.sample_size ? <div><span>Sample</span>{study.sample_size}</div> : null}
        {study.population ? <div><span>Who</span>{study.population}</div> : null}
        {study.recruitment ? <div><span>Recruited</span>{study.recruitment}</div> : null}
        {study.purpose ? <div><span>Purpose</span>{study.purpose}</div> : null}
      </div>
      {study.quality_notes.length ? (
        <>
          <h3>Things to know</h3>
          <ul className="notes">{study.quality_notes.map((q) => <li key={q}>{q}</li>)}</ul>
        </>
      ) : null}
      <h3>Quotes from this study here ({quotes.length})</h3>
      {quotes.map((q) => (
        <button key={q.id} className="row-btn" onClick={() => select(q.id)}>
          <span className="row-who">{q.participant_note?.split(':')[0]}</span> “{(q.text ?? '').slice(0, 100)}…”
        </button>
      ))}
      <button className="primary" disabled>Open the full study (phase 4)</button>
    </>
  )
}
