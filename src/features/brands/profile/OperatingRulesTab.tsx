import { CalendarCheck, CalendarX, PencilLine, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { SectionCard } from '@/components/ui/SectionCard'
import { HOLIDAY_POLICY, matchPreset, OPERATING_PRESETS, describeSchedule } from '@/lib/brands'
import { WEEKDAYS } from '@/lib/workforce'
import { findProcess, getPublicHolidays } from '@/services/catalogService'
import { isOperatingDay, type BrandCoverage } from '@/services/coverageService'
import type { Brand, OperatingSchedule } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatLongDate, parseIsoDate, toIsoDate } from '@/utils/date'
import type { ProcessRuleTarget } from '../components/ProcessRuleModal'
import { ProcessBadge } from '../components/ProcessBadge'

interface Props {
  brand: Brand
  coverage: BrandCoverage
  onEditBrand: () => void
  onEditRule: (target: NonNullable<ProcessRuleTarget>) => void
}

export function OperatingRulesTab({ brand, coverage, onEditBrand, onEditRule }: Props) {
  const preset = matchPreset(brand.schedule)
  const todayIso = toIsoDate(new Date())
  const holidays = getPublicHolidays()
    .filter((h) => h.date >= todayIso)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4)
  const totalMin = brand.processes.reduce((s, r) => s + r.minStaff, 0)

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="min-w-0 space-y-6 xl:col-span-2">
        <SectionCard
          title="Brand operating calendar"
          description="Applies to every process unless it has its own calendar"
          action={
            <button type="button" className="btn btn-secondary h-8 text-xs" onClick={onEditBrand}>
              <PencilLine className="size-3.5" /> Edit
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {OPERATING_PRESETS.map((p) => (
              <div key={p.id} className={cn('rounded-xl border p-3', preset?.id === p.id ? 'border-brand-400 bg-brand-50 ring-2 ring-brand-500/10' : 'border-border opacity-70')}>
                <p className="flex items-center justify-between gap-2 text-sm font-semibold">
                  {p.label}
                  {preset?.id === p.id && <Badge tone="brand">Current</Badge>}
                </p>
                <p className="mt-0.5 text-xs text-muted">{p.description}</p>
              </div>
            ))}
          </div>
          {!preset && (
            <p className="mt-3 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-sm">
              <span className="font-semibold">Custom calendar:</span> {describeSchedule(brand.schedule)}
            </p>
          )}
          <div className="mt-4">
            <WeekRow schedule={brand.schedule} />
          </div>
        </SectionCard>

        <SectionCard title="Process-specific rules" description="Minimum staffing and calendar for each process" bodyClassName="p-0">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-y border-border bg-surface-muted/60 text-xs text-muted">
                  <th scope="col" className="px-5 py-2.5 font-medium">Process</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Min on duty</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Operating days</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Holidays</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Headcount</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">Rule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {coverage.processes.map((p) => (
                  <tr key={p.processId}>
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-2">
                        <ProcessBadge processId={p.processId} />
                        <span className="font-medium">{findProcess(p.processId)?.name}</span>
                      </span>
                    </td>
                    <td className="px-3 py-3 font-semibold tabular-nums">{p.minStaff}</td>
                    <td className="px-3 py-3">
                      <WeekRow schedule={p.schedule} compact />
                      <span className="mt-1 block text-[11px] text-muted">{p.inherited ? 'Inherited from brand' : 'Process-specific'}</span>
                    </td>
                    <td className="px-3 py-3 text-xs">{p.schedule.holidayPolicy === 'open' ? <Badge tone="info">Operates</Badge> : <Badge>Closed</Badge>}</td>
                    <td className="px-3 py-3 text-xs text-muted tabular-nums">
                      <span className={cn('font-semibold', p.assigned.length < p.recommended ? 'text-danger' : 'text-foreground')}>{p.assigned.length}</span> / {p.recommended} recommended
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button type="button" className="btn btn-ghost h-8 text-xs" onClick={() => onEditRule({ mode: 'edit', processId: p.processId })}>
                        <SlidersHorizontal className="size-3.5" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      <div className="min-w-0 space-y-6">
        <SectionCard title="Minimum coverage">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-2xl font-semibold tabular-nums">{brand.minDailyCoverage}</p>
              <p className="text-xs text-muted">distinct employees on duty per operating day</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">
            Process minimums add up to <strong className="text-foreground">{totalMin}</strong> seat{totalMin === 1 ? '' : 's'} per day; one employee can fill seats on several processes.
          </p>
          <button type="button" className="btn btn-secondary mt-4 h-9 w-full" onClick={onEditBrand}>
            Change minimum
          </button>
        </SectionCard>

        <SectionCard title="Public holidays" description={HOLIDAY_POLICY[brand.schedule.holidayPolicy].description}>
          <ul className="space-y-2.5">
            {holidays.map((h) => {
              const running = brand.status === 'paused' ? [] : coverage.processes.filter((p) => isOperatingDay(p.schedule, parseIsoDate(h.date)))
              return (
                <li key={h.date} className="flex items-start gap-3">
                  <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg', running.length ? 'bg-info/10 text-info' : 'bg-surface-muted text-muted')}>
                    {running.length ? <CalendarCheck className="size-4" /> : <CalendarX className="size-4" />}
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">{h.name}</p>
                    <p className="text-xs text-muted">{formatLongDate(parseIsoDate(h.date))}</p>
                    <p className="text-xs">
                      {running.length ? (
                        <span className="text-info">Operates · {running.map((p) => findProcess(p.processId)?.shortName).join(', ')}</span>
                      ) : (
                        <span className="text-muted">Closed</span>
                      )}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        </SectionCard>
      </div>
    </div>
  )
}

function WeekRow({ schedule, compact = false }: { schedule: OperatingSchedule; compact?: boolean }) {
  return (
    <ol className="flex gap-1" aria-label={`Operates ${describeSchedule(schedule)}`}>
      {WEEKDAYS.map((d) => {
        const on = schedule.days.includes(d.id)
        return (
          <li
            key={d.id}
            className={cn(
              'grid place-items-center rounded-md font-semibold',
              compact ? 'size-6 text-[10px]' : 'h-9 flex-1 text-xs',
              on ? 'bg-brand-600 text-white' : 'bg-surface-muted text-muted line-through',
            )}
            title={`${d.label}: ${on ? 'operating' : 'closed'}`}
          >
            {compact ? d.short[0] : d.short}
          </li>
        )
      })}
    </ol>
  )
}
