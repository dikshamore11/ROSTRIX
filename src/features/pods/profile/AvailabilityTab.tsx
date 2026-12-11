import { CalendarOff, PartyPopper } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { SectionCard } from '@/components/ui/SectionCard'
import { COVERAGE_WINDOW_DAYS } from '@/lib/brands'
import { ROUTES } from '@/lib/navigation'
import { getPublicHolidays } from '@/services/catalogService'
import { getLeavesForEmployee, leaveTypeName } from '@/services/leaveService'
import type { PodAvailabilityDay, PodOverview } from '@/services/podMetrics'
import { getRosterDay, startOfToday } from '@/services/rosterService'
import type { RosterDayStatus } from '@/types/domain'
import { cn } from '@/utils/cn'
import { addDays, formatDateRange, formatShortDate, parseIsoDate, toIsoDate } from '@/utils/date'

interface Props {
  overview: PodOverview
  days: PodAvailabilityDay[]
}

const CELL: Partial<Record<RosterDayStatus, { label: string; className: string }>> = {
  working: { label: 'W', className: 'bg-emerald-50 text-emerald-700' },
  weekly_off: { label: 'Off', className: 'bg-surface-muted text-muted' },
  leave: { label: 'L', className: 'bg-amber-50 text-amber-700' },
  holiday: { label: 'H', className: 'bg-violet-50 text-violet-700' },
  not_joined: { label: '–', className: 'text-muted' },
}

export function AvailabilityTab({ overview: o, days }: Props) {
  const today = days[0]
  const start = startOfToday()
  const week = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const members = o.members.filter((e) => e.status !== 'inactive')
  const windowEnd = toIsoDate(addDays(start, COVERAGE_WINDOW_DAYS - 1))
  const todayIso = toIsoDate(start)
  const leaves = members
    .flatMap((e) => getLeavesForEmployee(e.id).map((l) => ({ ...l, employee: e })))
    .filter((l) => l.status === 'approved' && l.endDate >= todayIso && l.startDate <= windowEnd)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
  const extended = members.filter((e) => e.status === 'on_leave')
  const holidays = getPublicHolidays().filter((h) => h.date >= todayIso && h.date <= windowEnd)
  const shortDays = days.filter((d) => d.shortfall > 0)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Working today" value={today.working.length} hint={`of ${members.length} active members`} tone="text-success" />
        <Stat label="Weekly off" value={today.weeklyOff.length} hint="Scheduled day off" />
        <Stat label="On leave" value={today.leave.length} hint="Approved or extended" tone={today.leave.length ? 'text-warning' : undefined} />
        <Stat label="Holiday" value={today.holidayOff.length} hint={today.holiday ?? 'No public holiday today'} />
        <Stat label="Seats required" value={today.required} hint="Pod brands today" />
        <Stat label="Shortage today" value={today.shortfall} hint={`${shortDays.length} short day${shortDays.length === 1 ? '' : 's'} in ${COVERAGE_WINDOW_DAYS}`} tone={today.shortfall ? 'text-danger' : 'text-success'} />
      </div>

      <SectionCard title="Next 14 days" description="Available pod members vs seats required by the pod's brands; shortage comes from the brand coverage forecast" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
                {['Date', 'Working', 'Weekly off', 'On leave', 'Holiday', 'Seats required', 'Shortage'].map((h, i) => (
                  <th key={h} scope="col" className={cn('px-3 py-2.5 font-medium whitespace-nowrap', i === 0 && 'pl-5', i > 0 && 'text-right', i === 6 && 'pr-5')}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {days.map((d) => (
                <tr key={d.date} className={d.shortfall ? 'bg-danger/3' : undefined}>
                  <td className="py-2 pr-3 pl-5 whitespace-nowrap">
                    <span className="font-medium">{parseIsoDate(d.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                    {d.holiday && <span className="ml-2 text-xs text-violet-700">{d.holiday}</span>}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold text-success">{d.working.length}</td>
                  <td className="px-3 py-2 text-right text-muted">{d.weeklyOff.length}</td>
                  <td className="px-3 py-2 text-right">{d.leave.length || <span className="text-muted">0</span>}</td>
                  <td className="px-3 py-2 text-right">{d.holidayOff.length || <span className="text-muted">0</span>}</td>
                  <td className="px-3 py-2 text-right">{d.required}</td>
                  <td className="py-2 pr-5 pl-3 text-right">{d.shortfall ? <span className="font-semibold text-danger">−{d.shortfall}</span> : <span className="text-success">None</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="This week by member" description="W working · Off weekly off · L leave · H public holiday" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-center text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-muted">
                <th scope="col" className="px-5 py-2 text-left font-medium">Member</th>
                {week.map((d) => (
                  <th key={d.toISOString()} scope="col" className="px-1 py-2 font-medium">
                    <span className="block">{d.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
                    <span className="block tabular-nums">{d.getDate()}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {members.map((e) => (
                <tr key={e.id}>
                  <th scope="row" className="px-5 py-1.5 text-left font-medium">
                    <Link to={`${ROUTES.employees}/${e.id}?tab=availability`} className="flex items-center gap-2 text-sm hover:text-brand-700">
                      <Avatar name={e.name} size="xs" />
                      <span className="truncate">{e.name}</span>
                    </Link>
                  </th>
                  {week.map((d) => {
                    const day = getRosterDay(e, d, start)
                    const cell = CELL[day.status] ?? CELL.working!
                    return (
                      <td key={day.date} className="px-1 py-1.5">
                        <span title={`${formatShortDate(day.date)}: ${day.label ?? day.status.replace('_', ' ')}`} className={cn('inline-grid h-7 w-10 place-items-center rounded-md font-semibold', cell.className)}>
                          {cell.label}
                        </span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard title="Approved leave" description={`Members away in the next ${COVERAGE_WINDOW_DAYS} days`}>
          {leaves.length === 0 && extended.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted">
              <CalendarOff className="size-4" aria-hidden="true" /> No approved leave in this window.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {extended.map((e) => (
                <li key={e.id} className="flex items-center gap-3 py-2 text-sm">
                  <Avatar name={e.name} size="sm" />
                  <span className="min-w-0 flex-1 truncate font-medium">{e.name}</span>
                  <span className="text-xs text-warning">Extended leave</span>
                </li>
              ))}
              {leaves.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-2 text-sm">
                  <Avatar name={l.employee.name} size="sm" />
                  <span className="min-w-0 flex-1 truncate font-medium">{l.employee.name}</span>
                  <span className="text-xs text-muted">
                    {leaveTypeName(l.typeId)} · {formatDateRange(l.startDate, l.endDate)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard title="Public holidays" description={`In the next ${COVERAGE_WINDOW_DAYS} days`}>
          {holidays.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted">
              <PartyPopper className="size-4" aria-hidden="true" /> No public holidays in this window.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {holidays.map((h) => (
                <li key={h.date} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="font-medium">{h.name}</span>
                  <span className="text-xs text-muted">
                    {formatShortDate(h.date)} · {days.find((d) => d.date === h.date)?.working.length ?? 0} on holiday duty
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  )
}

function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint: string; tone?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={cn('mt-1 text-2xl font-semibold tracking-tight tabular-nums', tone)}>{value}</p>
      <p className="mt-0.5 truncate text-[11px] text-muted">{hint}</p>
    </div>
  )
}
