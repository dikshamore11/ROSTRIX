import { CalendarSearch } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Tooltip } from '@/components/ui/Tooltip'
import { useIsMobile } from '@/hooks/useMediaQuery'
import { ROUTES } from '@/lib/navigation'
import { CELL_META } from '@/lib/roster'
import { formatWeeklyOff } from '@/lib/workforce'
import { findProcess } from '@/services/catalogService'
import type { Brand } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatShortDate } from '@/utils/date'
import { ROW_STATUS, type RosterCell, type RosterRow } from '../model'

interface Props {
  rows: RosterRow[]
  brands: Map<string, Brand>
  date: string
  onEdit: (employeeId: string, date: string) => void
  onOpenCalendar: (employeeId: string) => void
}

function barStyle(cell: RosterCell, brands: Map<string, Brand>) {
  if (cell.conflict) return { className: 'bg-danger' }
  switch (cell.kind) {
    case 'shift':
      return { className: '', style: { backgroundColor: brands.get(cell.entry?.brandId ?? '')?.color ?? '#64748b' } }
    case 'unassigned':
      return { className: 'border border-dashed border-slate-300 bg-transparent' }
    case 'weekly_off':
      return { className: 'bg-slate-200 dark:bg-slate-700' }
    case 'marked_off':
      return { className: 'bg-indigo-200' }
    case 'marked_holiday':
      return { className: 'bg-sky-300' }
    case 'leave':
      return { className: 'bg-amber-400' }
    case 'public_holiday':
      return { className: 'bg-rose-300' }
    default:
      return { className: 'bg-slate-100' }
  }
}

function cellText(cell: RosterCell, brands: Map<string, Brand>) {
  if (cell.kind !== 'shift') return cell.kind === 'leave' ? (cell.availability.label ?? 'Approved leave') : CELL_META[cell.kind].label
  return `${brands.get(cell.entry?.brandId ?? '')?.name ?? cell.entry?.brandId} · ${findProcess(cell.entry?.processId ?? '')?.name ?? cell.entry?.processId}`
}

/** Employee-wise roster: one row per employee with brands, processes, daily strip, weekly off, availability and status. */
export function RosterTable({ rows, brands, date, onEdit, onOpenCalendar }: Props) {
  const isMobile = useIsMobile()
  if (isMobile) return <RosterCards rows={rows} brands={brands} date={date} onEdit={onEdit} onOpenCalendar={onOpenCalendar} />
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[1040px] text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted/60 text-left text-xs font-semibold text-muted">
            <th scope="col" className="px-4 py-3">
              Employee
            </th>
            <th scope="col" className="px-3 py-3">
              Pod
            </th>
            <th scope="col" className="px-3 py-3">
              Brand
            </th>
            <th scope="col" className="px-3 py-3">
              Process
            </th>
            <th scope="col" className="px-3 py-3">
              {date ? `Assignment · ${formatShortDate(date)}` : 'Daily assignments'}
            </th>
            <th scope="col" className="px-3 py-3">
              Weekly off
            </th>
            <th scope="col" className="px-3 py-3">
              Availability
            </th>
            <th scope="col" className="px-3 py-3">
              Status
            </th>
            <th scope="col" className="px-3 py-3 text-right">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => {
            const { employee, counts } = row
            const rosteredBrands = row.brandIds.length ? row.brandIds : employee.assignments.map((a) => a.brandId)
            const rosteredProcesses = row.processIds.length ? row.processIds : [...new Set(employee.assignments.flatMap((a) => a.processIds))]
            const fromProfile = row.brandIds.length === 0
            const schedulable = counts.shifts + counts.unassigned
            const status = ROW_STATUS[row.status]
            const dayCell = date ? row.cellByDate.get(date) : undefined
            return (
              <tr key={employee.id} className="group transition-colors hover:bg-surface-muted/50">
                <td className="py-3 pr-3 pl-4">
                  <div className="flex items-center gap-3">
                    <Avatar name={employee.name} />
                    <div className="min-w-0">
                      <Link to={`${ROUTES.employees}/${employee.id}`} className="block truncate font-medium hover:text-brand-700 hover:underline">
                        {employee.name}
                      </Link>
                      <p className="truncate text-xs text-muted">
                        {employee.id} · {employee.designation}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3 text-[13px]">
                  {row.pod ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full" style={{ backgroundColor: row.pod.color }} aria-hidden="true" />
                      {row.pod.name}
                    </span>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <div
                    className={cn('flex max-w-44 flex-wrap gap-1', fromProfile && 'opacity-60')}
                    title={fromProfile ? 'Mapped in profile — nothing rostered this month' : undefined}
                  >
                    {rosteredBrands.slice(0, 2).map((id) => {
                      const b = brands.get(id)
                      return (
                        <span
                          key={id}
                          className="inline-flex max-w-36 items-center gap-1 truncate rounded-md bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap"
                        >
                          <span className="size-1.5 rounded-full" style={{ backgroundColor: b?.color ?? '#94a3b8' }} aria-hidden="true" />
                          {b?.name ?? id}
                        </span>
                      )
                    })}
                    {rosteredBrands.length > 2 && <span className="text-[11px] text-muted">+{rosteredBrands.length - 2}</span>}
                    {rosteredBrands.length === 0 && <span className="text-xs text-muted">Not mapped</span>}
                  </div>
                </td>
                <td className="px-3 py-3">
                  <div className={cn('flex max-w-40 flex-wrap gap-1', fromProfile && 'opacity-60')}>
                    {rosteredProcesses.slice(0, 3).map((id) => (
                      <Badge key={id} tone="brand" className="px-2 text-[11px]">
                        {findProcess(id)?.shortName ?? id}
                      </Badge>
                    ))}
                    {rosteredProcesses.length === 0 && <span className="text-xs text-muted">—</span>}
                  </div>
                </td>
                <td className="px-3 py-3">
                  {dayCell ? (
                    <button
                      type="button"
                      onClick={() => onEdit(employee.id, dayCell.iso)}
                      className={cn(
                        'rounded-lg border border-border px-2.5 py-1 text-left text-xs font-medium hover:border-brand-300 hover:bg-brand-50',
                        dayCell.conflict && 'border-danger/40 text-danger',
                      )}
                    >
                      {dayCell.kind === 'shift' && brands.get(dayCell.entry?.brandId ?? '') && (
                        <span
                          className="mr-1.5 inline-block size-2 rounded-full"
                          style={{ backgroundColor: brands.get(dayCell.entry?.brandId ?? '')?.color }}
                        />
                      )}
                      {cellText(dayCell, brands)}
                    </button>
                  ) : (
                    <div className="flex items-end gap-px" role="list" aria-label={`${employee.name} daily assignments`}>
                      {row.cells.map((cell) => {
                        const s = barStyle(cell, brands)
                        return (
                          <Tooltip
                            key={cell.iso}
                            content={
                              <span>
                                <span className="font-semibold">{formatShortDate(cell.iso)}</span> · {cellText(cell, brands)}
                                {cell.conflict && <span className="block text-rose-300">{cell.issues.find((i) => i.level === 'error')?.message}</span>}
                              </span>
                            }
                          >
                            <button
                              type="button"
                              role="listitem"
                              onClick={() => onEdit(employee.id, cell.iso)}
                              aria-label={`${cell.iso}: ${cellText(cell, brands)}`}
                              className={cn('h-6 w-1 rounded-[1px] transition-transform hover:scale-y-125', s.className)}
                              style={s.style}
                            />
                          </Tooltip>
                        )
                      })}
                    </div>
                  )}
                </td>
                <td className="px-3 py-3 text-[13px]">
                  <p>{formatWeeklyOff(employee.weeklyOff)}</p>
                  {counts.markedOff > 0 && <p className="text-[11px] text-indigo-600">+{counts.markedOff} rostered off</p>}
                </td>
                <td className="px-3 py-3 text-[13px]">
                  <p className="whitespace-nowrap tabular-nums">
                    <span className="font-semibold">{schedulable}</span>
                    <span className="text-muted"> / {row.cells.length} days</span>
                  </p>
                  <p className="text-[11px] text-muted">
                    {counts.leave ? <span className="text-amber-700">{counts.leave} leave</span> : 'No leave'}
                    {counts.holidays ? ` · ${counts.holidays} holiday${counts.holidays === 1 ? '' : 's'}` : ''}
                  </p>
                </td>
                <td className="px-3 py-3">
                  <Badge tone={status.tone} dot className="whitespace-nowrap">
                    {status.label}
                  </Badge>
                  <p className="mt-1 text-[11px] text-muted tabular-nums">
                    {counts.shifts} shift{counts.shifts === 1 ? '' : 's'}
                    {counts.unassigned ? ` · ${counts.unassigned} open` : ''}
                    {counts.conflicts ? ` · ${counts.conflicts} conflict${counts.conflicts === 1 ? '' : 's'}` : ''}
                  </p>
                </td>
                <td className="px-3 py-3 text-right">
                  <button
                    type="button"
                    className="btn btn-ghost size-8 px-0"
                    onClick={() => onOpenCalendar(employee.id)}
                    aria-label={`Open ${employee.name} in the calendar`}
                    title="Open in calendar"
                  >
                    <CalendarSearch className="size-4" />
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Phone layout of the employee-wise roster: one card per employee, no horizontal scrolling. */
function RosterCards({ rows, brands, date, onEdit, onOpenCalendar }: Props) {
  return (
    <ul className="space-y-3 p-4">
      {rows.map((row) => {
        const { employee, counts } = row
        const status = ROW_STATUS[row.status]
        const brandIds = row.brandIds.length ? row.brandIds : employee.assignments.map((a) => a.brandId)
        const processIds = row.processIds.length ? row.processIds : [...new Set(employee.assignments.flatMap((a) => a.processIds))]
        const dayCell = date ? row.cellByDate.get(date) : undefined
        return (
          <li key={employee.id} className="rounded-2xl border border-border bg-surface p-4 shadow-card">
            <div className="flex items-start gap-3">
              <Avatar name={employee.name} size="md" />
              <div className="min-w-0 flex-1">
                <Link to={`${ROUTES.employees}/${employee.id}`} className="block truncate font-semibold">
                  {employee.name}
                </Link>
                <p className="truncate text-xs text-muted">
                  {employee.id} · {row.pod ? `Pod ${row.pod.name}` : 'No pod'} · {employee.designation}
                </p>
              </div>
              <Badge tone={status.tone} dot className="shrink-0 whitespace-nowrap">
                {status.label}
              </Badge>
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
              <div>
                <dt className="text-muted">Brands</dt>
                <dd className="font-medium">{brandIds.map((id) => brands.get(id)?.name ?? id).join(', ') || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted">Processes</dt>
                <dd className="font-medium">{processIds.map((id) => findProcess(id)?.shortName ?? id).join(', ') || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted">Weekly off</dt>
                <dd className="font-medium">
                  {formatWeeklyOff(employee.weeklyOff)}
                  {counts.markedOff ? ` +${counts.markedOff}` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Availability</dt>
                <dd className="font-medium">
                  {counts.shifts + counts.unassigned}/{row.cells.length} days{counts.leave ? ` · ${counts.leave} leave` : ''}
                </dd>
              </div>
            </dl>

            {dayCell ? (
              <button
                type="button"
                onClick={() => onEdit(employee.id, dayCell.iso)}
                className={cn(
                  'mt-3 flex min-h-11 w-full items-center justify-between rounded-xl border border-border px-3 text-left text-sm',
                  dayCell.conflict && 'border-danger/40 text-danger',
                )}
              >
                <span className="text-xs text-muted">{formatShortDate(dayCell.iso)}</span>
                <span className="font-medium">{cellText(dayCell, brands)}</span>
              </button>
            ) : (
              <div className="mt-3 flex items-end gap-[2px]" aria-label={`${employee.name} daily assignments`}>
                {row.cells.map((cell) => {
                  const st = barStyle(cell, brands)
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => onEdit(employee.id, cell.iso)}
                      aria-label={`${cell.iso}: ${cellText(cell, brands)}`}
                      className={cn('h-7 min-w-0 flex-1 rounded-[2px]', st.className)}
                      style={st.style}
                    />
                  )
                })}
              </div>
            )}

            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="text-xs text-muted tabular-nums">
                {counts.shifts} shifts{counts.unassigned ? ` · ${counts.unassigned} open` : ''}
                {counts.conflicts ? <span className="text-danger"> · {counts.conflicts} conflicts</span> : null}
              </p>
              <button type="button" className="btn btn-secondary h-11 px-3" onClick={() => onOpenCalendar(employee.id)}>
                <CalendarSearch className="size-4" />
                Calendar
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
