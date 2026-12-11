import { ChevronLeft, ChevronRight, ClipboardList, TriangleExclamationPoint } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { FilterChips } from '@/components/ui/FilterChips'
import { brandCode, CELL_META } from '@/lib/roster'
import { SHIFTS } from '@/lib/workforce'
import { findProcess } from '@/services/catalogService'
import type { Brand, LeaveTypeConfig } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatLongDate, formatShortDate, parseIsoDate } from '@/utils/date'
import type { DayInfo, RosterCell, RosterGroup, RosterModel, RosterRow } from '../model'
import { RosterCellButton } from './RosterCell'

interface Props {
  model: RosterModel
  rows: RosterRow[]
  groups?: RosterGroup[]
  brands: Map<string, Brand>
  leaveTypes: Map<string, LeaveTypeConfig>
  initialDate: string
  onEdit: (employeeId: string, date: string) => void
  onDay: (date: string) => void
}

type Mode = 'day' | 'week'

const shortName = (name: string) => {
  const [first, ...rest] = name.split(' ')
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first
}

/** Monday-first weeks, clipped to the month. */
function monthWeeks(days: DayInfo[]): DayInfo[][] {
  const weeks: DayInfo[][] = []
  for (const d of days) {
    if (weeks.length === 0 || (d.weekday === 'Mon' && weeks[weeks.length - 1].length > 0)) weeks.push([])
    weeks[weeks.length - 1].push(d)
  }
  return weeks
}

/** Phone layout of the roster: a day agenda (default) or a 7-day week grid — no month-wide horizontal scrolling. */
export function RosterMobileView({ model, rows, groups, brands, leaveTypes, initialDate, onEdit, onDay }: Props) {
  const [mode, setMode] = useState<Mode>('day')
  const [date, setDate] = useState(initialDate)
  const selected = model.days.find((d) => d.iso === date) ?? model.days[0]
  const weeks = monthWeeks(model.days)
  const weekIndex = Math.max(
    0,
    weeks.findIndex((w) => w.some((d) => d.iso === selected.iso)),
  )
  const week = weeks[weekIndex]

  const stripRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = stripRef.current?.querySelector<HTMLElement>(`[data-date="${selected.iso}"]`)
    el?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [selected.iso, mode])

  const sections: Array<{ id: string; label?: string; color?: string; rows: RosterRow[]; focus?: RosterGroup['focus']; summary?: RosterGroup['summary'] }> =
    groups ? groups.map((g) => ({ id: g.id, label: g.label, color: g.color, rows: g.rows, focus: g.focus, summary: g.summary })) : [{ id: 'all', rows }]

  const totals = model.coverage.byDate.get(selected.iso)
  const dayCells = rows.map((r) => r.cellByDate.get(selected.iso)!)
  const onLeave = dayCells.filter((c) => c.availability.status === 'leave').length
  const unassigned = dayCells.filter((c) => c.kind === 'unassigned').length

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center justify-between gap-3">
        <FilterChips
          label="Mobile roster layout"
          size="lg"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'day', label: 'Day' },
            { value: 'week', label: 'Week' },
          ]}
        />
        <button type="button" className="btn btn-secondary h-11 px-3" onClick={() => onDay(selected.iso)}>
          <ClipboardList className="size-4" />
          Summary
        </button>
      </div>

      {mode === 'day' ? (
        <>
          <div ref={stripRef} className="-mx-4 flex snap-x gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="listbox" aria-label="Choose a day">
            {model.days.map((d) => {
              const active = d.iso === selected.iso
              const t = model.coverage.byDate.get(d.iso)
              return (
                <button
                  key={d.iso}
                  type="button"
                  role="option"
                  aria-selected={active}
                  data-date={d.iso}
                  onClick={() => setDate(d.iso)}
                  className={cn(
                    'flex h-16 w-12 shrink-0 snap-center flex-col items-center justify-center rounded-xl border text-center transition-colors',
                    active ? 'border-brand-600 bg-brand-600 text-white shadow-md shadow-brand-600/25' : 'border-border bg-surface',
                    !active && d.holiday && 'border-rose-200 bg-rose-50 text-rose-700',
                    !active && !d.holiday && d.isSunday && 'bg-slate-50 text-slate-500',
                    !active && d.isToday && 'border-brand-300',
                  )}
                >
                  <span className="text-[10px] font-medium uppercase opacity-80">{d.weekday.slice(0, 3)}</span>
                  <span className="text-base leading-tight font-semibold tabular-nums">{d.day}</span>
                  <span
                    className={cn(
                      'mt-0.5 size-1.5 rounded-full',
                      !t || t.required === 0
                        ? 'bg-transparent'
                        : t.shortage > 0
                          ? active
                            ? 'bg-amber-300'
                            : 'bg-amber-500'
                          : active
                            ? 'bg-emerald-300'
                            : 'bg-emerald-500',
                    )}
                    aria-hidden="true"
                  />
                </button>
              )
            })}
          </div>

          <div className="rounded-2xl border border-border bg-surface-muted/50 p-3">
            <p className="text-sm font-semibold">{formatLongDate(parseIsoDate(selected.iso))}</p>
            {selected.holiday && <p className="text-xs font-medium text-rose-600">Public holiday · {selected.holiday}</p>}
            <div className="mt-2 grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'Filled', value: totals ? `${totals.filled}/${totals.required}` : '—', tone: '' },
                { label: 'Short', value: totals?.shortage ?? 0, tone: totals?.shortage ? 'text-danger' : '' },
                { label: 'Leave', value: onLeave, tone: onLeave ? 'text-amber-600' : '' },
                { label: 'Open', value: unassigned, tone: unassigned ? 'text-orange-600' : '' },
              ].map((s) => (
                <div key={s.label} className="rounded-xl bg-surface px-1 py-2 shadow-card">
                  <p className={cn('text-sm font-semibold tabular-nums', s.tone)}>{s.value}</p>
                  <p className="text-[10px] text-muted">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          {sections.map((s) => (
            <section key={s.id} className="space-y-2">
              {s.label && (
                <div className="flex items-center justify-between gap-2 px-1">
                  <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
                    <span className="truncate">{s.label}</span>
                  </h3>
                  {s.summary?.get(selected.iso) && (
                    <span className="shrink-0 text-xs text-muted tabular-nums">
                      {s.focus
                        ? `${s.summary.get(selected.iso)!.value}/${s.summary.get(selected.iso)!.target} required`
                        : `${s.summary.get(selected.iso)!.value} on duty`}
                    </span>
                  )}
                </div>
              )}
              <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
                {s.rows.map((r) => (
                  <li key={r.employee.id}>
                    <DayRow
                      row={r}
                      cell={r.cellByDate.get(selected.iso)!}
                      brands={brands}
                      leaveTypes={leaveTypes}
                      dimmed={isDimmed(r.cellByDate.get(selected.iso)!, s.focus)}
                      onClick={() => onEdit(r.employee.id, selected.iso)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              className="btn btn-secondary size-11 px-0"
              disabled={weekIndex === 0}
              onClick={() => setDate(weeks[weekIndex - 1][0].iso)}
              aria-label="Previous week"
            >
              <ChevronLeft className="size-5" />
            </button>
            <p className="text-sm font-semibold">
              {formatShortDate(week[0].iso)} – {formatShortDate(week[week.length - 1].iso)}
              <span className="block text-center text-[11px] font-normal text-muted">
                Week {weekIndex + 1} of {weeks.length}
              </span>
            </p>
            <button
              type="button"
              className="btn btn-secondary size-11 px-0"
              disabled={weekIndex === weeks.length - 1}
              onClick={() => setDate(weeks[weekIndex + 1][0].iso)}
              aria-label="Next week"
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
          <div className="-mx-4 overflow-x-auto px-4">
            <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
              <colgroup>
                <col className="w-24" />
                {week.map((d) => (
                  <col key={d.iso} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-surface pb-1 text-left text-[11px] font-semibold text-muted">Employee</th>
                  {week.map((d) => (
                    <th key={d.iso} className="pb-1">
                      <button
                        type="button"
                        onClick={() => onDay(d.iso)}
                        aria-label={`Daily staffing summary for ${d.iso}`}
                        className={cn(
                          'flex w-full flex-col items-center rounded-lg py-1',
                          d.isToday ? 'bg-brand-600 text-white' : d.holiday ? 'bg-rose-50 text-rose-600' : d.isSunday ? 'bg-slate-50 text-slate-500' : '',
                        )}
                      >
                        <span className="text-[10px] uppercase opacity-80">{d.weekday.slice(0, 2)}</span>
                        <span className="text-sm font-semibold tabular-nums">{d.day}</span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sections.map((s) => [
                  s.label ? (
                    <tr key={`${s.id}-h`}>
                      <th colSpan={week.length + 1} className="bg-surface-muted px-2 py-1.5 text-left text-xs font-semibold">
                        <span className="mr-1.5 inline-block size-2 rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
                        {s.label}
                      </th>
                    </tr>
                  ) : null,
                  ...s.rows.map((r) => (
                    <tr key={`${s.id}-${r.employee.id}`}>
                      <th scope="row" className="sticky left-0 z-10 border-b border-border bg-surface py-1 pr-1 text-left font-normal">
                        <span className="block truncate text-xs font-medium">{shortName(r.employee.name)}</span>
                        <span className="block truncate text-[10px] text-muted">{r.employee.id}</span>
                      </th>
                      {week.map((d) => {
                        const cell = r.cellByDate.get(d.iso)!
                        return (
                          <td key={d.iso} className="border-b border-border p-px">
                            <RosterCellButton
                              compact
                              cell={cell}
                              employee={r.employee}
                              brand={cell.entry?.brandId ? brands.get(cell.entry.brandId) : undefined}
                              leaveType={cell.availability.leaveTypeId ? leaveTypes.get(cell.availability.leaveTypeId) : undefined}
                              dimmed={isDimmed(cell, s.focus)}
                              onClick={() => onEdit(r.employee.id, d.iso)}
                            />
                          </td>
                        )
                      })}
                    </tr>
                  )),
                ])}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

function isDimmed(cell: RosterCell, focus?: RosterGroup['focus']) {
  if (!focus || cell.kind !== 'shift') return false
  return (focus.brandId !== undefined && cell.entry?.brandId !== focus.brandId) || (focus.processId !== undefined && cell.entry?.processId !== focus.processId)
}

function DayRow({
  row,
  cell,
  brands,
  leaveTypes,
  dimmed,
  onClick,
}: {
  row: RosterRow
  cell: RosterCell
  brands: Map<string, Brand>
  leaveTypes: Map<string, LeaveTypeConfig>
  dimmed: boolean
  onClick: () => void
}) {
  const brand = cell.kind === 'shift' ? brands.get(cell.entry?.brandId ?? '') : undefined
  const process = cell.kind === 'shift' ? findProcess(cell.entry?.processId ?? '') : undefined
  const leave = cell.availability.leaveTypeId ? leaveTypes.get(cell.availability.leaveTypeId) : undefined

  let badge
  if (cell.kind === 'shift') {
    badge = (
      <span className="flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1" style={{ backgroundColor: `${brand?.color ?? '#64748b'}1f` }}>
        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: brand?.color }} aria-hidden="true" />
        <span className="min-w-0 text-right">
          <span className="block truncate text-xs font-semibold">
            {brand ? brandCode(brand.name) : '?'} · {process?.shortName}
          </span>
          {cell.entry?.shift && <span className="block text-[10px] text-muted">{SHIFTS[cell.entry.shift].label}</span>}
        </span>
      </span>
    )
  } else {
    const tone =
      cell.kind === 'unassigned'
        ? 'border border-dashed border-brand-300 text-brand-700'
        : cell.kind === 'leave'
          ? 'bg-amber-50 text-amber-700'
          : cell.kind === 'public_holiday'
            ? 'bg-rose-50 text-rose-700'
            : cell.kind === 'marked_holiday'
              ? 'bg-sky-50 text-sky-700'
              : 'bg-slate-100 text-slate-600'
    const text =
      cell.kind === 'unassigned' ? 'Tap to assign' : cell.kind === 'leave' ? (leave?.name ?? cell.availability.label ?? 'Leave') : CELL_META[cell.kind].label
    badge = <span className={cn('rounded-lg px-2 py-1 text-xs font-medium whitespace-nowrap', tone)}>{text}</span>
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left active:bg-surface-muted',
        cell.conflict && 'bg-danger/5',
        dimmed && 'opacity-50',
      )}
      aria-label={`${row.employee.name}: ${cell.kind === 'shift' ? `${brand?.name} ${process?.name}` : CELL_META[cell.kind].label}`}
    >
      <Avatar name={row.employee.name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{row.employee.name}</span>
        <span className="block truncate text-[11px] text-muted">
          {row.employee.id} · {row.pod ? `Pod ${row.pod.name}` : 'No pod'}
        </span>
        {cell.conflict && (
          <span className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-danger">
            <TriangleExclamationPoint className="size-3 shrink-0" />
            <span className="truncate">{cell.issues.find((i) => i.level === 'error')?.message}</span>
          </span>
        )}
        {!cell.conflict && cell.issues.some((i) => i.code === 'overlap_next') && (
          <span className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-amber-700">
            <TriangleExclamationPoint className="size-3 shrink-0" />
            <span className="truncate">{cell.issues.find((i) => i.code === 'overlap_next')?.message}</span>
          </span>
        )}
      </span>
      <span className={cn('max-w-[45%] shrink-0', cell.conflict && 'rounded-lg ring-2 ring-danger')}>{badge}</span>
    </button>
  )
}
