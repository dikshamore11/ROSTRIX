import type { LucideIcon } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import { cn } from '@/utils/cn'

export interface TabItem<T extends string> {
  id: T
  label: string
  icon?: LucideIcon
  count?: number
}

interface TabsProps<T extends string> {
  tabs: ReadonlyArray<TabItem<T>>
  value: T
  onChange: (id: T) => void
  label: string
  idPrefix: string
}

/** Underline tabs with roving keyboard focus (←/→, Home/End). */
export function Tabs<T extends string>({ tabs, value, onChange, label, idPrefix }: TabsProps<T>) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((t) => t.id === value)
    const map: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }
    if (!(e.key in map)) return
    e.preventDefault()
    const next = tabs[(map[e.key] + tabs.length) % tabs.length]
    onChange(next.id)
    document.getElementById(`${idPrefix}-tab-${next.id}`)?.focus()
  }

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex gap-1 overflow-x-auto border-b border-border">
      {tabs.map(({ id, label: text, icon: Icon, count }) => {
        const active = id === value
        return (
          <button
            key={id}
            id={`${idPrefix}-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`${idPrefix}-panel-${id}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(id)}
            className={cn(
              'relative flex shrink-0 items-center gap-2 px-3.5 pt-2 pb-3 text-sm font-medium whitespace-nowrap transition-colors',
              active ? 'text-brand-700' : 'text-muted hover:text-foreground',
            )}
          >
            {Icon && <Icon className="size-4" aria-hidden="true" />}
            {text}
            {count !== undefined && (
              <span className={cn('rounded-full px-1.5 text-[11px] tabular-nums', active ? 'bg-brand-100 text-brand-700' : 'bg-surface-muted')}>{count}</span>
            )}
            <span
              className={cn('absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand-600 transition-opacity', active ? 'opacity-100' : 'opacity-0')}
              aria-hidden="true"
            />
          </button>
        )
      })}
    </div>
  )
}
