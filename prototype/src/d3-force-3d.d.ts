declare module 'd3-force-3d' {
  // Minimal typing: we only use the simulation in a synchronous, tick-by-hand way.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Any = any
  export function forceSimulation(nodes?: Any[], dims?: number): Any
  export function forceLink(links?: Any[]): Any
  export function forceManyBody(): Any
  export function forceX(x?: Any): Any
  export function forceY(y?: Any): Any
  export function forceZ(z?: Any): Any
  export function forceCollide(r?: Any): Any
}
