import { useEffect, useRef, useState, type RefObject } from 'react'

/**
 * Barra de scroll horizontal flotante, fija al pie de la ventana, que refleja y controla
 * el scroll de `targetRef`. Se muestra solo mientras la barra nativa del contenedor (justo
 * debajo de su borde inferior) está fuera de la vista — es decir, cuando el usuario está
 * viendo una parte intermedia de una tabla ancha y alta sin tener que bajar hasta el final.
 */
export function FloatingScrollbar({ targetRef }: { targetRef: RefObject<HTMLElement> }) {
  const barRef = useRef<HTMLDivElement>(null)
  const [rect, setRect] = useState<{ left: number; width: number } | null>(null)
  const [scrollWidth, setScrollWidth] = useState(0)
  const syncingRef = useRef(false)

  useEffect(() => {
    const target = targetRef.current
    if (!target) return

    const update = () => {
      const r = target.getBoundingClientRect()
      const hayOverflow = target.scrollWidth > target.clientWidth + 1
      const barraNativaFueraDeVista = r.top < window.innerHeight && r.bottom > window.innerHeight
      setRect(hayOverflow && barraNativaFueraDeVista ? { left: r.left, width: r.width } : null)
      setScrollWidth(target.scrollWidth)
    }

    const onTargetScroll = () => {
      if (syncingRef.current) { syncingRef.current = false; return }
      if (!barRef.current) return
      syncingRef.current = true
      barRef.current.scrollLeft = target.scrollLeft
    }

    update()
    target.addEventListener('scroll', onTargetScroll, { passive: true })
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    const ro = new ResizeObserver(update)
    ro.observe(target)

    return () => {
      target.removeEventListener('scroll', onTargetScroll)
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      ro.disconnect()
    }
  }, [targetRef])

  const onBarScroll = () => {
    const target = targetRef.current
    if (syncingRef.current) { syncingRef.current = false; return }
    if (!target || !barRef.current) return
    syncingRef.current = true
    target.scrollLeft = barRef.current.scrollLeft
  }

  if (!rect) return null

  return (
    <div
      className="fixed bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur-sm shadow-[0_-2px_6px_rgba(0,0,0,0.08)]"
      style={{ left: rect.left, width: rect.width }}
    >
      <div ref={barRef} onScroll={onBarScroll} className="overflow-x-auto overflow-y-hidden" style={{ height: 14 }}>
        <div style={{ width: scrollWidth, height: 1 }} />
      </div>
    </div>
  )
}
