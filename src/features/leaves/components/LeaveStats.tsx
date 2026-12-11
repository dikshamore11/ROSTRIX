import { CalendarCheck, CalendarClock, CalendarX2, Clock, FileText, Plane, type LucideIcon } from 'lucide-react'
import type { ApprovalStatus } from '@/types/domain'
import { cn } from '@/utils/cn'
import type { LeaveKpis, LeavePeriod } from '../model'

interface Props {
  kpis: LeaveKpis
  status: ApprovalStatus | ''
  period: LeavePeriod
  onStatus: (s: ApprovalStatus | '') => void
  onPeriod: (p: LeavePeriod, status?: ApprovalStatus | '') => void
}

/** Six KPI cards, all derived from leave records. Clicking one filters the request table. */
export function LeaveStats({ kpis, status, period, onStatus, onPeriod }: Props) {
  const stats: Array<{ label: string; value: number; hint: string; icon: LucideIcon; tone: string; active: boolean; onClick: () => void; title: string }> = [
    {
      label: 'Total requests',
      value: kpis.total,
      hint: `${kpis.thisMonth} raised this month`,
      icon: FileText,
      tone: 'bg-indigo-50 text-indigo-600 ring-indigo-100',
      active: !status && !period,
      onClick: () => onPeriod('', ''),
      title: 'Show all requests',
    },
    {
      label: 'Pending approvals',
      value: kpis.pending,
      hint: kpis.oldestPendingDays === null ? 'Nothing waiting' : `Oldest waiting ${kpis.oldestPendingDays}d`,
      icon: Clock,
      tone: kpis.pending ? 'bg-amber-50 text-amber-600 ring-amber-100' : 'bg-slate-100 text-slate-500 ring-slate-200',
      active: status === 'pending' && !period,
      onClick: () => onStatus(status === 'pending' ? '' : 'pending'),
      title: 'Show pending requests',
    },
    {
      label: 'Approved leaves',
      value: kpis.approved,
      hint: `${kpis.approvedDays} working days in total`,
      icon: CalendarCheck,
      tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
      active: status === 'approved' && !period,
      onClick: () => onStatus(status === 'approved' ? '' : 'approved'),
      title: 'Show approved requests',
    },
    {
      label: 'Rejected requests',
      value: kpis.rejected,
      hint: kpis.rejectionRate === null ? 'No decisions yet' : `${kpis.rejectionRate}% of decisions`,
      icon: CalendarX2,
      tone: 'bg-rose-50 text-rose-600 ring-rose-100',
      active: status === 'rejected' && !period,
      onClick: () => onStatus(status === 'rejected' ? '' : 'rejected'),
      title: 'Show rejected requests',
    },
    {
      label: 'On leave now',
      value: kpis.onLeaveNow,
      hint: `${kpis.returningThisWeek} returning within 7 days`,
      icon: Plane,
      tone: 'bg-sky-50 text-sky-600 ring-sky-100',
      active: period === 'ongoing',
      onClick: () => onPeriod(period === 'ongoing' ? '' : 'ongoing', period === 'ongoing' ? '' : 'approved'),
      title: 'Show employees on approved leave today',
    },
    {
      label: 'Upcoming leaves',
      value: kpis.upcoming,
      hint: `Approved · next 30 days${kpis.upcomingPending ? ` · +${kpis.upcomingPending} pending` : ''}`,
      icon: CalendarClock,
      tone: 'bg-violet-50 text-violet-600 ring-violet-100',
      active: period === 'upcoming',
      onClick: () => onPeriod(period === 'upcoming' ? '' : 'upcoming', period === 'upcoming' ? '' : 'approved'),
      title: 'Show approved upcoming leave',
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6 xl:gap-4">
      {stats.map(({ label, value, hint, icon: Icon, tone, active, onClick, title }) => (
        <button
          key={label}
          type="button"
          aria-pressed={active}
          onClick={onClick}
          title={title}
          className={cn('card card-interactive flex items-center gap-3 p-4 text-left', active && 'border-brand-300 ring-2 ring-brand-500/15')}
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
