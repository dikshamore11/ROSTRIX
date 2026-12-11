import { CircleCheck, TriangleExclamationPoint } from 'lucide-react'
import { useProcesses } from '@/hooks/useBrands'
import type { LeaveProcessImpact } from '@/services/leaveImpact'
import { formatShortDate } from '@/utils/date'

interface Props {
  impact: LeaveProcessImpact[]
  /** Pending = simulated as approved. */
  simulated: boolean
}

/** Brand-process staffing effect of a leave. */
export function LeaveImpactList({ impact, simulated }: Props) {
  const processes = useProcesses()
  const name = (id: string) => processes.find((p) => p.id === id)?.shortName ?? id

  if (impact.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border p-3 text-xs text-muted">
        No active brand-process assignments are affected (no remaining operating days, or no assignments).
      </p>
    )
  }
  return (
    <ul className="space-y-2">
      {impact.map((i) => {
        const caused = i.causedDays
        const short = i.shortDays.length
        const bad = simulated ? caused > 0 : short > 0
        return (
          <li key={`${i.brand.id}-${i.processId}`} className="flex items-start gap-2.5 rounded-xl border border-border p-2.5 text-xs">
            {bad ? (
              <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            ) : (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-medium text-foreground">
                {i.brand.name} · {name(i.processId)} <span className="font-normal text-muted">(min {i.minStaff}/day)</span>
              </p>
              <p className="text-muted">
                {i.operatingDays === 0
                  ? 'Not operating during this leave.'
                  : simulated
                    ? caused > 0
                      ? `Approving drops ${caused} of ${i.operatingDays} operating day${i.operatingDays === 1 ? '' : 's'} below minimum (${i.shortDays
                          .filter((d) => d.causedByLeave)
                          .slice(0, 4)
                          .map((d) => formatShortDate(d.date))
                          .join(', ')}${caused > 4 ? '…' : ''}).`
                      : short > 0
                        ? `Already short on ${short} day${short === 1 ? '' : 's'}; this leave does not make it worse.`
                        : `Stays at or above minimum on all ${i.operatingDays} operating days.`
                    : short > 0
                      ? `Below minimum on ${short} of ${i.operatingDays} operating days during this leave.`
                      : `Covered on all ${i.operatingDays} operating days.`}
              </p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
