import { ChevronLeft, ChevronRight, ClipboardList, UserPlus } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { findProcess } from '@/services/catalogService'
import type { Employee } from '@/types/domain'
import { cn } from '@/utils/cn'
import { formatLongDate, parseIsoDate } from '@/utils/date'
import type { RosterModel } from '../model'
import { BrandLogo } from '@/features/brands/components/BrandLogo'

interface Props {
  date: string | null
  model: RosterModel
  onDate: (date: string) => void
  onEdit: (employeeId: string, date: string) => void
  onClose: () => void
}

function People({ people, empty }: { people: Array<{ employee: Employee; detail?: string }>; empty: string }) {
  if (people.length === 0) return <p className="text-xs text-muted">{empty}</p>
  return (
    <ul className="flex flex-wrap gap-1.5">
      {people.map(({ employee, detail }) => (
        <li key={employee.id} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface py-0.5 pr-2.5 pl-0.5 text-xs">
          <Avatar name={employee.name} size="xs" />
          {employee.name}
          {detail && <span className="text-muted">· {detail}</span>}
        </li>
      ))}
    </ul>
  )
}

/** Staffing for one day: required vs assigned per brand process, plus who is on leave, off or unassigned. */
export function DailySummaryModal({ date, model, onDate, onEdit, onClose }: Props) {
  if (!date) return null
  const index = model.days.findIndex((d) => d.iso === date)
  const day = model.days[index]
  if (!day) return null

  const employees = new Map(model.rows.map((r) => [r.employee.id, r.employee]))
  const totals = model.coverage.byDate.get(date)
  const slots = model.coverage.processes
    .map((p) => ({ p, slot: p.days.get(date) }))
    .filter((x): x is { p: (typeof x)['p']; slot: NonNullable<(typeof x)['slot']> } => Boolean(x.slot))
    .sort((a, b) => b.slot.shortage - a.slot.shortage || a.p.brand.name.localeCompare(b.p.brand.name))

  const cells = model.rows.map((r) => ({ row: r, cell: r.cellByDate.get(date)! }))
  const onLeave = cells.filter((c) => c.cell.availability.status === 'leave').map((c) => ({ employee: c.row.employee, detail: c.cell.availability.label }))
  const off = cells
    .filter((c) => ['weekly_off', 'marked_off', 'marked_holiday', 'public_holiday'].includes(c.cell.kind))
    .map((c) => ({
      employee: c.row.employee,
      detail: c.cell.kind === 'public_holiday' ? 'holiday' : c.cell.kind === 'marked_holiday' ? 'rostered holiday' : 'weekly off',
    }))
  const unassigned = cells.filter((c) => c.cell.kind === 'unassigned')
  const conflicts = cells.filter((c) => c.cell.conflict)
  const onDuty = cells.filter((c) => c.cell.kind === 'shift' && !c.cell.conflict).length

  const stats = [
    { label: 'Required', value: totals?.required ?? 0, tone: '' },
    { label: 'Filled', value: totals?.filled ?? 0, tone: '' },
    { label: 'Shortage', value: totals?.shortage ?? 0, tone: totals?.shortage ? 'text-danger' : '' },
    { label: 'Surplus', value: totals?.surplus ?? 0, tone: totals?.surplus ? 'text-sky-600' : '' },
    { label: 'On duty', value: onDuty, tone: '' },
    { label: 'On leave', value: onLeave.length, tone: onLeave.length ? 'text-amber-600' : '' },
  ]

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Daily staffing summary"
      description={`${formatLongDate(parseIsoDate(date))}${day.holiday ? ` · ${day.holiday}` : ''}`}
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600">
          <ClipboardList className="size-5" />
        </span>
      }
      footer={
        <>
          <button type="button" className="btn btn-secondary mr-auto" onClick={() => onDate(model.days[index - 1].iso)} disabled={index === 0}>
            <ChevronLeft className="size-4" /> Previous day
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onDate(model.days[index + 1].iso)} disabled={index === model.days.length - 1}>
            Next day <ChevronRight className="size-4" />
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {stats.map((s) => (
            <div key={s.label} className="rounded-xl border border-border p-2.5 text-center">
              <p className={cn('text-lg font-semibold tabular-nums', s.tone)}>{s.value}</p>
              <p className="text-[11px] text-muted">{s.label}</p>
            </div>
          ))}
        </div>

        <section>
          <h3 className="mb-2 text-sm font-semibold">Brand-process coverage</h3>
          {slots.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted">No brand process operates on this day.</p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted/60 text-left text-xs text-muted">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Brand · process</th>
                    <th className="px-3 py-2 text-right font-semibold">Req.</th>
                    <th className="px-3 py-2 text-right font-semibold">Assigned</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">Team</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {slots.map(({ p, slot }) => (
                    <tr key={p.key} className={cn(slot.shortage > 0 && 'bg-rose-50/60 dark:bg-rose-950/20')}>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <BrandLogo brand={p.brand} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{p.brand.name}</p>
                            <p className="truncate text-xs text-muted">{findProcess(p.processId)?.name ?? p.processId}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{slot.required}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{slot.assigned}</td>
                      <td className="px-3 py-2">
                        {slot.shortage > 0 ? (
                          <Badge tone="danger" dot>
                            Short {slot.shortage}
                          </Badge>
                        ) : slot.surplus > 0 ? (
                          <Badge tone="info" dot>
                            +{slot.surplus} surplus
                          </Badge>
                        ) : (
                          <Badge tone="success" dot>
                            Covered
                          </Badge>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted">
                        {slot.employeeIds.length ? slot.employeeIds.map((id) => employees.get(id)?.name.split(' ')[0] ?? id).join(', ') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {conflicts.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-semibold text-danger">Conflicts ({conflicts.length})</h3>
            <ul className="space-y-1.5">
              {conflicts.map(({ row, cell }) => (
                <li key={row.employee.id} className="flex items-center justify-between gap-3 rounded-lg bg-danger/5 px-3 py-2 text-xs">
                  <span>
                    <span className="font-semibold">{row.employee.name}</span> — {cell.issues.find((i) => i.level === 'error')?.message}
                  </span>
                  <button type="button" className="btn btn-secondary h-7 px-2.5 text-xs" onClick={() => onEdit(row.employee.id, date)}>
                    Review
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className="mb-2 text-sm font-semibold">Available but unassigned ({unassigned.length})</h3>
          {unassigned.length === 0 ? (
            <p className="text-xs text-muted">Everyone available is assigned.</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {unassigned.map(({ row }) => (
                <li key={row.employee.id}>
                  <button
                    type="button"
                    onClick={() => onEdit(row.employee.id, date)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-brand-300 bg-brand-50/50 py-0.5 pr-2.5 pl-0.5 text-xs font-medium text-brand-700 hover:bg-brand-50"
                  >
                    <Avatar name={row.employee.name} size="xs" />
                    {row.employee.name}
                    <UserPlus className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="grid gap-5 sm:grid-cols-2">
          <section>
            <h3 className="mb-2 text-sm font-semibold">On approved leave ({onLeave.length})</h3>
            <People people={onLeave} empty="Nobody is on leave." />
          </section>
          <section>
            <h3 className="mb-2 text-sm font-semibold">Weekly off / holiday ({off.length})</h3>
            <People people={off} empty="Nobody is off." />
          </section>
        </div>
      </div>
    </Modal>
  )
}
