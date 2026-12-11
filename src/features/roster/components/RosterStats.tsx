import { CalendarOff, CalendarRange, Gauge, Plane, TriangleExclamationPoint, UserRoundCheck, UserRoundX, UsersRound, type LucideIcon } from 'lucide-react'
import { COVERAGE_TARGET } from '@/lib/brands'
import { cn } from '@/utils/cn'
import type { RosterKpis } from '../model'

export type RosterKpiAction = 'all' | 'scheduled' | 'off' | 'leave' | 'holidays' | 'unassigned' | 'conflict' | 'coverage'

interface Props {
  kpis: RosterKpis
  active: RosterKpiAction | null
  onSelect: (action: RosterKpiAction) => void
}

/** Eight roster KPIs, all computed from the month's roster entries and availability. */
export function RosterStats({ kpis, active, onSelect }: Props) {
  const pctScheduled = kpis.totalEmployees ? Math.round((kpis.scheduledEmployees / kpis.totalEmployees) * 100) : 0
  const stats: Array<{ id: RosterKpiAction; label: string; value: string | number; hint: string; icon: LucideIcon; tone: string; title: string }> = [
    {
      id: 'all',
      label: 'Total employees',
      value: kpis.totalEmployees,
      hint: 'Active workforce this month',
      icon: UsersRound,
      tone: 'bg-indigo-50 text-indigo-600 ring-indigo-100',
      title: 'Show all employees',
    },
    {
      id: 'scheduled',
      label: 'Scheduled employees',
      value: kpis.scheduledEmployees,
      hint: `${pctScheduled}% have at least one shift`,
      icon: UserRoundCheck,
      tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
      title: 'Show fully assigned employees',
    },
    {
      id: 'off',
      label: 'Weekly offs',
      value: kpis.weeklyOffs,
      hint: kpis.markedOff ? `Employee-days · ${kpis.markedOff} rostered` : 'Employee-days this month',
      icon: CalendarOff,
      tone: 'bg-slate-100 text-slate-600 ring-slate-200',
      title: 'Show employees with rostered offs',
    },
    {
      id: 'leave',
      label: 'On approved leave',
      value: kpis.onLeaveEmployees,
      hint: `${kpis.leaveDays} leave day${kpis.leaveDays === 1 ? '' : 's'} this month`,
      icon: Plane,
      tone: 'bg-amber-50 text-amber-600 ring-amber-100',
      title: 'Show employees on approved leave',
    },
    {
      id: 'holidays',
      label: 'Public holidays',
      value: kpis.publicHolidays.length,
      hint: kpis.publicHolidays.length ? kpis.publicHolidays.join(', ') : 'None this month',
      icon: CalendarRange,
      tone: 'bg-rose-50 text-rose-600 ring-rose-100',
      title: 'Open the first public holiday’s staffing summary',
    },
    {
      id: 'unassigned',
      label: 'Unassigned shifts',
      value: kpis.unassigned,
      hint: `${kpis.openSlots} open coverage slot${kpis.openSlots === 1 ? '' : 's'}`,
      icon: UserRoundX,
      tone: kpis.unassigned ? 'bg-orange-50 text-orange-600 ring-orange-100' : 'bg-slate-100 text-slate-500 ring-slate-200',
      title: 'Show employees with unassigned days',
    },
    {
      id: 'conflict',
      label: 'Scheduling conflicts',
      value: kpis.conflicts,
      hint: kpis.conflicts ? `${kpis.conflictEmployees} employee${kpis.conflictEmployees === 1 ? '' : 's'} affected` : 'No rule violations',
      icon: TriangleExclamationPoint,
      tone: kpis.conflicts ? 'bg-rose-50 text-rose-600 ring-rose-100' : 'bg-emerald-50 text-emerald-600 ring-emerald-100',
      title: 'Show employees with conflicts',
    },
    {
      id: 'coverage',
      label: 'Overall coverage',
      value: kpis.coverage === null ? '—' : `${kpis.coverage}%`,
      hint:
        kpis.coverage === null ? 'No staffing requirement' : kpis.coverageOnTarget ? `On target (≥ ${COVERAGE_TARGET}%)` : `Below ${COVERAGE_TARGET}% target`,
      icon: Gauge,
      tone: kpis.coverageOnTarget ? 'bg-sky-50 text-sky-600 ring-sky-100' : 'bg-rose-50 text-rose-600 ring-rose-100',
      title: 'Open coverage tracking',
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:gap-4 print:hidden">
      {stats.map(({ id, label, value, hint, icon: Icon, tone, title }) => (
        <button
          key={id}
          type="button"
          aria-pressed={active === id}
          onClick={() => onSelect(id)}
          title={title}
          className={cn('card card-interactive flex items-center gap-3 p-4 text-left', active === id && 'border-brand-300 ring-2 ring-brand-500/15')}
        >
          <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl ring-1', tone)}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-xs font-medium text-muted">{label}</span>
            <span className="block text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
            <span className="hidden truncate text-[11px] text-muted sm:block">{hint}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
