import { CalendarCog, CalendarOff, CircleCheck, Info, PartyPopper, Trash2, TriangleExclamationPoint, Briefcase, UserRoundCheck } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { ROUTES } from '@/lib/navigation'
import { CELL_META, entryKey } from '@/lib/roster'
import { processesFor } from '@/lib/assignments'
import { formatShift, SHIFT_IDS, SHIFTS, shiftsOverlapAcrossDays } from '@/lib/workforce'
import { findProcess } from '@/services/catalogService'
import { getAvailability, isSchedulable } from '@/services/rosterAvailability'
import type { RosterCoverage } from '@/services/rosterCoverage'
import { hasErrors, overlapHint, schedulableOptions, validateEntry, type RosterIssue, type ValidationContext } from '@/services/rosterValidation'
import type { Brand, Employee, RosterEntry, RosterEntryKind, ShiftId } from '@/types/domain'
import { cn } from '@/utils/cn'
import { addDays, formatLongDate, formatShortDate, parseIsoDate, toIsoDate } from '@/utils/date'
import type { RosterChange } from '../hooks/useRosterDraft'
import type { DayInfo, RosterRow } from '../model'

export interface AssignmentTarget {
  employeeId: string
  date: string
}

interface Props {
  target: AssignmentTarget | null
  rows: RosterRow[]
  days: DayInfo[]
  brands: Brand[]
  entries: RosterEntry[]
  /** Published shifts of the neighbouring months' boundary days (overlap checks). */
  adjacent?: RosterEntry[]
  /** Current roster coverage — used to warn when an edit leaves a process short-staffed. */
  coverage?: RosterCoverage
  onApply: (changes: RosterChange[], summary: string) => void
  onClose: () => void
}

/** Edit one employee-day (optionally repeated over a date range): assign a brand process, mark an off / holiday, or remove. */
export function AssignmentModal(props: Props) {
  if (!props.target) return null
  return <Editor key={entryKey(props.target.employeeId, props.target.date)} {...props} target={props.target} />
}

const MODES: Array<{ id: RosterEntryKind; label: string; icon: typeof Briefcase }> = [
  { id: 'shift', label: 'Assign shift', icon: Briefcase },
  { id: 'weekly_off', label: 'Weekly off', icon: CalendarOff },
  { id: 'holiday', label: 'Holiday', icon: PartyPopper },
]

const dayShift = (iso: string, delta: number) => toIsoDate(addDays(parseIsoDate(iso), delta))

/**
 * Live cross-entry checks for a shift on `iso`: does it overlap the shift the
 * day before or after? Uses the draft entries plus the neighbouring months'
 * published shifts — the same rule publishing enforces.
 */
function overlapIssues(employee: Employee, iso: string, shift: ShiftId, shiftOn: (iso: string) => ShiftId | undefined): RosterIssue[] {
  const prev = shiftOn(dayShift(iso, -1))
  const next = shiftOn(dayShift(iso, 1))
  const issues: RosterIssue[] = []
  const desc = (s: ShiftId) => `${SHIFTS[s].label} shift (${SHIFTS[s].hours})`
  if (prev && shiftsOverlapAcrossDays(prev, shift))
    issues.push({ level: 'error', code: 'overlap', message: `Overlaps ${employee.name}'s ${desc(prev)} on ${formatShortDate(dayShift(iso, -1))}.`, hint: overlapHint(prev, next) })
  if (next && shiftsOverlapAcrossDays(shift, next))
    issues.push({
      level: 'error',
      code: 'overlap_next',
      message: `Ends after ${employee.name}'s ${desc(next)} on ${formatShortDate(dayShift(iso, 1))} starts.`,
      hint: overlapHint(prev, next),
    })
  return issues
}

function Editor({ target, rows, days, brands, entries, adjacent = [], coverage, onApply, onClose }: Props & { target: AssignmentTarget }) {
  const row = rows.find((r) => r.employee.id === target.employeeId)
  const cell = row?.cellByDate.get(target.date)
  const employee = row?.employee
  const entry = cell?.entry
  const ctx: ValidationContext = { brands: new Map(brands.map((b) => [b.id, b])) }
  const options = employee ? schedulableOptions(employee, target.date, ctx) : []

  const initialBrand = entry?.brandId ?? options.find((o) => o.processes.some((p) => p.operating))?.brand.id ?? options[0]?.brand.id ?? ''
  const [mode, setMode] = useState<RosterEntryKind>(entry?.kind ?? 'shift')
  const [brandId, setBrandId] = useState(initialBrand)
  const brandOption = options.find((o) => o.brand.id === brandId)
  const [processId, setProcessId] = useState(
    entry?.processId ?? brandOption?.processes.find((p) => p.operating)?.processId ?? brandOption?.processes[0]?.processId ?? '',
  )
  const [shift, setShift] = useState<ShiftId>(entry?.shift ?? employee?.shift ?? 'general')
  const [note, setNote] = useState(entry?.note ?? '')
  const [repeat, setRepeat] = useState(false)
  const [until, setUntil] = useState(target.date)
  const [overwrite, setOverwrite] = useState(false)

  if (!row || !cell || !employee) {
    return (
      <Modal open onClose={onClose} title="Employee not found" description="This roster row no longer exists.">
        <p className="text-sm text-muted">The employee may have been deleted or filtered out.</p>
      </Modal>
    )
  }

  const availability = cell.availability
  const locked = !isSchedulable(availability)
  const draft = { kind: mode, brandId: mode === 'shift' ? brandId : undefined, processId: mode === 'shift' ? processId : undefined, shift: mode === 'shift' ? shift : undefined, date: target.date }

  const existing = new Map(entries.map((e) => [entryKey(e.employeeId, e.date), e]))
  const outside = new Map(adjacent.map((e) => [entryKey(e.employeeId, e.date), e]))
  const people = new Map(rows.map((r) => [r.employee.id, r]))
  /** The shift an employee works on a day (valid shifts only — invalid ones are already flagged and don't count). */
  const shiftOf = (person: Employee, overrides?: Map<string, RosterEntry | null>) => (iso: string) => {
    const key = entryKey(person.id, iso)
    if (overrides?.has(key)) {
      const planned = overrides.get(key)
      return planned?.kind === 'shift' ? (planned.shift ?? person.shift) : undefined
    }
    const e = existing.get(key) ?? outside.get(key)
    if (!e || e.kind !== 'shift') return undefined
    const c = people.get(person.id)?.cellByDate.get(iso)
    if (c && c.issues.some((i) => i.level === 'error' && i.code !== 'overlap')) return undefined
    return e.shift ?? person.shift
  }

  /** Colleagues mapped to the brand process who are free and can legally take the shift that day. */
  const colleaguesFor = (bId: string, pId: string) =>
    rows
      .filter((r) => {
        if (r.employee.id === employee.id || !processesFor(r.employee, bId).includes(pId)) return false
        const c = r.cellByDate.get(target.date)
        if (!c || c.kind !== 'unassigned') return false
        const candidate = { kind: 'shift' as const, brandId: bId, processId: pId, shift: r.employee.shift, date: target.date }
        return !hasErrors(validateEntry(candidate, r.employee, c.availability, ctx)) && !hasErrors(overlapIssues(r.employee, target.date, r.employee.shift, shiftOf(r.employee)))
      })
      .slice(0, 3)

  /** Staffing left on a brand process when this employee's current (valid) shift moves away. */
  const shortageIfLeaving = (): RosterIssue | null => {
    if (!entry || entry.kind !== 'shift' || cell.conflict || !entry.brandId || !entry.processId) return null
    const slot = coverage?.processes.find((p) => p.key === `${entry.brandId}|${entry.processId}`)?.days.get(target.date)
    if (!slot || slot.assigned - 1 >= slot.required) return null
    const names = colleaguesFor(entry.brandId, entry.processId).map((r) => r.employee.name)
    const label = `${brands.find((b) => b.id === entry.brandId)?.name ?? entry.brandId} · ${findProcess(entry.processId)?.name ?? entry.processId}`
    return {
      level: 'warning',
      code: 'coverage_shortage',
      message: `${label} drops to ${slot.assigned - 1} of ${slot.required} required staff on ${formatShortDate(target.date)}.`,
      hint: names.length ? `Available to cover: ${names.join(', ')}.` : 'No other mapped employee is free that day — consider keeping this shift.',
    }
  }

  const issues: RosterIssue[] = locked ? [] : validateEntry(draft, employee, availability, ctx)
  if (!locked && mode === 'shift') issues.push(...overlapIssues(employee, target.date, shift, shiftOf(employee)))
  const movingAway = entry?.kind === 'shift' && (mode !== 'shift' || entry.brandId !== brandId || entry.processId !== processId)
  const leaving = shortageIfLeaving()
  if (!locked && movingAway && leaving) issues.push(leaving)
  const blocked = locked || hasErrors(issues) || (mode === 'shift' && (!brandId || !processId))

  // The current entry can't stand (leave, weekly off, rule break): offer to hand the shift to a colleague.
  const reassignable = entry?.kind === 'shift' && entry.brandId && entry.processId && (locked || cell.conflict) ? colleaguesFor(entry.brandId, entry.processId) : []
  const reassign = (to: Employee) => {
    if (!entry) return
    const now = new Date().toISOString()
    onApply(
      [
        { employeeId: employee.id, date: target.date, entry: null },
        {
          employeeId: to.id,
          date: target.date,
          entry: { employeeId: to.id, date: target.date, kind: 'shift', brandId: entry.brandId, processId: entry.processId, shift: to.shift, note: entry.note, source: 'manual', updatedAt: now },
        },
      ],
      `${formatShortDate(target.date)}: shift moved from ${employee.name} to ${to.name}.`,
    )
    onClose()
  }

  const changeBrand = (id: string) => {
    setBrandId(id)
    const o = options.find((x) => x.brand.id === id)
    setProcessId(o?.processes.find((p) => p.operating)?.processId ?? o?.processes[0]?.processId ?? '')
  }

  const rangeDays = repeat ? days.filter((d) => d.iso >= target.date && d.iso <= until) : days.filter((d) => d.iso === target.date)

  /** Builds the changes for the chosen day(s), skipping days the rules don't allow. */
  const plan = () => {
    const now = new Date().toISOString()
    const changes: RosterChange[] = []
    let skipped = 0
    let kept = 0
    // Days in the range that will hold the new shift (so each day's overlap check sees its planned neighbours).
    const planned = new Map<string, RosterEntry | null>()
    if (mode === 'shift')
      for (const d of rangeDays)
        if (d.iso === target.date || overwrite || !existing.has(entryKey(employee.id, d.iso)))
          planned.set(entryKey(employee.id, d.iso), { ...draft, employeeId: employee.id, date: d.iso, kind: 'shift', shift, source: 'manual', updatedAt: now })
    for (const d of rangeDays) {
      const key = entryKey(employee.id, d.iso)
      if (d.iso !== target.date && existing.has(key) && !overwrite) {
        kept++
        continue
      }
      const a = d.iso === target.date ? availability : getAvailability(employee, d.iso)
      const candidate = { ...draft, date: d.iso }
      const dayIssues = isSchedulable(a) ? validateEntry(candidate, employee, a, ctx) : null
      if (dayIssues && mode === 'shift') dayIssues.push(...overlapIssues(employee, d.iso, shift, shiftOf(employee, planned)))
      if (!dayIssues || hasErrors(dayIssues)) {
        planned.set(key, existing.get(key) ?? null)
        skipped++
        continue
      }
      changes.push({
        employeeId: employee.id,
        date: d.iso,
        entry: {
          employeeId: employee.id,
          date: d.iso,
          kind: mode,
          brandId: draft.brandId,
          processId: draft.processId,
          shift: mode === 'shift' ? shift : undefined,
          note: note.trim() || undefined,
          source: 'manual',
          updatedAt: now,
        },
      })
    }
    return { changes, skipped, kept }
  }

  const preview = repeat ? plan() : null

  const apply = () => {
    const { changes, skipped, kept } = plan()
    if (changes.length === 0) return
    const what = mode === 'shift' ? `${brandOption?.brand.name} · ${findProcess(processId)?.name}` : MODES.find((m) => m.id === mode)?.label
    const extra = [skipped && `${skipped} skipped (unavailable or not operating)`, kept && `${kept} already planned kept`].filter(Boolean).join(', ')
    onApply(changes, `${employee.name}: ${what} on ${changes.length} day${changes.length === 1 ? '' : 's'}${extra ? ` · ${extra}` : ''}.`)
    onClose()
  }

  const remove = () => {
    onApply(
      [{ employeeId: employee.id, date: target.date, entry: null }],
      `${employee.name}: entry removed on ${formatShortDate(target.date)}.${leaving ? ` Warning: ${leaving.message}` : ''}`,
    )
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={entry ? 'Edit roster entry' : 'Plan roster day'}
      description={formatLongDate(parseIsoDate(target.date))}
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <CalendarCog className="size-5" />
        </span>
      }
      footer={
        <>
          {entry && (
            <button type="button" className="btn btn-ghost mr-auto text-danger hover:bg-danger/10 hover:text-danger" onClick={remove}>
              <Trash2 className="size-4" />
              Remove {entry.kind === 'shift' ? 'assignment' : 'entry'}
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          {!locked && (
            <button type="button" className="btn btn-primary" onClick={apply} disabled={blocked || (preview !== null && preview.changes.length === 0)}>
              <CircleCheck className="size-4" />
              {repeat && preview ? `Apply to ${preview.changes.length} day${preview.changes.length === 1 ? '' : 's'}` : 'Apply'}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-muted/50 p-3">
          <Avatar name={employee.name} size="md" />
          <div className="min-w-0 flex-1">
            <Link to={`${ROUTES.employees}/${employee.id}`} className="font-medium hover:text-brand-700 hover:underline">
              {employee.name}
            </Link>
            <p className="text-xs text-muted">
              {employee.id} · {employee.designation} · {row.pod ? `Pod ${row.pod.name}` : 'No pod'}
            </p>
          </div>
          <span
            className={cn(
              'badge',
              availability.status === 'available'
                ? 'badge-success'
                : availability.status === 'leave'
                  ? 'badge-warning'
                  : availability.status === 'holiday'
                    ? 'badge-danger'
                    : 'badge-neutral',
            )}
          >
            {availability.status === 'available' ? 'Available' : (availability.label ?? CELL_META[cell.kind].label)}
          </span>
        </div>

        {locked ? (
          <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <Info className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">This day can’t be scheduled</p>
              <p className="mt-1">
                {availability.status === 'leave' &&
                  `${employee.name} is on approved leave (${availability.label}). Approved leave always takes priority over the roster.`}
                {availability.status === 'weekly_off' &&
                  `It is ${employee.name}'s regular weekly off. Change the weekly-off preference in the employee profile to schedule this weekday.`}
                {availability.status === 'inactive' && `${employee.name} is inactive.`}
                {availability.status === 'not_joined' && `${employee.name} joins on ${employee.joiningDate}.`}
              </p>
              {entry && <p className="mt-2 font-medium">An entry is still planned on this day — remove it or hand the shift to a colleague to resolve the conflict.</p>}
            </div>
          </div>
        ) : (
          <>
            <div role="radiogroup" aria-label="Entry type" className="grid grid-cols-3 gap-2">
              {MODES.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={mode === id}
                  onClick={() => setMode(id)}
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors',
                    mode === id ? 'border-brand-400 bg-brand-50 text-brand-700 ring-2 ring-brand-500/15' : 'border-border hover:bg-surface-muted',
                  )}
                >
                  <Icon className="size-4" />
                  {label}
                </button>
              ))}
            </div>

            {mode === 'shift' &&
              (options.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted">
                  {employee.name} isn’t mapped to any brand process.{' '}
                  <Link to={`${ROUTES.employees}/${employee.id}?tab=assignments`} className="font-medium text-brand-600 hover:underline">
                    Add brand assignments
                  </Link>{' '}
                  in their profile first.
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Brand" htmlFor="roster-brand" required hint="Brands this employee is mapped to.">
                    <Select id="roster-brand" value={brandId} onChange={(e) => changeBrand(e.target.value)}>
                      {options.map((o) => (
                        <option key={o.brand.id} value={o.brand.id}>
                          {o.brand.name}
                          {o.brand.status === 'paused' ? ' (paused)' : o.processes.some((p) => p.operating) ? '' : ' (closed this day)'}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Process" htmlFor="roster-process" required hint="Processes they handle for this brand.">
                    <Select id="roster-process" value={processId} onChange={(e) => setProcessId(e.target.value)}>
                      {brandOption?.processes.map((p) => (
                        <option key={p.processId} value={p.processId}>
                          {findProcess(p.processId)?.name ?? p.processId}
                          {p.operating ? ` · min ${p.minStaff}` : ' (not operating)'}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Shift" htmlFor="roster-shift">
                    <Select id="roster-shift" value={shift} onChange={(e) => setShift(e.target.value as ShiftId)}>
                      {SHIFT_IDS.map((s) => (
                        <option key={s} value={s}>
                          {formatShift(s)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
              ))}

            {mode !== 'shift' && (
              <p className="rounded-xl bg-surface-muted/60 p-3 text-sm text-muted">
                {mode === 'weekly_off'
                  ? 'Gives an additional weekly off on this day (e.g. a swapped off). The employee won’t count as available.'
                  : 'Marks this day as a holiday for the employee (e.g. a compensatory or regional holiday).'}
              </p>
            )}

            <Field label="Note" htmlFor="roster-note" hint="Optional — visible in tooltips and exports.">
              <input
                id="roster-note"
                className="input"
                value={note}
                maxLength={120}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Covering for festive sale"
              />
            </Field>

            <div className="rounded-xl border border-border p-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" className="size-4 accent-brand-600" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
                Repeat over a date range
              </label>
              {repeat && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Until" htmlFor="roster-until" hint="Days the rules don’t allow are skipped automatically.">
                    <Select id="roster-until" value={until} onChange={(e) => setUntil(e.target.value)}>
                      {days
                        .filter((d) => d.iso >= target.date)
                        .map((d) => (
                          <option key={d.iso} value={d.iso}>
                            {d.weekday} {d.day}
                          </option>
                        ))}
                    </Select>
                  </Field>
                  <label className="flex items-start gap-2 self-center text-sm">
                    <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />
                    <span>
                      Overwrite days already planned
                      <span className="block text-xs text-muted">Otherwise existing entries are kept.</span>
                    </span>
                  </label>
                  {preview && (
                    <p className="text-xs text-muted sm:col-span-2">
                      Will update <span className="font-semibold text-foreground">{preview.changes.length}</span> day{preview.changes.length === 1 ? '' : 's'}
                      {preview.skipped ? ` · ${preview.skipped} skipped (leave, weekly off, holiday or not operating)` : ''}
                      {preview.kept ? ` · ${preview.kept} already planned` : ''}
                    </p>
                  )}
                </div>
              )}
            </div>

            {issues.length > 0 && (
              <ul className="space-y-1.5" aria-live="polite" aria-label="Validation results">
                {issues.map((i) => (
                  <li
                    key={i.code}
                    data-level={i.level}
                    className={cn(
                      'flex items-start gap-2 rounded-lg px-3 py-2 text-xs font-medium',
                      i.level === 'error' ? 'bg-danger/10 text-danger' : 'bg-amber-50 text-amber-800',
                    )}
                  >
                    {i.level === 'error' ? <TriangleExclamationPoint className="mt-px size-3.5 shrink-0" /> : <Info className="mt-px size-3.5 shrink-0" />}
                    <span>
                      <span className="font-semibold">{i.level === 'error' ? 'Blocking: ' : 'Warning: '}</span>
                      {i.message}
                      {i.hint && <span className="mt-0.5 block font-normal opacity-90">Suggestion: {i.hint}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {entry?.kind === 'shift' && !movingAway && leaving && (
              <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <Info className="mt-px size-3.5 shrink-0" />
                <span>
                  <span className="font-semibold">If removed: </span>
                  {leaving.message} {leaving.hint}
                </span>
              </p>
            )}
          </>
        )}

        {reassignable.length > 0 && (
          <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-3">
            <p className="text-xs font-semibold text-brand-800">Resolve by reassigning this shift</p>
            <p className="mt-0.5 text-xs text-muted">Free on this day, mapped to the same brand process and no overlapping shift.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {reassignable.map((r) => (
                <button key={r.employee.id} type="button" className="btn btn-secondary h-8 px-2.5 text-xs" onClick={() => reassign(r.employee)}>
                  <UserRoundCheck className="size-3.5" />
                  Give to {r.employee.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
