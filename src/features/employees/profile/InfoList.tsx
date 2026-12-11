import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export interface InfoItem {
  label: string
  value: ReactNode
  icon?: LucideIcon
}

/** Two-column definition list used across profile panels. */
export function InfoList({ items }: { items: InfoItem[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map(({ label, value, icon: Icon }) => (
        <div key={label} className="flex min-w-0 gap-3">
          {Icon && (
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-surface-muted text-muted">
              <Icon className="size-4" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-0.5 truncate text-sm font-medium">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  )
}
