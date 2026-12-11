import { cn } from '@/utils/cn'

interface TagListProps {
  tags: string[]
  /** Max tags shown before collapsing into "+N". */
  max?: number
  className?: string
}

/** Compact tag chips with overflow counter (full list in the tooltip). */
export function TagList({ tags, max = 2, className }: TagListProps) {
  if (tags.length === 0) return <span className="text-xs text-muted">—</span>
  const shown = tags.slice(0, max)
  const hidden = tags.length - shown.length
  return (
    <div className={cn('flex flex-wrap items-center gap-1', className)} title={tags.join(', ')}>
      {shown.map((t) => (
        <span key={t} className="inline-flex items-center rounded-md border border-brand-100 bg-brand-50/60 px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-brand-700">
          {t}
        </span>
      ))}
      {hidden > 0 && (
        <span className="inline-flex items-center rounded-md bg-surface-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted">+{hidden}</span>
      )}
    </div>
  )
}
