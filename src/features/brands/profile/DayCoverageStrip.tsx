import type { CoverageDay } from '@/services/coverageService'
import { cn } from '@/utils/cn'
import { parseIsoDate } from '@/utils/date'

/** Compact per-day tiles: available / required with health colouring. */
export function DayCoverageStrip({ days, tracked }: { days: CoverageDay[]; tracked: boolean }) {
  return (
    <ol className="grid grid-cols-4 gap-2 sm:grid-cols-7">
      {days.map((d) => {
        const date = parseIsoDate(d.date)
        const short = d.processes.some((p) => p.operating && p.available < p.required) || d.belowMinimum
        const available = d.processes.reduce((s, p) => s + Math.min(p.available, p.required), 0)
        return (
          <li
            key={d.date}
            className={cn(
              'rounded-xl border p-2.5 text-center',
              !tracked || !d.operating ? 'border-dashed border-border bg-surface-muted/50 text-muted' : short ? 'border-danger/30 bg-danger/5' : 'border-success/30 bg-success/5',
            )}
            title={d.holiday ?? undefined}
          >
            <p className="text-[11px] font-medium text-muted">{date.toLocaleDateString('en-IN', { weekday: 'short' })}</p>
            <p className="text-sm font-semibold">{date.getDate()}</p>
            <p className={cn('mt-1 text-xs font-semibold tabular-nums', tracked && d.operating && (short ? 'text-danger' : 'text-success'))}>
              {!tracked ? '—' : d.operating ? `${available}/${d.required}` : 'Closed'}
            </p>
            {d.holiday && <p className="mt-0.5 truncate text-[10px] text-violet-600">{d.holiday}</p>}
          </li>
        )
      })}
    </ol>
  )
}
