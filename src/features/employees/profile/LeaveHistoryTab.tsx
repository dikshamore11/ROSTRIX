import { CalendarPlus, CalendarX2, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { FilterChips } from '@/components/ui/FilterChips'
import { SectionCard } from '@/components/ui/SectionCard'
import { useLeaveTypes } from '@/hooks/useLeaves'
import { ROUTES } from '@/lib/navigation'
import type { ApprovalStatus, LeaveRequest } from '@/types/domain'
import { formatDateRange, toIsoDate } from '@/utils/date'

type Filter = 'all' | ApprovalStatus
const TONE = { approved: 'success', pending: 'warning', rejected: 'danger' } as const

export function LeaveHistoryTab({ leaves, employeeId }: { leaves: LeaveRequest[]; employeeId: string }) {
  const types = useLeaveTypes()
  const typeName = (id: string) => types.find((t) => t.id === id)?.name ?? id
  const [filter, setFilter] = useState<Filter>('all')
  const todayIso = toIsoDate(new Date())
  const year = String(new Date().getFullYear())

  const approvedThisYear = leaves.filter((l) => l.status === 'approved' && l.startDate.startsWith(year))
  const daysByType = types
    .map((t) => ({
      type: t.name,
      color: t.color,
      allowance: t.annualAllowance,
      days: approvedThisYear.filter((l) => l.typeId === t.id).reduce((s, l) => s + l.days, 0),
    }))
    .filter((t) => t.days > 0 || types.find((x) => x.name === t.type)?.active)
  const totalDays = daysByType.reduce((s, t) => s + t.days, 0)
  const visible = filter === 'all' ? leaves : leaves.filter((l) => l.status === filter)
  const count = (s: ApprovalStatus) => leaves.filter((l) => l.status === s).length

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <SectionCard title={`Leave taken in ${year}`} description="Approved working days by leave type">
        <p className="text-3xl font-semibold tabular-nums">
          {totalDays}
          <span className="ml-1 text-sm font-medium text-muted">days</span>
        </p>
        <ul className="mt-4 space-y-3">
          {daysByType.map(({ type, days, color, allowance }) => (
            <li key={type}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted">{type}</span>
                <span className="font-semibold tabular-nums">
                  {days}d{allowance != null && <span className="font-normal text-muted"> / {allowance}</span>}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full rounded-full"
                  style={{
                    backgroundColor: color,
                    width: allowance ? `${Math.min(100, (days / allowance) * 100)}%` : totalDays ? `${(days / totalDays) * 100}%` : 0,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-border pt-4 text-center">
          {(['approved', 'pending', 'rejected'] as const).map((s) => (
            <div key={s}>
              <p className="text-lg font-semibold tabular-nums">{count(s)}</p>
              <p className="text-[11px] text-muted capitalize">{s}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        className="xl:col-span-2"
        title="Leave history"
        description={`${leaves.length} request${leaves.length === 1 ? '' : 's'} on record`}
        bodyClassName="p-0 pt-4"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`${ROUTES.leaves}?apply=${employeeId}`} className="btn btn-secondary h-8 text-xs">
              <CalendarPlus className="size-3.5" /> Apply
            </Link>
            <Link to={`${ROUTES.leaves}?employee=${employeeId}`} className="btn btn-ghost h-8 text-xs">
              Manage <ExternalLink className="size-3" />
            </Link>
            <FilterChips<Filter>
              label="Leave status"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All', count: leaves.length },
                { value: 'approved', label: 'Approved', count: count('approved') },
                { value: 'pending', label: 'Pending', count: count('pending') },
                { value: 'rejected', label: 'Rejected', count: count('rejected') },
              ]}
            />
          </div>
        }
      >
        {visible.length === 0 ? (
          <EmptyState
            icon={CalendarX2}
            title="No leave records"
            description={filter === 'all' ? 'This employee has not requested any leave yet.' : `No ${filter} requests.`}
          />
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-y border-border bg-surface-muted/60 text-xs text-muted">
                  <th scope="col" className="px-5 py-2.5 font-medium">
                    Request
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Type
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Dates
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Reason
                  </th>
                  <th scope="col" className="px-5 py-2.5 font-medium">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visible.map((l) => {
                  const phase = l.endDate < todayIso ? 'Completed' : l.startDate <= todayIso ? 'Ongoing' : 'Upcoming'
                  return (
                    <tr key={l.id} className="hover:bg-surface-muted/40">
                      <td className="px-5 py-3">
                        <p className="font-mono text-xs">{l.id}</p>
                        <p className="text-[11px] text-muted">{phase}</p>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">{typeName(l.typeId)}</td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {formatDateRange(l.startDate, l.endDate)}
                        <span className="ml-1.5 text-xs text-muted">({l.days}d)</span>
                      </td>
                      <td className="max-w-[240px] truncate px-3 py-3 text-muted" title={l.reason}>
                        {l.reason}
                      </td>
                      <td className="px-5 py-3">
                        <Badge tone={TONE[l.status]} dot>
                          {l.status[0].toUpperCase() + l.status.slice(1)}
                        </Badge>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  )
}
