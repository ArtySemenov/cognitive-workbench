import { create } from 'zustand'
import type { MethodId } from './types'

const ALL_METHODS: MethodId[] = ['interviews', 'surveys', 'workshops', 'other']

interface UI {
  hovered: string | null
  selected: string | null
  showLeftOut: boolean
  showConnections: boolean
  hiddenMethods: MethodId[]
  homeTick: number
  setHovered: (id: string | null) => void
  select: (id: string | null) => void
  toggleLeftOut: () => void
  toggleConnections: () => void
  toggleMethod: (m: MethodId) => void
  showAllMethods: () => void
  goHome: () => void
}

export const useUI = create<UI>((set) => ({
  hovered: null,
  selected: null,
  showLeftOut: false,
  showConnections: true,
  hiddenMethods: [],
  homeTick: 0,
  setHovered: (hovered) => set({ hovered }),
  select: (selected) => set({ selected }),
  toggleLeftOut: () => set((s) => ({ showLeftOut: !s.showLeftOut })),
  toggleConnections: () => set((s) => ({ showConnections: !s.showConnections })),
  // With nothing filtered, a click shows only that method. After that, clicks add or remove
  // methods from the selection; removing the last one shows everything again.
  toggleMethod: (m) => set((s) => {
    const all = ALL_METHODS
    if (!s.hiddenMethods.length) return { hiddenMethods: all.filter((x) => x !== m) }
    const hidden = s.hiddenMethods.includes(m) ? s.hiddenMethods.filter((x) => x !== m) : [...s.hiddenMethods, m]
    return { hiddenMethods: hidden.length === all.length ? [] : hidden }
  }),
  showAllMethods: () => set({ hiddenMethods: [] }),
  goHome: () => set((s) => ({ selected: null, homeTick: s.homeTick + 1 })),
}))

export const reduceMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
