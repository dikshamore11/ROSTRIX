import { Check, Search, SearchX, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { FilterChips } from '@/components/ui/FilterChips'
import { SectionCard } from '@/components/ui/SectionCard'
import { findPod } from '@/services/catalogService'
import { findEmployee } from '@/services/dashboardService'
import { leaveTypeName } from '@/services/leaveService'
import type { ApprovalStatus, LeaveRequest } from '@/types/domain'
import { formatDateRange } from '@/utils/date'

type StatusFilter = 'all' | ApprovalStatus

const STATUS_META: Record<ApprovalStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
}

interface Props {
  className?: string
  leaves: LeaveRequest[]
  onDecision: (leave: LeaveRequest, status: Exclude<ApprovalStatus, 'pending'>) => void
  onView?: (leave: LeaveRequest) => void
}

export function UpcomingLeavesTable({ leaves, onDecision, onView, className }: Props) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')

  const rows = useMemo(
    () =>
      leaves.map((l) => {
        const employee = findEmployee(l.employeeId)
        return { leave: l, name: employee?.name ?? 'Unknown', pod: employee ? (findPod(employee.podId)?.name ?? '—') : '—' }
      }),
    [leaves],
  )

  const filtered = rows.filter(({ leave, name, pod }) => {
    if (status !== 'all' && leave.status !== status) return false
    const q = query.trim().toLowerCase()
    return !q || [name, leave.employeeId, pod, leaveTypeName(leave.typeId), leave.id].some((v) => v.toLowerCase().includes(q))
  })

  const count = (s: ApprovalStatus) => leaves.filter((l) => l.status === s).length

  return (
    <SectionCard
      className={className}
      title="Upcoming leaves"
      description="Pending and approved leave starting in the next 3 weeks"
      bodyClassName="p-0 pt-4"
      action={
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name, ID, pod…"
            aria-label="Filter leave requests"
            className="input h-8 w-52 pl-8 text-xs"
          />
        </div>
      }
    >
      <div className="px-5 pb-3">
        <FilterChips<StatusFilter>
          label="Approval status"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: 'All', count: leaves.length },
            { value: 'pending', label: 'Pending', count: count('pending') },
            { value: 'approved', label: 'Approved', count: count('approved') },
            { value: 'rejected', label: 'Rejected', count: count('rejected') },
          ]}
        />
      </div>

      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead>
            <tr className="border-y border-border bg-surface-muted/60 text-xs text-muted">
              <th scope="col" className="px-5 py-2.5 font-medium">
                Employee
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Employee ID
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Pod
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Leave dates
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Type
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Status
              </th>
              <th scope="col" className="px-5 py-2.5 text-right font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map(({ leave, name, pod }) => {
              const meta = STATUS_META[leave.status]
              const days = leave.days
              return (
                <tr key={leave.id} className="transition-colors hover:bg-surface-muted/50">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={name} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{name}</p>
                        <p className="truncate text-xs text-muted" title={leave.reason}>
                          {leave.reason}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs text-muted">{leave.employeeId}</td>
                  <td className="px-3 py-3">{pod}</td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    {formatDateRange(leave.startDate, leave.endDate)}
                    <span className="ml-1.5 text-xs text-muted">({days} working d)</span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">{leaveTypeName(leave.typeId)}</td>
                  <td className="px-3 py-3">
                    <Badge tone={meta.tone} dot>
                      {meta.label}
                    </Badge>
                  </td>
                  <td className="px-5 py-3">
                    {leave.status === 'pending' ? (
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onDecision(leave, 'approved')}
                          className="grid size-8 place-items-center rounded-lg border border-border text-success transition-colors hover:border-success/40 hover:bg-success/10"
                          aria-label={`Approve leave for ${name}`}
                          title="Approve"
                        >
                          <Check className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDecision(leave, 'rejected')}
                          className="grid size-8 place-items-center rounded-lg border border-border text-danger transition-colors hover:border-danger/40 hover:bg-danger/10"
                          aria-label={`Reject leave for ${name}`}
                          title="Reject"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                    ) : onView ? (
                      <button type="button" onClick={() => onView(leave)} className="ml-auto block text-xs font-medium text-brand-600 hover:underline">
                        Details
                      </button>
                    ) : (
                      <p className="text-right text-xs text-muted">Reviewed</p>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <SearchX className="size-6 text-muted" aria-hidden="true" />
            <p className="text-sm font-medium">No matching leave requests</p>
            <button
              type="button"
              className="text-xs font-medium text-brand-600 hover:underline"
              onClick={() => {
                setQuery('')
                setStatus('all')
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
    </SectionCard>
  )
}
