import { cn } from '@/utils/cn'

interface FilterChipsProps<T extends string> {
  options: ReadonlyArray<{ value: T; label: string; count?: number }>
  value: T
  onChange: (value: T) => void
  label: string
  /** `lg` gives 40px touch targets (mobile toolbars). */
  size?: 'md' | 'lg'
}

export function FilterChips<T extends string>({ options, value, onChange, label, size = 'md' }: FilterChipsProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1 rounded-full bg-surface-muted p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn('chip', size === 'lg' && 'h-10 px-5 text-sm', o.value === value && 'chip-active shadow-sm')}
        >
          {o.label}
          {o.count !== undefined && <span className={cn('tabular-nums', o.value === value ? 'text-white/80' : 'text-muted/70')}>{o.count}</span>}
        </button>
      ))}
    </div>
  )
}
