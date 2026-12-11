import { ChevronLeft, ChevronRight, Clock } from 'lucide-react'
import { useMemo, useState } from 'react'
import { SectionCard } from '@/components/ui/SectionCard'
import { SHIFTS, WEEKDAYS } from '@/lib/workforce'
import { findBrand } from '@/services/catalogService'
import { getMonthRoster, summariseMonth } from '@/services/rosterService'
import type { Employee, RosterDayStatus } from '@/types/domain'
import { cn } from '@/utils/cn'
import { parseIsoDate, toIsoDate } from '@/utils/date'
import { ROSTER_STATUS } from './rosterMeta'
import { useLeaves } from '@/hooks/useLeaves'
import { useRosterPlans } from '@/hooks/useRoster'

const LEGEND: RosterDayStatus[] = ['working', 'weekly_off', 'leave', 'holiday', 'absent']

export function AvailabilityTab({ employee }: { employee: Employee }) {
  const now = new Date()
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() })
  // Approved leave changes the roster; re-derive when leave records change.
  const leaveRecords = useLeaves()
  const rosterPlans = useRosterPlans()
  // eslint-disable-next-line react-hooks/exhaustive-deps -- leave records and saved rosters feed availability via rosterService
  const days = useMemo(() => getMonthRoster(employee, cursor.year, cursor.month), [employee, cursor, leaveRecords, rosterPlans])
  const summary = useMemo(() => summariseMonth(days), [days])
  const todayIso = toIsoDate(now)

  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  // Monday-first offset for the first day of the month.
  const leading = (new Date(cursor.year, cursor.month, 1).getDay() + 6) % 7
  const shift = (delta: number) =>
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })
  const isCurrentMonth = cursor.year === now.getFullYear() && cursor.month === now.getMonth()

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="space-y-6">
        <SectionCard title="Weekly off configuration" description="Applied every week when rosters are generated">
          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAYS.map((d) => {
              const off = employee.weeklyOff.includes(d.id)
              return (
                <div
                  key={d.id}
                  className={cn(
                    'flex flex-col items-center rounded-xl py-2.5 text-xs font-semibold ring-1',
                    off ? 'bg-sky-500 text-white ring-sky-500' : 'bg-surface-muted text-muted ring-border',
                  )}
                  title={`${d.label}: ${off ? 'Weekly off' : 'Working day'}`}
                >
                  {d.short}
                  <span className="mt-1 text-[10px] font-medium opacity-80">{off ? 'Off' : 'On'}</span>
                </div>
              )
            })}
          </div>
          <div className="mt-4 flex items-center gap-3 rounded-xl bg-surface-muted/70 p-3">
            <span className="grid size-9 place-items-center rounded-lg bg-brand-50 text-brand-600">
              <Clock className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium">{SHIFTS[employee.shift].label} shift</p>
              <p className="text-xs text-muted">{SHIFTS[employee.shift].hours} · default assignment</p>
            </div>
          </div>
        </SectionCard>

        <SectionCard title={`${monthLabel} summary`}>
          <dl className="grid grid-cols-2 gap-2">
            {[
              ['Scheduled shifts', summary.scheduled],
              ['Worked', summary.worked],
              ['Absent', summary.absent],
              ['Leave days', summary.leave],
              ['Weekly offs', summary.weeklyOff],
              ['Holidays', summary.holidays],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-surface-muted/70 px-3 py-2">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="text-lg font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </SectionCard>
      </div>

      <SectionCard
        className="xl:col-span-2"
        title="Availability calendar"
        description="Derived roster — final assignments come from the scheduling engine"
        action={
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => shift(-1)} className="btn btn-ghost size-8 px-0" aria-label="Previous month">
              <ChevronLeft className="size-4" />
            </button>
            <span className="min-w-32 text-center text-sm font-semibold">{monthLabel}</span>
            <button type="button" onClick={() => shift(1)} className="btn btn-ghost size-8 px-0" aria-label="Next month">
              <ChevronRight className="size-4" />
            </button>
            {!isCurrentMonth && (
              <button type="button" onClick={() => setCursor({ year: now.getFullYear(), month: now.getMonth() })} className="btn btn-secondary ml-1 h-8 px-3 text-xs">
                Today
              </button>
            )}
          </div>
        }
      >
        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
          {LEGEND.map((s) => (
            <span key={s} className="flex items-center gap-1.5">
              <span className={cn('size-2.5 rounded-full', ROSTER_STATUS[s].dot)} aria-hidden="true" />
              {ROSTER_STATUS[s].label}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {WEEKDAYS.map((d) => (
            <div key={d.id} className="pb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
              {d.short}
            </div>
          ))}
          {Array.from({ length: leading }, (_, i) => (
            <div key={`pad-${i}`} aria-hidden="true" />
          ))}
          {days.map((d) => {
            const meta = ROSTER_STATUS[d.status]
            const date = parseIsoDate(d.date)
            const brand = d.brandId ? findBrand(d.brandId)?.name : undefined
            const detail = [meta.label, d.shift && `${SHIFTS[d.shift].label} ${SHIFTS[d.shift].hours}`, brand, d.label].filter(Boolean).join(' · ')
            return (
              <div
                key={d.date}
                title={`${date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} — ${detail}`}
                className={cn(
                  'flex min-h-16 flex-col items-start rounded-lg p-1.5 text-left ring-1 transition-transform hover:scale-[1.03] sm:min-h-20 sm:p-2',
                  meta.cell,
                  d.date === todayIso && 'ring-2 ring-brand-600',
                )}
              >
                <span className={cn('text-xs font-semibold tabular-nums sm:text-sm', d.date === todayIso && 'rounded-md bg-brand-600 px-1.5 text-white')}>
                  {date.getDate()}
                </span>
                <span className="mt-auto hidden w-full truncate text-[10px] font-medium sm:block">
                  {d.shift ? SHIFTS[d.shift].label : d.label ?? (d.status === 'not_joined' ? '' : meta.label)}
                </span>
                {brand && <span className="hidden w-full truncate text-[10px] opacity-70 md:block">{brand}</span>}
              </div>
            )
          })}
        </div>
      </SectionCard>
    </div>
  )
}
