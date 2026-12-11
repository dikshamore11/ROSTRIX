import { COVERAGE_TARGET, coverageTone } from '@/lib/brands'
import { cn } from '@/utils/cn'

const barTone = (percent: number) => (percent >= COVERAGE_TARGET ? 'bg-success' : percent >= COVERAGE_TARGET - 10 ? 'bg-warning' : 'bg-danger')

/** Percentage + bar with a target tick. `null` renders "Not tracked" (paused brands). */
export function CoverageMeter({ percent, className, compact = false }: { percent: number | null; className?: string; compact?: boolean }) {
  if (percent === null) return <span className={cn('text-xs text-muted', className)}>Not tracked</span>
  const value = Math.round(percent)
  return (
    <div className={cn('min-w-0', className)} title={`${percent}% of required staffing over the next 14 days (target ${COVERAGE_TARGET}%)`}>
      <div className="flex items-baseline justify-between gap-2">
        <span className={cn('font-semibold tabular-nums', compact ? 'text-sm' : 'text-base', coverageTone(value))}>{value}%</span>
        {!compact && <span className="text-[11px] text-muted">target {COVERAGE_TARGET}%</span>}
      </div>
      <div className="relative mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted">
        <div className={cn('h-full rounded-full transition-all', barTone(value))} style={{ width: `${Math.min(100, value)}%` }} />
        <span className="absolute inset-y-0 w-px bg-slate-400/70" style={{ left: `${COVERAGE_TARGET}%` }} aria-hidden="true" />
      </div>
    </div>
  )
}
