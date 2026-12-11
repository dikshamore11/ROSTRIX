import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AppSettings, SettingsErrors } from '@/services/settingsService'
import { cn } from '@/utils/cn'

export type EditableSection = 'organisation' | 'profile' | 'notifications' | 'appearance' | 'roster'

export interface SectionProps<K extends EditableSection> {
  value: AppSettings[K]
  onChange: (patch: Partial<AppSettings[K]>) => void
  errors: SettingsErrors
}

/** Card wrapper for a group of settings. */
export function SettingsGroup({ title, description, icon: Icon, action, children, className }: { title: string; description?: string; icon?: LucideIcon; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('card p-5 sm:p-6', className)}>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {Icon && (
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand-50 to-violet-100 text-brand-600 ring-1 ring-brand-100">
              <Icon className="size-5" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="section-title">{title}</h2>
            {description && <p className="section-subtitle">{description}</p>}
          </div>
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

/** Toggle chips for picking weekdays. */
export function DayPicker({ value, onChange, label, invalid }: { value: string[]; onChange: (days: string[]) => void; label: string; invalid?: boolean }) {
  const days = [
    ['mon', 'Mon'],
    ['tue', 'Tue'],
    ['wed', 'Wed'],
    ['thu', 'Thu'],
    ['fri', 'Fri'],
    ['sat', 'Sat'],
    ['sun', 'Sun'],
  ] as const
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap gap-1.5', invalid && 'rounded-xl ring-2 ring-danger/30 ring-offset-2')}>
      {days.map(([id, short]) => {
        const on = value.includes(id)
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((d) => d !== id) : days.map(([d]) => d).filter((d) => d === id || value.includes(d)))}
            className={cn(
              'h-9 min-w-12 rounded-lg border px-2.5 text-xs font-semibold transition-all',
              on ? 'border-brand-500 bg-brand-600 text-white shadow-sm shadow-brand-600/25' : 'border-border bg-white text-muted hover:border-brand-200 hover:text-foreground',
            )}
          >
            {short}
          </button>
        )
      })}
    </div>
  )
}
