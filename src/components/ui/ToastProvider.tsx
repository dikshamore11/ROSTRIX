import { CircleCheck, CircleExclamationPoint, Info, TriangleExclamationPoint, X } from 'lucide-react'
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/utils/cn'
import { ToastContext, type ToastOptions, type ToastTone } from './toast-context'

interface ToastItem extends Required<Omit<ToastOptions, 'description'>> {
  id: number
  description?: string
}

const TONE_STYLES: Record<ToastTone, { icon: typeof Info; className: string }> = {
  success: { icon: CircleCheck, className: 'text-success bg-success/10' },
  info: { icon: Info, className: 'text-brand-600 bg-brand-50' },
  warning: { icon: TriangleExclamationPoint, className: 'text-warning bg-warning/15' },
  error: { icon: CircleExclamationPoint, className: 'text-danger bg-danger/10' },
}

const AUTO_DISMISS_MS = 4500

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextId = useRef(0)

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id))
  }, [])

  const notify = useCallback(
    ({ title, description, tone = 'info' }: ToastOptions) => {
      const id = ++nextId.current
      setToasts((list) => [...list.slice(-3), { id, title, description, tone }])
      window.setTimeout(() => dismiss(id), AUTO_DISMISS_MS)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed right-4 bottom-[var(--toast-offset,1rem)] left-4 z-[60] transition-[bottom] duration-200 print:hidden flex flex-col items-end gap-2 sm:left-auto">
        {toasts.map((toast) => {
          const { icon: Icon, className } = TONE_STYLES[toast.tone]
          return (
            <div
              key={toast.id}
              role="status"
              className="pointer-events-auto flex w-full max-w-sm animate-slide-up items-start gap-3 rounded-card border border-border bg-surface p-3.5 shadow-popover"
            >
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-full', className)}>
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-sm font-semibold">{toast.title}</p>
                {toast.description && <p className="mt-0.5 text-xs text-muted">{toast.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="rounded-md p-1 text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
                aria-label="Dismiss notification"
              >
                <X className="size-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
