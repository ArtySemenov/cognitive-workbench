import { useRef, useState, type ReactNode } from 'react'

// A glass window you can drag out of the way by its header.
export function Window({ className, header, children, style }: { className: string; header: ReactNode; children: ReactNode; style?: React.CSSProperties }) {
  const [off, setOff] = useState({ x: 0, y: 0 })
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)
  return (
    <section className={`glass window ${className}`} style={{ ...style, translate: `${off.x}px ${off.y}px` }}>
      <div
        className="window-head"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return
          drag.current = { x: e.clientX, y: e.clientY, ox: off.x, oy: off.y }
          ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (d) setOff({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y })
        }}
        onPointerUp={() => { drag.current = null }}
      >
        {header}
      </div>
      {children}
    </section>
  )
}
