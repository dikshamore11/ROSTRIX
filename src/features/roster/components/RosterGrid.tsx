import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { Tooltip } from '@/components/ui/Tooltip'
import { ROUTES } from '@/lib/navigation'
import type { Brand, LeaveTypeConfig } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatLongDate, parseIsoDate } from '@/utils/date'
import type { DayInfo, RosterGroup, RosterRow } from '../model'
import { RosterCellButton } from './RosterCell'

interface Props {
  days: DayInfo[]
  /** Flat list (calendar view) … */
  rows?: RosterRow[]
  /** … or grouped rows (brand / pod / process views). */
  groups?: RosterGroup[]
  brands: Map<string, Brand>
  leaveTypes: Map<string, LeaveTypeConfig>
  highlightDate?: string
  onEdit: (employeeId: string, date: string) => void
  onDay: (date: string) => void
}

const columnTint = (d: DayInfo) => (d.holiday ? 'bg-rose-50/70 dark:bg-rose-950/30' : d.isSunday ? 'bg-slate-50 dark:bg-slate-900/40' : '')

function summaryTone(value: number, target: number, pod: boolean) {
  if (pod) return value === 0 ? 'text-muted' : 'text-foreground'
  if (target === 0) return 'text-muted/60'
  if (value >= target) return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
  if (value === 0) return 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
  return 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
}

/** Employee × day roster grid with sticky headers, horizontal scrolling and optional grouping. */
export function RosterGrid({ days, rows, groups, brands, leaveTypes, highlightDate, onEdit, onDay }: Props) {
  const renderRow = (row: RosterRow, group?: RosterGroup) => {
    const focus = group?.focus
    return (
      <tr key={`${group?.id ?? 'all'}-${row.employee.id}`} className="group/row">
        <th
          scope="row"
          className="sticky left-0 z-10 border-b border-border bg-surface px-3 py-1.5 text-left font-normal group-hover/row:bg-surface-muted print:static"
        >
          <div className="flex w-36 items-center gap-2.5 sm:w-52">
            <span className="hidden sm:contents print:hidden">
              <Avatar name={row.employee.name} size="sm" />
            </span>
            <div className="min-w-0">
              <Link to={`${ROUTES.employees}/${row.employee.id}`} className="block truncate text-[13px] font-medium hover:text-brand-700 hover:underline">
                {row.employee.name}
              </Link>
              <p className="truncate text-[11px] text-muted">
                {row.employee.id} · {row.pod ? `Pod ${row.pod.name}` : 'No pod'}
              </p>
            </div>
          </div>
        </th>
        {row.cells.map((cell, i) => {
          const day = days[i]
          const brand = cell.entry?.brandId ? brands.get(cell.entry.brandId) : undefined
          const dimmed =
            cell.kind === 'shift' &&
            !!focus &&
            ((focus.brandId !== undefined && cell.entry?.brandId !== focus.brandId) ||
              (focus.processId !== undefined && cell.entry?.processId !== focus.processId))
          return (
            <td
              key={cell.iso}
              className={cn('border-b border-border p-0.5', columnTint(day), highlightDate === cell.iso && 'bg-brand-50 dark:bg-brand-950/40')}
            >
              <RosterCellButton
                cell={cell}
                employee={row.employee}
                brand={brand}
                leaveType={cell.availability.leaveTypeId ? leaveTypes.get(cell.availability.leaveTypeId) : undefined}
                dimmed={dimmed}
                onClick={() => onEdit(row.employee.id, cell.iso)}
              />
            </td>
          )
        })}
        <td className="sticky right-0 z-10 border-b border-l border-border bg-surface px-3 text-right group-hover/row:bg-surface-muted print:static">
          <p className="text-[13px] font-semibold tabular-nums">{row.counts.shifts}</p>
          <p className="text-[10px] whitespace-nowrap text-muted">
            {row.counts.unassigned ? <span className="text-amber-600">{row.counts.unassigned} open</span> : 'shifts'}
            {row.counts.conflicts > 0 && <span className="ml-1 text-danger">· {row.counts.conflicts}!</span>}
          </p>
        </td>
      </tr>
    )
  }

  return (
    <div className="max-h-[72vh] overflow-auto overscroll-x-contain print:max-h-none print:overflow-visible">
      <table className="w-max border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky top-0 left-0 z-30 border-b border-border bg-surface px-3 py-2 text-left text-xs font-semibold text-muted print:static"
            >
              Employee
            </th>
            {days.map((d) => (
              <th key={d.iso} scope="col" className={cn('sticky top-0 z-20 border-b border-border bg-surface p-0.5 print:static', columnTint(d))}>
                <Tooltip
                  className="flex"
                  content={
                    <div>
                      <p className="font-semibold">{formatLongDate(parseIsoDate(d.iso))}</p>
                      {d.holiday && <p className="text-rose-300">Public holiday · {d.holiday}</p>}
                      {d.isSunday && !d.holiday && <p className="text-white/70">Sunday</p>}
                      <p className="mt-1 text-[10px] tracking-wide text-white/40 uppercase">Click for daily staffing summary</p>
                    </div>
                  }
                >
                  <button
                    type="button"
                    onClick={() => onDay(d.iso)}
                    aria-label={`Daily staffing summary for ${d.iso}`}
                    className={cn(
                      'flex w-10 flex-col items-center rounded-lg py-1 transition-colors hover:bg-brand-50 hover:text-brand-700',
                      d.isToday && 'bg-brand-600 text-white hover:bg-brand-700 hover:text-white',
                      !d.isToday && d.holiday && 'text-rose-600',
                      !d.isToday && !d.holiday && d.isSunday && 'text-slate-500',
                      highlightDate === d.iso && !d.isToday && 'ring-2 ring-brand-400',
                    )}
                  >
                    <span className="text-[10px] font-medium uppercase opacity-80">{d.weekday.slice(0, 2)}</span>
                    <span className="text-sm font-semibold tabular-nums">{d.day}</span>
                    {d.holiday && <span className={cn('mt-0.5 size-1 rounded-full', d.isToday ? 'bg-white' : 'bg-rose-500')} aria-hidden="true" />}
                  </button>
                </Tooltip>
              </th>
            ))}
            <th
              scope="col"
              className="sticky top-0 right-0 z-30 border-b border-l border-border bg-surface px-3 py-2 text-right text-xs font-semibold text-muted print:static"
            >
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {groups
            ? groups.map((g) => {
                const pod = !g.focus
                return (
                  <Fragment key={g.id}>
                    <tr>
                      <th scope="rowgroup" className="sticky left-0 z-10 border-b border-border bg-surface-muted px-3 py-2 text-left print:static">
                        <div className="flex w-36 items-center gap-2 sm:w-52">
                          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: g.color }} aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold">{g.label}</p>
                            <p className="truncate text-[11px] font-normal text-muted">{g.sublabel}</p>
                          </div>
                        </div>
                      </th>
                      {days.map((d) => {
                        const s = g.summary.get(d.iso)
                        return (
                          <td key={d.iso} className="border-b border-border bg-surface-muted p-0.5 text-center">
                            {s && (pod || s.target > 0) ? (
                              <span
                                className={cn(
                                  'inline-flex h-6 w-10 items-center justify-center rounded-md text-[10px] font-semibold tabular-nums',
                                  summaryTone(s.value, s.target, pod),
                                )}
                              >
                                {pod ? s.value : `${s.value}/${s.target}`}
                              </span>
                            ) : (
                              <span className="text-[10px] text-muted/50">–</span>
                            )}
                          </td>
                        )
                      })}
                      <td className="sticky right-0 z-10 border-b border-l border-border bg-surface-muted px-3 text-right print:static">
                        <p className="text-[13px] font-semibold tabular-nums">{g.percent === null ? '—' : `${g.percent}%`}</p>
                        <p className="text-[10px] text-muted">{pod ? 'scheduled' : 'coverage'}</p>
                      </td>
                    </tr>
                    {g.rows.map((r) => renderRow(r, g))}
                  </Fragment>
                )
              })
            : rows?.map((r) => renderRow(r))}
        </tbody>
      </table>
    </div>
  )
}
