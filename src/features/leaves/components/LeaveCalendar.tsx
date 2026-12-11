import { CalendarDays, ChevronLeft, ChevronRight, TriangleExclamationPoint, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Select } from '@/components/ui/Select'
import { useLeaveTypes } from '@/hooks/useLeaves'
import { usePods } from '@/hooks/usePods'
import { findHoliday } from '@/services/catalogService'
import { countWorkingDays } from '@/services/leaveService'
import type { LeaveRequest } from '@/types/domain'
import { cn } from '@/utils/cn'
import { addDays, formatDateRange, toIsoDate } from '@/utils/date'
import type { LeaveRow } from '../model'
import { todayIso } from '../model'
import { LeaveStatusBadge, LeaveTypeBadge } from './LeaveBadges'

interface Props {
  rows: LeaveRow[]
  onView: (l: LeaveRequest) => void
}

type StatusView = 'both' | 'approved' | 'pending'
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MAX_CHIPS = 3

const shortName = (name: string) => {
  const [first, ...rest] = name.split(' ')
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first
}

/** Monday-first month grid of approved and pending leave, with overlap and pod distribution views. */
export function LeaveCalendar({ rows, onView }: Props) {
  const pods = usePods()
  const types = useLeaveTypes()
  const [cursor, setCursor] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [pod, setPod] = useState('')
  const [type, setType] = useState('')
  const [status, setStatus] = useState<StatusView>('both')
  const [selected, setSelected] = useState<string | null>(null)

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const monthStart = toIsoDate(cursor)
  const monthEnd = toIsoDate(new Date(year, month + 1, 0))
  const today = todayIso()

  const visible = useMemo(
    () =>
      rows.filter(({ leave: l, employee }) => {
        if (l.status === 'rejected') return false
        if (status !== 'both' && l.status !== status) return false
        if (pod && employee?.podId !== pod) return false
        if (type && l.typeId !== type) return false
        return l.startDate <= monthEnd && l.endDate >= monthStart
      }),
    [rows, status, pod, type, monthStart, monthEnd],
  )

  // Grid cells: leading days from the previous month so weeks start on Monday.
  const cells = useMemo(() => {
    const lead = (cursor.getDay() + 6) % 7
    const start = addDays(cursor, -lead)
    const count = Math.ceil((lead + new Date(year, month + 1, 0).getDate()) / 7) * 7
    return Array.from({ length: count }, (_, i) => {
      const date = addDays(start, i)
      const iso = toIsoDate(date)
      const onDay = visible.filter((r) => r.leave.startDate <= iso && r.leave.endDate >= iso)
      const perPod = new Map<string, number>()
      onDay.forEach((r) => r.employee && perPod.set(r.employee.podId, (perPod.get(r.employee.podId) ?? 0) + 1))
      const overlapPods = [...perPod.entries()].filter(([, n]) => n >= 2).map(([id]) => id)
      return {
        iso,
        day: date.getDate(),
        inMonth: date.getMonth() === month,
        weekend: date.getDay() === 0 || date.getDay() === 6,
        holiday: findHoliday(iso)?.name,
        onDay,
        overlapPods,
      }
    })
  }, [cursor, year, month, visible])

  const overlapDays = cells.filter((c) => c.inMonth && c.overlapPods.length > 0).length
  const peak = cells.filter((c) => c.inMonth).reduce((m, c) => Math.max(m, c.onDay.length), 0)

  // Pod distribution: working days of leave inside this month, per pod and status.
  const distribution = useMemo(() => {
    const map = new Map(pods.map((p) => [p.id, { pod: p, approved: 0, pending: 0, people: new Set<string>() }]))
    for (const { leave: l, employee } of visible) {
      if (!employee) continue
      const entry = map.get(employee.podId)
      if (!entry) continue
      const days = countWorkingDays(employee, l.startDate < monthStart ? monthStart : l.startDate, l.endDate > monthEnd ? monthEnd : l.endDate).days
      if (l.status === 'approved') entry.approved += days
      else entry.pending += days
      entry.people.add(employee.id)
    }
    return [...map.values()].filter((d) => !pod || d.pod.id === pod)
  }, [pods, visible, monthStart, monthEnd, pod])
  const maxDays = Math.max(1, ...distribution.map((d) => d.approved + d.pending))

  const selectedCell = cells.find((c) => c.iso === selected)
  const go = (delta: number) => {
    setCursor(new Date(year, month + delta, 1))
    setSelected(null)
  }

  return (
    <div className="space-y-6">
      <section className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center">
          <div className="flex items-center gap-1">
            <button type="button" className="btn btn-ghost size-9 px-0" onClick={() => go(-1)} aria-label="Previous month">
              <ChevronLeft className="size-4" />
            </button>
            <h2 className="min-w-40 text-center text-base font-semibold" aria-live="polite">
              {cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
            </h2>
            <button type="button" className="btn btn-ghost size-9 px-0" onClick={() => go(1)} aria-label="Next month">
              <ChevronRight className="size-4" />
            </button>
            <button
              type="button"
              className="btn btn-secondary ml-1 h-9"
              onClick={() => {
                const d = new Date()
                setCursor(new Date(d.getFullYear(), d.getMonth(), 1))
                setSelected(today)
              }}
            >
              Today
            </button>
          </div>
          <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-3 lg:ml-auto lg:max-w-2xl">
            <Select value={pod} onChange={(e) => setPod(e.target.value)} aria-label="Calendar pod filter" className="h-9">
              <option value="">All pods</option>
              {pods.map((p) => (
                <option key={p.id} value={p.id}>
                  Pod {p.name}
                </option>
              ))}
            </Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value as StatusView)} aria-label="Calendar status filter" className="h-9">
              <option value="both">Approved + pending</option>
              <option value="approved">Approved only</option>
              <option value="pending">Pending only</option>
            </Select>
            <Select value={type} onChange={(e) => setType(e.target.value)} aria-label="Calendar leave type filter" className="h-9">
              <option value="">All leave types</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2.5 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-5 rounded border-l-[3px] border-brand-500 bg-brand-50" /> Approved
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-5 rounded border border-dashed border-brand-400 bg-surface" /> Pending (does not block rosters)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded ring-2 ring-amber-400" /> 2+ from one pod off
          </span>
          <span className="ml-auto">
            {visible.length} request{visible.length === 1 ? '' : 's'} · peak {peak} off on one day · {overlapDays} overlap day{overlapDays === 1 ? '' : 's'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-7 border-b border-border bg-surface-muted/60 text-xs font-medium text-muted">
              {WEEKDAYS.map((d) => (
                <div key={d} className="px-2 py-2">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {cells.map((c) => {
                const overlap = c.overlapPods.length > 0
                const isToday = c.iso === today
                return (
                  <div
                    key={c.iso}
                    role="button"
                    tabIndex={0}
                    aria-label={`${c.iso}: ${c.onDay.length} on leave${overlap ? ', overlap' : ''}`}
                    aria-pressed={selected === c.iso}
                    onClick={() => setSelected(c.iso)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setSelected(c.iso))}
                    className={cn(
                      'relative min-h-28 cursor-pointer border-r border-b border-border p-1.5 text-left transition-colors outline-none hover:bg-surface-muted/50 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-inset [&:nth-child(7n)]:border-r-0',
                      !c.inMonth && 'bg-surface-muted/30 text-muted',
                      c.weekend && c.inMonth && 'bg-surface-muted/20',
                      overlap && 'ring-2 ring-amber-400 ring-inset',
                      selected === c.iso && 'bg-brand-50/60',
                    )}
                  >
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <span
                        className={cn('grid size-6 place-items-center rounded-full text-xs font-semibold tabular-nums', isToday && 'bg-brand-600 text-white')}
                      >
                        {c.day}
                      </span>
                      {overlap && <TriangleExclamationPoint className="size-3.5 text-amber-500" aria-hidden="true" />}
                    </div>
                    {c.holiday && <p className="mb-1 truncate rounded bg-rose-50 px-1 text-[10px] font-medium text-rose-700">{c.holiday}</p>}
                    <ul className="space-y-0.5">
                      {c.onDay.slice(0, MAX_CHIPS).map(({ leave: l, employee, type: t }) => (
                        <li key={l.id}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onView(l)
                            }}
                            title={`${employee?.name} · ${t?.name ?? l.typeId} · ${l.status} · ${formatDateRange(l.startDate, l.endDate)}`}
                            className={cn(
                              'block w-full truncate rounded px-1 py-0.5 text-left text-[11px] font-medium text-foreground hover:brightness-95',
                              l.status === 'pending' ? 'border border-dashed bg-surface' : 'border-l-[3px]',
                            )}
                            style={
                              l.status === 'pending' ? { borderColor: t?.color } : { borderLeftColor: t?.color, backgroundColor: `${t?.color ?? '#94a3b8'}1f` }
                            }
                          >
                            {employee ? shortName(employee.name) : l.employeeId}
                          </button>
                        </li>
                      ))}
                      {c.onDay.length > MAX_CHIPS && <li className="px-1 text-[11px] font-medium text-brand-600">+{c.onDay.length - MAX_CHIPS} more</li>}
                    </ul>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <section className="card p-5 xl:col-span-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <CalendarDays className="size-4 text-brand-600" aria-hidden="true" />
            {selectedCell
              ? new Date(`${selectedCell.iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
              : 'Select a day'}
          </h3>
          {!selectedCell ? (
            <p className="mt-2 text-sm text-muted">Click a day on the calendar to see everyone off, grouped by pod.</p>
          ) : selectedCell.onDay.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Nobody is on leave{selectedCell.holiday ? ` · Public holiday: ${selectedCell.holiday}` : ''}.</p>
          ) : (
            <div className="mt-3 space-y-4">
              {pods
                .filter((p) => selectedCell.onDay.some((r) => r.employee?.podId === p.id))
                .map((p) => {
                  const list = selectedCell.onDay.filter((r) => r.employee?.podId === p.id)
                  return (
                    <div key={p.id}>
                      <p className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-muted">
                        <span className="size-2 rounded-full" style={{ backgroundColor: p.color }} aria-hidden="true" />
                        Pod {p.name} · {list.length} off
                        {list.length >= 2 && <span className="text-amber-600">· overlap</span>}
                      </p>
                      <ul className="divide-y divide-border rounded-xl border border-border">
                        {list.map(({ leave: l, employee, type: t }) => (
                          <li key={l.id}>
                            <button
                              type="button"
                              onClick={() => onView(l)}
                              className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-muted/50"
                            >
                              <Avatar name={employee?.name ?? l.employeeId} size="sm" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{employee?.name}</span>
                                <span className="block truncate text-xs text-muted">
                                  {l.id} · {formatDateRange(l.startDate, l.endDate)}
                                </span>
                              </span>
                              <LeaveTypeBadge type={t} className="hidden sm:inline-flex" />
                              <LeaveStatusBadge status={l.status} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                })}
            </div>
          )}
        </section>

        <section className="card p-5 xl:col-span-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Users className="size-4 text-brand-600" aria-hidden="true" /> Pod-wise distribution
          </h3>
          <p className="mt-0.5 text-xs text-muted">Working days of leave in {cursor.toLocaleDateString('en-IN', { month: 'long' })}</p>
          <div className="mt-3 flex items-center gap-4 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-slate-500" /> Approved
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-slate-500/35" /> Pending
            </span>
          </div>
          <ul className="mt-4 space-y-4">
            {distribution.map((d) => (
              <li key={d.pod.id}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="size-2 rounded-full" style={{ backgroundColor: d.pod.color }} aria-hidden="true" />
                    Pod {d.pod.name}
                  </span>
                  <span className="text-muted tabular-nums">
                    <strong className="text-foreground">{d.approved}</strong> approved · {d.pending} pending · {d.people.size} people
                  </span>
                </div>
                <div
                  className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-surface-muted"
                  role="img"
                  aria-label={`Pod ${d.pod.name}: ${d.approved} approved and ${d.pending} pending leave days`}
                >
                  {d.approved > 0 && (
                    <div className="h-full rounded-full" style={{ width: `${(d.approved / maxDays) * 100}%`, backgroundColor: d.pod.color }} />
                  )}
                  {d.pending > 0 && (
                    <div className="h-full rounded-full opacity-35" style={{ width: `${(d.pending / maxDays) * 100}%`, backgroundColor: d.pod.color }} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
