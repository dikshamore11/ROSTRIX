import { Bell, BellOff, CheckCheck } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDismiss } from '@/hooks/useDismiss'
import { useSettings } from '@/hooks/useSettings'
import { ROUTES } from '@/lib/navigation'
import { notificationCategory } from '@/services/settingsService'
import { getNotifications } from '@/services/dashboardService'
import type { NotificationTone } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatRelativeTime } from '@/utils/date'

const TONE_DOT: Record<NotificationTone, string> = {
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
}

export function NotificationsMenu() {
  const navigate = useNavigate()
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [all, setItems] = useState(getNotifications)
  // Settings → Notifications: paused, or only the enabled categories.
  const prefs = useSettings().notifications
  const items = prefs.paused ? [] : all.filter((n) => prefs.categories[notificationCategory(n.path)])
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, open, close)

  const unread = items.filter((n) => !n.read).length

  const markAllRead = () => setItems((list) => list.map((n) => (items.some((i) => i.id === n.id) ? { ...n, read: true } : n)))

  const openItem = (id: string, path?: string) => {
    setItems((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)))
    setOpen(false)
    if (path) navigate(path)
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn('btn btn-ghost relative size-10 rounded-xl px-0', open && 'bg-surface-muted text-foreground')}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute top-1.5 right-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white ring-2 ring-surface">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div className="popover absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <p className="text-sm font-semibold">Notifications</p>
              <p className="text-xs text-muted">{unread ? `${unread} unread` : 'You’re all caught up'}</p>
            </div>
            <button
              type="button"
              onClick={markAllRead}
              disabled={unread === 0}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <CheckCheck className="size-3.5" aria-hidden="true" />
              Mark all read
            </button>
          </div>

          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center text-muted">
              <BellOff className="size-6" aria-hidden="true" />
              <p className="text-sm">{prefs.paused ? 'Notifications are paused' : 'No notifications'}</p>
            </div>
          ) : (
            <ul className="max-h-80 divide-y divide-border overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => openItem(n.id, n.path)}
                    className={cn(
                      'flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted',
                      !n.read && 'bg-brand-50/40',
                    )}
                  >
                    <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', TONE_DOT[n.tone])} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={cn('truncate text-sm', n.read ? 'font-medium' : 'font-semibold')}>{n.title}</span>
                        <span className="shrink-0 text-[11px] text-muted">{formatRelativeTime(n.timestamp)}</span>
                      </span>
                      <span className="mt-0.5 block text-xs text-muted">{n.description}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="border-t border-border p-2">
            <button
              type="button"
              className="btn btn-ghost h-8 w-full text-xs"
              onClick={() => {
                setOpen(false)
                navigate(`${ROUTES.settings}?section=notifications`)
              }}
            >
              Notification preferences
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
