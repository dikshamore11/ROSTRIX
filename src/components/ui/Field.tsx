import { CircleExclamationPoint } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

interface FieldProps {
  label: string
  htmlFor?: string
  required?: boolean
  hint?: ReactNode
  error?: string
  className?: string
  children: ReactNode
}

/** Label + control + hint/error wrapper for consistent form layout. */
export function Field({ label, htmlFor, required, hint, error, className, children }: FieldProps) {
  const Tag = htmlFor ? 'label' : 'span'
  return (
    <div className={cn('min-w-0', className)}>
      <Tag htmlFor={htmlFor} className="label">
        {label}
        {required && (
          <span className="ml-0.5 text-danger" aria-hidden="true">
            *
          </span>
        )}
      </Tag>
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} className="mt-1.5 flex items-center gap-1 text-xs font-medium text-danger" role="alert">
          <CircleExclamationPoint className="size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>
      )}
    </div>
  )
}
