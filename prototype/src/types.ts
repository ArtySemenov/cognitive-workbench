export type MethodId = 'interviews' | 'surveys' | 'workshops' | 'other'
export type Direction = 'supports' | 'contradicts' | 'complicates' | 'left-out' | 'context'
export type NodeKind = 'passage' | 'insight' | 'report' | 'search' | 'study' | 'question'

export interface Method { id: MethodId; label: string; color: string }
export interface Study {
  id: string; title: string; short: string; organisation: string; date: string
  method: MethodId; method_detail: string; sample_size?: number; population?: string
  recruitment?: string; purpose?: string; context?: string; quality_notes: string[]; invented: boolean
}
export interface Turn { id: string; speaker: string; text: string; this: boolean }
export interface StorySeg { text: string; ref?: string }
export interface Position { id: string; label: string; direction: Direction }

export interface GNode {
  id: string
  kind: NodeKind
  text?: string
  title?: string
  author?: string
  date?: string
  summary?: string
  study?: string
  method?: MethodId
  participant?: string | null
  direction?: Direction
  kept?: boolean
  position?: string | null
  weight?: number
  flags?: string[]
  reason?: string | null
  participant_note?: string | null
  context?: Turn[]
}

export interface GLink {
  type: 'cited' | 'similar' | 'builds-on'
  source: string
  target: string
  excerpt?: string
  framing?: string
  verdict?: 'fair' | 'one-sided' | 'misframed' | 'unchecked'
  why?: string
}

export interface Graph {
  question: { id: string; text: string }
  methods: Method[]
  studies: Study[]
  positions: Position[]
  nodes: GNode[]
  links: GLink[]
  story: StorySeg[][]
}

export interface Placed extends GNode { x: number; y: number; z: number }
export interface Anchor { id: string; label: string; direction: Direction; x: number; y: number; z: number }
