import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/utils/cn'

interface PaginationProps {
  page: number
  pageSize: number
  total: number
  onChange: (page: number) => void
  itemLabel?: string
}

/** Compact page list with ellipses: 1 … 4 5 6 … 12 */
function pageList(page: number, count: number): Array<number | 'gap'> {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1)
  const pages = new Set([1, count, page - 1, page, page + 1].filter((p) => p >= 1 && p <= count))
  const sorted = [...pages].sort((a, b) => a - b)
  const out: Array<number | 'gap'> = []
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('gap')
    out.push(p)
  })
  return out
}

export function Pagination({ page, pageSize, total, onChange, itemLabel = 'results' }: PaginationProps) {
  const count = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)

  return (
    <nav aria-label="Pagination" className="flex flex-col items-center justify-between gap-3 sm:flex-row">
      <p className="text-xs text-muted">
        Showing{' '}
        <span className="font-semibold text-foreground tabular-nums">
          {from}–{to}
        </span>{' '}
        of <span className="font-semibold text-foreground tabular-nums">{total}</span> {itemLabel}
      </p>
      {count > 1 && (
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onChange(page - 1)} disabled={page === 1} className="btn btn-ghost size-8 px-0" aria-label="Previous page">
            <ChevronLeft className="size-4" />
          </button>
          {pageList(page, count).map((p, i) =>
            p === 'gap' ? (
              <span key={`gap-${i}`} className="px-1 text-xs text-muted">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onChange(p)}
                aria-current={p === page ? 'page' : undefined}
                className={cn(
                  'size-8 rounded-lg text-xs font-semibold tabular-nums transition-colors',
                  p === page ? 'bg-brand-600 text-white shadow-sm' : 'text-muted hover:bg-surface-muted hover:text-foreground',
                )}
              >
                {p}
              </button>
            ),
          )}
          <button type="button" onClick={() => onChange(page + 1)} disabled={page === count} className="btn btn-ghost size-8 px-0" aria-label="Next page">
            <ChevronRight className="size-4" />
          </button>
        </div>
      )}
    </nav>
  )
}
