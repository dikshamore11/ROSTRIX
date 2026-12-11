import { ArrowDown, ArrowUp, ArrowUpDown, Check, Eye, PencilLine, Trash2, X } from 'lucide-react'
import type { MouseEvent, ReactNode } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import type { LeaveRequest } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatShortDate } from '@/utils/date'
import type { LeaveRow, LeaveSortField, LeaveSortKey } from '../model'
import { PHASE_LABEL } from '../model'
import { LeaveStatusBadge, LeaveTypeBadge } from './LeaveBadges'

interface Props {
  rows: LeaveRow[]
  sort: LeaveSortKey
  onSort: (key: LeaveSortKey) => void
  onView: (l: LeaveRequest) => void
  onDecide: (l: LeaveRequest, d: 'approved' | 'rejected') => void
  onEdit: (l: LeaveRequest) => void
  onDelete: (l: LeaveRequest) => void
}

const BUTTON = 'grid size-7 place-items-center rounded-lg text-muted transition-colors'
const year = (iso: string) => iso.slice(0, 4)
const dateCell = (iso: string) => (year(iso) === String(new Date().getFullYear()) ? formatShortDate(iso) : `${formatShortDate(iso)} ’${iso.slice(2, 4)}`)

export function LeaveTable({ rows, sort, onSort, onView, onDecide, onEdit, onDelete }: Props) {
  const act = (fn: () => void) => (e: MouseEvent) => {
    e.stopPropagation()
    fn()
  }

  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[1040px] text-left text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
            <SortHeader sort={sort} onSort={onSort} id="id" className="pl-5">
              Request
            </SortHeader>
            <SortHeader sort={sort} onSort={onSort} id="employee">Employee</SortHeader>
            <SortHeader sort={sort} onSort={onSort}>Pod</SortHeader>
            <SortHeader sort={sort} onSort={onSort}>Leave type</SortHeader>
            <SortHeader sort={sort} onSort={onSort} id="start">Start</SortHeader>
            <SortHeader sort={sort} onSort={onSort} id="end">End</SortHeader>
            <SortHeader sort={sort} onSort={onSort} id="days" className="text-right">
              Days
            </SortHeader>
            <SortHeader sort={sort} onSort={onSort}>Reason</SortHeader>
            <SortHeader sort={sort} onSort={onSort} id="requested">Requested</SortHeader>
            <SortHeader sort={sort} onSort={onSort} id="status">Status</SortHeader>
            <th scope="col" className="sticky right-0 bg-surface-muted py-2.5 pr-4 pl-2 text-right font-medium shadow-[-8px_0_8px_-8px_rgb(0_0_0/0.12)]">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map(({ leave: l, employee, pod, type, phase }) => {
            const name = employee?.name ?? 'Deleted employee'
            const pending = l.status === 'pending'
            return (
              <tr key={l.id} className="group cursor-pointer transition-colors hover:bg-surface-muted/50" onClick={() => onView(l)}>
                <td className="py-3 pr-3 pl-5">
                  <p className="font-mono text-xs font-semibold">{l.id}</p>
                  <p className="text-[11px] text-muted">{PHASE_LABEL[phase]}</p>
                </td>
                <td className="px-2.5 py-3">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={name} size="sm" />
                    <div className="min-w-0">
                      <p className="max-w-[130px] truncate font-medium">{name}</p>
                      <p className="font-mono text-[11px] text-muted">{l.employeeId}</p>
                    </div>
                  </div>
                </td>
                <td className="px-2.5 py-3 whitespace-nowrap">{pod ? pod.name : <span className="text-muted">—</span>}</td>
                <td className="px-2.5 py-3">
                  <LeaveTypeBadge type={type} fallback={l.typeId} />
                </td>
                <td className="px-2.5 py-3 whitespace-nowrap">{dateCell(l.startDate)}</td>
                <td className="px-2.5 py-3 whitespace-nowrap">{dateCell(l.endDate)}</td>
                <td className="px-2.5 py-3 text-right font-semibold tabular-nums">{l.days}</td>
                <td className="max-w-[150px] truncate px-2.5 py-3 text-muted" title={l.reason}>
                  {l.reason}
                </td>
                <td className="px-2.5 py-3 whitespace-nowrap text-muted">{dateCell(l.requestedAt.slice(0, 10))}</td>
                <td className="px-2.5 py-3">
                  <LeaveStatusBadge status={l.status} />
                </td>
                <td className="sticky right-0 bg-surface py-3 pr-4 pl-2 shadow-[-8px_0_8px_-8px_rgb(0_0_0/0.12)] group-hover:bg-surface-muted">
                  <div className="flex items-center justify-end gap-0.5">
                    <button
                      type="button"
                      onClick={act(() => onView(l))}
                      className={cn(BUTTON, 'hover:bg-brand-50 hover:text-brand-600')}
                      title="View details"
                      aria-label={`View ${l.id}`}
                    >
                      <Eye className="size-4" />
                    </button>
                    {pending && (
                      <>
                        <button
                          type="button"
                          onClick={act(() => onDecide(l, 'approved'))}
                          className={cn(BUTTON, 'text-success hover:bg-success/10')}
                          title="Approve"
                          aria-label={`Approve ${l.id} for ${name}`}
                        >
                          <Check className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={act(() => onDecide(l, 'rejected'))}
                          className={cn(BUTTON, 'text-danger hover:bg-danger/10')}
                          title="Reject"
                          aria-label={`Reject ${l.id} for ${name}`}
                        >
                          <X className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={act(() => onEdit(l))}
                          className={cn(BUTTON, 'hover:bg-brand-50 hover:text-brand-600')}
                          title="Edit"
                          aria-label={`Edit ${l.id}`}
                        >
                          <PencilLine className="size-4" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={act(() => onDelete(l))}
                      className={cn(BUTTON, 'hover:bg-danger/10 hover:text-danger')}
                      title="Delete"
                      aria-label={`Delete ${l.id}`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

interface SortHeaderProps {
  id?: LeaveSortField
  children: ReactNode
  className?: string
  sort: LeaveSortKey
  onSort: (key: LeaveSortKey) => void
}

/** Column header; sortable columns toggle asc/desc. */
function SortHeader({ id, children, className, sort, onSort }: SortHeaderProps) {
  const [field, dir] = sort.split('-') as [LeaveSortField, 'asc' | 'desc']
    if (!id)
      return (
        <th scope="col" className={cn('px-2.5 py-2.5 font-medium', className)}>
          {children}
        </th>
      )
    const active = field === id
    const Icon = !active ? ArrowUpDown : dir === 'asc' ? ArrowUp : ArrowDown
    return (
      <th scope="col" className={cn('px-2.5 py-2.5 font-medium', className)} aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button
          type="button"
          className={cn('inline-flex items-center gap-1 hover:text-foreground', active && 'text-foreground')}
          onClick={() => onSort(`${id}-${active && dir === 'asc' ? 'desc' : active ? 'asc' : id === 'employee' || id === 'status' ? 'asc' : 'desc'}`)}
        >
          {children}
          <Icon className="size-3" aria-hidden="true" />
        </button>
      </th>
    )
  }
