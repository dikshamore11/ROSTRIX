import { CalendarCheck, Plane } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { SHIFTS } from '@/lib/workforce'
import { findBrand } from '@/services/catalogService'
import { leaveTypeName } from '@/services/leaveService'
import type { MonthSummary } from '@/services/rosterService'
import type { LeaveRequest, RosterDay } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatDateRange, parseIsoDate, toIsoDate } from '@/utils/date'
import { ROSTER_STATUS } from './rosterMeta'

/* ----------------------------- Attendance ring ---------------------------- */

export function AttendanceSummary({ summary, monthLabel }: { summary: MonthSummary; monthLabel: string }) {
  const rate = summary.attendanceRate
  const radius = 34
  const circumference = 2 * Math.PI * radius
  const pct = rate ?? 0

  const rows = [
    { label: 'Days worked', value: summary.worked, dot: ROSTER_STATUS.working.dot },
    { label: 'Absent', value: summary.absent, dot: ROSTER_STATUS.absent.dot },
    { label: 'Leave days', value: summary.leave, dot: ROSTER_STATUS.leave.dot },
    { label: 'Weekly offs', value: summary.weeklyOff, dot: ROSTER_STATUS.weekly_off.dot },
    { label: 'Holidays', value: summary.holidays, dot: ROSTER_STATUS.holiday.dot },
    { label: 'Upcoming', value: summary.upcomingShifts, dot: 'bg-brand-200' },
  ]

  return (
    <div>
      <div className="flex items-center gap-5">
        <div className="relative size-24 shrink-0">
          <svg viewBox="0 0 80 80" className="size-full -rotate-90" aria-hidden="true">
            <circle cx="40" cy="40" r={radius} fill="none" strokeWidth="8" className="stroke-surface-muted" />
            <circle
              cx="40"
              cy="40"
              r={radius}
              fill="none"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - pct / 100)}
              className={cn('transition-[stroke-dashoffset] duration-700', pct >= 95 ? 'stroke-emerald-500' : pct >= 85 ? 'stroke-amber-500' : 'stroke-rose-500')}
            />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <p className="text-lg font-semibold tabular-nums">{rate === null ? '—' : `${rate}%`}</p>
              <p className="text-[10px] text-muted">attendance</p>
            </div>
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold">{monthLabel}</p>
          <p className="mt-0.5 text-xs text-muted">
            {summary.scheduled} scheduled shifts · {summary.worked + summary.absent} elapsed
          </p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between rounded-lg bg-surface-muted/70 px-3 py-2">
            <dt className="flex items-center gap-2 text-xs text-muted">
              <span className={cn('size-2 rounded-full', r.dot)} aria-hidden="true" />
              {r.label}
            </dt>
            <dd className="text-sm font-semibold tabular-nums">{r.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/* -------------------------------- Week strip ------------------------------- */

export function WeekStrip({ days }: { days: RosterDay[] }) {
  const todayIso = toIsoDate(new Date())
  return (
    <ol className="grid grid-cols-7 gap-1.5">
      {days.map((d) => {
        const date = parseIsoDate(d.date)
        const meta = ROSTER_STATUS[d.status]
        const brand = d.brandId ? findBrand(d.brandId)?.name : undefined
        return (
          <li
            key={d.date}
            title={[meta.label, d.shift && SHIFTS[d.shift].hours, brand, d.label].filter(Boolean).join(' · ')}
            className={cn('flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-center ring-1', meta.cell, d.date === todayIso && 'ring-2 ring-brand-500')}
          >
            <span className="text-[10px] font-medium tracking-wide uppercase opacity-70">{date.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
            <span className="text-base font-semibold tabular-nums">{date.getDate()}</span>
            <span className="w-full truncate text-[10px] font-medium">{d.shift ? SHIFTS[d.shift].label : meta.label}</span>
          </li>
        )
      })}
    </ol>
  )
}

/* ----------------------------- Upcoming leaves ---------------------------- */

const LEAVE_TONE = { approved: 'success', pending: 'warning', rejected: 'danger' } as const

export function UpcomingLeavesList({ leaves }: { leaves: LeaveRequest[] }) {
  if (leaves.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-border p-4 text-sm text-muted">
        <CalendarCheck className="size-5 shrink-0" aria-hidden="true" />
        No upcoming or ongoing leave.
      </div>
    )
  }
  return (
    <ul className="space-y-2">
      {leaves.map((l) => (
        <li key={l.id} className="flex items-center gap-3 rounded-xl border border-border p-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-600">
            <Plane className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              {leaveTypeName(l.typeId)} <span className="text-xs font-normal text-muted">· {l.days} working d</span>
            </p>
            <p className="truncate text-xs text-muted">{formatDateRange(l.startDate, l.endDate)} · {l.reason}</p>
          </div>
          <Badge tone={LEAVE_TONE[l.status]} dot>
            {l.status[0].toUpperCase() + l.status.slice(1)}
          </Badge>
        </li>
      ))}
    </ul>
  )
}
