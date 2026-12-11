import { ChevronDown, CircleQuestionMark, LogOut, Settings, User } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '@/components/ui/toast-context'
import { useDismiss } from '@/hooks/useDismiss'
import { useSettings } from '@/hooks/useSettings'
import { initialsOf } from '@/services/settingsService'
import { ROUTES } from '@/lib/navigation'
import { cn } from '@/utils/cn'

export function UserMenu() {
  const navigate = useNavigate()
  const toast = useToast()
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  // Demo identity (Settings → My profile) until Supabase auth is connected.
  const { profile, organisation } = useSettings()
  const CURRENT_USER = { name: profile.name, email: profile.email, role: profile.jobTitle }
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, open, close)

  const run = (action: () => void) => () => {
    setOpen(false)
    action()
  }

  const items = [
    {
      label: 'My profile',
      icon: User,
      onClick: run(() => navigate(`${ROUTES.settings}?section=profile`)),
    },
    { label: 'Settings', icon: Settings, onClick: run(() => navigate(ROUTES.settings)) },
    {
      label: 'Help & support',
      icon: CircleQuestionMark,
      onClick: run(() => toast({ title: 'Help centre', description: 'Documentation and support links are coming soon.' })),
    },
  ]

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        className={cn(
          'flex items-center gap-2.5 rounded-xl p-1 pr-2 transition-colors hover:bg-surface-muted',
          open && 'bg-surface-muted',
        )}
      >
        <span className="grid size-9 place-items-center rounded-full bg-linear-to-br from-brand-500 to-violet-600 text-sm font-semibold text-white">
          {initialsOf(profile.name)}
        </span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block text-sm font-semibold">{CURRENT_USER.name}</span>
          <span className="block text-[11px] text-muted">{CURRENT_USER.role}</span>
        </span>
        <ChevronDown className={cn('hidden size-4 text-muted transition-transform md:block', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open && (
        <div className="popover absolute right-0 z-50 mt-2 w-60 p-1.5" role="menu">
          <div className="px-3 py-2.5">
            <p className="text-sm font-semibold">{CURRENT_USER.name}</p>
            <p className="truncate text-xs text-muted">{CURRENT_USER.email}</p>
            <p className="mt-1 truncate text-[11px] font-medium text-brand-700">{organisation.name}</p>
          </div>
          <div className="my-1 border-t border-border" />
          {items.map(({ label, icon: Icon, onClick }) => (
            <button key={label} type="button" role="menuitem" onClick={onClick} className="nav-link w-full py-2 text-foreground/80">
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </button>
          ))}
          <div className="my-1 border-t border-border" />
          <button
            type="button"
            role="menuitem"
            onClick={run(() => toast({ title: 'Sign out unavailable', description: 'Sign-in and sign-out arrive with Supabase authentication.', tone: 'warning' }))}
            className="nav-link w-full py-2 text-danger hover:bg-danger/10 hover:text-danger"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}
