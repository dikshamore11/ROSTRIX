import { useId } from 'react'
import { cn } from '@/utils/cn'

interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  description?: string
  disabled?: boolean
  className?: string
}

/** Accessible on/off toggle with a label and optional description. */
export function Switch({ checked, onChange, label, description, disabled = false, className }: SwitchProps) {
  const id = useId()
  return (
    <div className={cn('flex items-start justify-between gap-4 rounded-xl p-3 transition-colors hover:bg-surface-muted/60', disabled && 'opacity-60', className)}>
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors duration-200',
          checked ? 'bg-linear-to-r from-brand-500 to-brand-600 shadow-inner shadow-brand-900/20' : 'bg-slate-200',
        )}
      >
        <span
          className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-transform duration-200', checked && 'translate-x-5')}
        />
      </button>
    </div>
  )
}
