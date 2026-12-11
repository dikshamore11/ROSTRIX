import { useEffect, useState, type FocusEvent, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/utils/cn'

interface TooltipProps {
  content: ReactNode
  children: ReactNode
  className?: string
}

const EDGE = 150

/**
 * Lightweight hover/focus tooltip rendered in a portal, so it is never
 * clipped by scroll containers (calendar grids, tables). Hides on scroll.
 */
export function Tooltip({ content, children, className }: TooltipProps) {
  const [rect, setRect] = useState<DOMRect | null>(null)

  useEffect(() => {
    if (!rect) return
    const hide = () => setRect(null)
    window.addEventListener('scroll', hide, true)
    return () => window.removeEventListener('scroll', hide, true)
  }, [rect])

  const show = (e: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => setRect(e.currentTarget.getBoundingClientRect())
  const hide = () => setRect(null)

  const below = rect ? rect.top < 160 : false
  const left = rect ? Math.min(Math.max(rect.left + rect.width / 2, EDGE), window.innerWidth - EDGE) : 0

  return (
    <span className={cn('inline-flex', className)} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}>
      {children}
      {rect &&
        createPortal(
          <div
            role="tooltip"
            className="pointer-events-none fixed z-[70] print:hidden w-max max-w-72 animate-fade-in rounded-xl border border-white/10 bg-slate-900/95 px-3 py-2 text-xs leading-relaxed text-white shadow-popover backdrop-blur-sm"
            style={{ left, top: below ? rect.bottom + 8 : rect.top - 8, transform: below ? 'translateX(-50%)' : 'translate(-50%, -100%)' }}
          >
            {content}
          </div>,
          document.body,
        )}
    </span>
  )
}
