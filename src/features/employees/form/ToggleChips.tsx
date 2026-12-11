import { Check } from 'lucide-react'
import { cn } from '@/utils/cn'

interface Option<T extends string> {
  value: T
  label: string
  hint?: string
  /** Short marker shown on the chip, e.g. "Primary". */
  tag?: string
}

interface ToggleChipsProps<T extends string> {
  options: ReadonlyArray<Option<T>>
  value: T[]
  onChange: (value: T[]) => void
  label: string
  invalid?: boolean
  columns?: string
  describedBy?: string
  /** Selected values that can't be deselected (shown with a lock hint). */
  locked?: T[]
}

/** Multi-select rendered as toggleable chips (keeps selection order). */
export function ToggleChips<T extends string>({ options, value, onChange, label, invalid, columns = 'grid-cols-2 sm:grid-cols-3', describedBy, locked = [] }: ToggleChipsProps<T>) {
  const toggle = (v: T) => {
    if (value.includes(v) && locked.includes(v)) return
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
  }

  return (
    <div role="group" aria-label={label} aria-describedby={describedBy} className={cn('grid gap-2', columns)}>
      {options.map((o) => {
        const selected = value.includes(o.value)
        const isLocked = selected && locked.includes(o.value)
        return (
          <button
            key={o.value}
            type="button"
            role="checkbox"
            aria-checked={selected}
            aria-disabled={isLocked || undefined}
            title={isLocked ? 'Used in a brand assignment — remove the assignment first' : undefined}
            onClick={() => toggle(o.value)}
            className={cn(
              'flex min-w-0 items-center gap-2 rounded-control border px-3 py-2 text-left transition-all',
              selected
                ? 'border-brand-400 bg-brand-50 text-brand-800 ring-2 ring-brand-500/10'
                : cn('bg-surface hover:border-brand-200 hover:bg-surface-muted/60', invalid ? 'border-danger/50' : 'border-border'),
            )}
          >
            <span
              className={cn(
                'grid size-4 shrink-0 place-items-center rounded border transition-colors',
                selected ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-surface',
              )}
              aria-hidden="true"
            >
              {selected && <Check className="size-3" strokeWidth={3} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{o.label}</span>
              {o.hint && <span className="block truncate text-[11px] text-muted">{o.hint}</span>}
            </span>
            {selected && o.tag && <span className="shrink-0 rounded bg-brand-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">{o.tag}</span>}
            {isLocked && !o.tag && <span className="shrink-0 rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">In use</span>}
          </button>
        )
      })}
    </div>
  )
}
