import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Open modals, topmost last — so Escape closes only the top one. */
const openModals: symbol[] = []

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  icon?: ReactNode
  children: ReactNode
  footer?: ReactNode
  /** `md` (default) for confirmations, `lg` for pickers and richer forms. */
  size?: 'md' | 'lg'
}

export function Modal({ open, onClose, title, description, icon, children, footer, size = 'md' }: ModalProps) {
  const titleId = useId()

  // Latest onClose without re-running the open/close effect (keeps stack order stable).
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return
    // Only the topmost modal reacts; capture + stopPropagation keeps an
    // underlying drawer open when a modal is stacked above it.
    const token = Symbol('modal')
    openModals.push(token)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || openModals[openModals.length - 1] !== token) return
      e.stopPropagation()
      onCloseRef.current()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKey, true)
      openModals.splice(openModals.indexOf(token), 1)
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center print:hidden">
      <div className="absolute inset-0 animate-fade-in bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`relative flex max-h-[calc(100dvh-2rem)] w-full animate-slide-up flex-col rounded-card border border-border bg-surface shadow-popover ${size === 'lg' ? 'max-w-2xl' : 'max-w-lg'}`}
      >
        <div className="flex items-start gap-3 border-b border-border p-5">
          {icon}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-semibold">
              {title}
            </h2>
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost -m-1 size-8 px-0" aria-label="Close dialog">
            <X className="size-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer && (
          <div className="flex flex-col-reverse gap-2 border-t border-border bg-surface-muted/50 px-5 py-4 sm:flex-row sm:justify-end rounded-b-card">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
