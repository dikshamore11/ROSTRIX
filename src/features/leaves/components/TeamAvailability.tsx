import { ArrowRight, CalendarClock, CircleCheck, Plane, TriangleExclamationPoint, Undo2, Users } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { SectionCard } from '@/components/ui/SectionCard'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { usePods } from '@/hooks/usePods'
import { COVERAGE_WINDOW_DAYS } from '@/lib/brands'
import { ROUTES } from '@/lib/navigation'
import { getCoverageMap } from '@/services/coverageService'
import { getLeaveCoverageGaps, getLeaveImpact } from '@/services/leaveImpact'
import { getTodayStatus } from '@/services/rosterService'
import type { LeaveRequest } from '@/types/domain'
import { formatDateRange, formatShortDate } from '@/utils/date'
import { backOn, isoIn, todayIso, type LeaveRow } from '../model'
import { LeaveStatusBadge, LeaveTypeBadge } from './LeaveBadges'

interface Props {
  rows: LeaveRow[]
  onView: (l: LeaveRequest) => void
}

const RETURNING_DAYS = 7
const UPCOMING_DAYS = 30

export function TeamAvailability({ rows, onView }: Props) {
  const employees = useEmployees()
  const brands = useBrands()
  const pods = usePods()
  const processes = useProcesses()
  const processName = (id: string) => processes.find((p) => p.id === id)?.shortName ?? id
  const today = todayIso()

  const data = useMemo(() => {
    const onNow = rows
      .filter((r) => r.leave.status === 'approved' && r.leave.startDate <= today && r.leave.endDate >= today && r.employee)
      .map((r) => ({ ...r, back: backOn(r.employee!, r.leave.endDate) }))
      .sort((a, b) => a.back.localeCompare(b.back))
    const returning = onNow.filter((r) => r.leave.endDate <= isoIn(RETURNING_DAYS))
    const upcoming = rows
      .filter((r) => r.leave.status !== 'rejected' && r.leave.startDate > today && r.leave.startDate <= isoIn(UPCOMING_DAYS))
      .sort((a, b) => a.leave.startDate.localeCompare(b.leave.startDate))

    const podStats = pods.map((pod) => {
      const members = employees.filter((e) => e.podId === pod.id && e.status !== 'inactive')
      const statuses = members.map((e) => getTodayStatus(e))
      const onLeave = statuses.filter((s) => s === 'leave').length
      const working = statuses.filter((s) => s === 'working').length
      const off = members.length - onLeave - working
      const ids = new Set(members.map((m) => m.id))
      const next14 = rows.filter((r) => ids.has(r.leave.employeeId) && r.leave.startDate > today && r.leave.startDate <= isoIn(COVERAGE_WINDOW_DAYS))
      return {
        pod,
        members: members.length,
        working,
        onLeave,
        off,
        upcomingApproved: next14.filter((r) => r.leave.status === 'approved').length,
        upcomingPending: next14.filter((r) => r.leave.status === 'pending').length,
      }
    })

    const coverage = getCoverageMap(brands, employees)
    const gaps = getLeaveCoverageGaps(brands, employees, coverage)
    const risks = rows
      .filter((r) => r.leave.status === 'pending' && r.leave.endDate >= today)
      .map((r) => ({ row: r, impact: getLeaveImpact(r.leave, employees, brands).filter((i) => i.causedDays > 0) }))
      .filter((x) => x.impact.length > 0)
    return { onNow, returning, upcoming, podStats, gaps, risks }
  }, [rows, employees, brands, pods, today])

  return (
    <div className="space-y-6">
      <SectionCard title="Pod-wise availability today" description="Rostered status of every active member · only approved leave counts">
        <div className="mb-4 flex flex-wrap items-center gap-4 text-xs text-muted">
          <Legend className="bg-emerald-500" label="Working" />
          <Legend className="bg-amber-400" label="On approved leave" />
          <Legend className="bg-slate-300" label="Weekly off / holiday" />
        </div>
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.podStats.map((s) => (
            <li key={s.pod.id} className="rounded-xl border border-border p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <Link to={`${ROUTES.pods}/${s.pod.id}?tab=availability`} className="flex items-center gap-2 text-sm font-semibold hover:text-brand-600">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: s.pod.color }} aria-hidden="true" />
                  Pod {s.pod.name}
                </Link>
                <span className="text-xs text-muted tabular-nums">
                  <strong className="text-foreground">{s.working}</strong>/{s.members} working
                </span>
              </div>
              <div
                className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-surface-muted"
                role="img"
                aria-label={`${s.working} working, ${s.onLeave} on leave, ${s.off} off`}
              >
                {s.working > 0 && <div className="bg-emerald-500" style={{ width: `${(s.working / s.members) * 100}%` }} />}
                {s.onLeave > 0 && <div className="bg-amber-400" style={{ width: `${(s.onLeave / s.members) * 100}%` }} />}
                {s.off > 0 && <div className="bg-slate-300" style={{ width: `${(s.off / s.members) * 100}%` }} />}
              </div>
              <p className="mt-2 text-xs text-muted">
                {s.onLeave} on leave · {s.off} off · next {COVERAGE_WINDOW_DAYS} days: {s.upcomingApproved} approved, {s.upcomingPending} pending
              </p>
            </li>
          ))}
        </ul>
      </SectionCard>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <PeopleCard title="On leave now" description="Approved leave covering today" icon={Plane} empty="Nobody is on approved leave today.">
          {data.onNow.map((r) => (
            <PersonRow key={r.leave.id} row={r} onView={onView} meta={`Back ${formatShortDate(r.back)}`} />
          ))}
        </PeopleCard>
        <PeopleCard title="Returning soon" description={`Leave ending within ${RETURNING_DAYS} days`} icon={Undo2} empty="No one returns in the next week.">
          {data.returning.map((r) => (
            <PersonRow key={r.leave.id} row={r} onView={onView} meta={`Last day ${formatShortDate(r.leave.endDate)} · back ${formatShortDate(r.back)}`} />
          ))}
        </PeopleCard>
        <PeopleCard
          title="Upcoming absences"
          description={`Starting in the next ${UPCOMING_DAYS} days · pending shown for planning`}
          icon={CalendarClock}
          empty="No upcoming leave."
        >
          {data.upcoming.map((r) => (
            <PersonRow key={r.leave.id} row={r} onView={onView} meta={`${formatDateRange(r.leave.startDate, r.leave.endDate)} · ${r.leave.days}d`} status />
          ))}
        </PeopleCard>
      </div>

      <SectionCard
        title="Brand-process staffing impact"
        description={`Operating days in the next ${COVERAGE_WINDOW_DAYS} days that fall below the minimum while assigned staff are on approved leave`}
        bodyClassName="p-0 pt-4"
      >
        {data.gaps.length === 0 ? (
          <p className="flex items-center gap-2 px-5 pb-5 text-sm text-muted">
            <CircleCheck className="size-4 text-success" aria-hidden="true" /> Approved leave causes no coverage gaps in this window.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-y border-border bg-surface-muted/60 text-xs text-muted">
                  <th scope="col" className="px-5 py-2.5 font-medium">
                    Brand · process
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Min/day
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Short days
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Worst gap
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Dates
                  </th>
                  <th scope="col" className="px-5 py-2.5 font-medium">
                    On leave
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.gaps.map((g) => (
                  <tr key={`${g.brand.id}-${g.processId}`}>
                    <td className="px-5 py-3">
                      <Link to={`${ROUTES.brands}/${g.brand.id}`} className="font-medium hover:text-brand-600">
                        {g.brand.name}
                      </Link>
                      <span className="text-muted"> · {processName(g.processId)}</span>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{g.required}</td>
                    <td className="px-3 py-3 text-right font-semibold text-warning tabular-nums">{g.dates.length}</td>
                    <td className="px-3 py-3 text-right tabular-nums">−{g.worstShortfall}</td>
                    <td className="max-w-[220px] truncate px-3 py-3 text-xs text-muted" title={g.dates.map(formatShortDate).join(', ')}>
                      {g.dates.slice(0, 4).map(formatShortDate).join(', ')}
                      {g.dates.length > 4 && ` +${g.dates.length - 4}`}
                    </td>
                    <td className="px-5 py-3 text-xs">{g.onLeave.map((e) => e.name).join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data.risks.length > 0 && (
          <div className="border-t border-border p-5">
            <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <TriangleExclamationPoint className="size-4 text-warning" aria-hidden="true" /> Pending requests that would create new gaps
            </h4>
            <ul className="space-y-2">
              {data.risks.map(({ row, impact }) => (
                <li key={row.leave.id}>
                  <button
                    type="button"
                    onClick={() => onView(row.leave)}
                    className="flex w-full items-center gap-3 rounded-xl border border-border p-2.5 text-left text-sm hover:bg-surface-muted/50"
                  >
                    <Avatar name={row.employee?.name ?? row.leave.employeeId} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {row.employee?.name} · {row.leave.id}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {impact.map((i) => `${i.brand.name} ${processName(i.processId)}: ${i.causedDays} day${i.causedDays === 1 ? '' : 's'}`).join(' · ')}
                      </span>
                    </span>
                    <ArrowRight className="size-4 text-muted" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </SectionCard>
    </div>
  )
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-2.5 w-4 rounded-sm ${className}`} /> {label}
    </span>
  )
}

function PeopleCard({
  title,
  description,
  icon: Icon,
  empty,
  children,
}: {
  title: string
  description: string
  icon: typeof Users
  empty: string
  children: ReactNode[]
}) {
  return (
    <SectionCard
      title={title}
      description={description}
      action={<span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs font-semibold tabular-nums">{children.length}</span>}
    >
      {children.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Icon className="size-4" aria-hidden="true" /> {empty}
        </p>
      ) : (
        <ul className="-my-1 max-h-96 divide-y divide-border overflow-y-auto">{children}</ul>
      )}
    </SectionCard>
  )
}

function PersonRow({ row, meta, onView, status }: { row: LeaveRow; meta: string; onView: (l: LeaveRequest) => void; status?: boolean }) {
  return (
    <li>
      <button type="button" onClick={() => onView(row.leave)} className="flex w-full items-center gap-3 py-2 text-left hover:bg-surface-muted/40">
        <Avatar name={row.employee?.name ?? row.leave.employeeId} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{row.employee?.name ?? row.leave.employeeId}</span>
          <span className="block truncate text-xs text-muted">
            {row.pod ? `Pod ${row.pod.name} · ` : ''}
            {meta}
          </span>
        </span>
        {status && row.leave.status === 'pending' ? (
          <LeaveStatusBadge status="pending" />
        ) : (
          <LeaveTypeBadge type={row.type} className="hidden sm:inline-flex" />
        )}
      </button>
    </li>
  )
}
