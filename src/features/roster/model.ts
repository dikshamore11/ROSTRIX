/**
 * Roster view model: combines availability (rosterAvailability), the roster
 * entries being edited, validation (rosterValidation) and coverage
 * (rosterCoverage) into rows/cells the UI renders. Pure — no React.
 */
import { type CellKind, entryKey, monthDates } from '@/lib/roster'
import { findHoliday } from '@/services/catalogService'
import { getAvailability, type Availability } from '@/services/rosterAvailability'
import { getRosterCoverage, type RosterCoverage } from '@/services/rosterCoverage'
import { findShiftOverlaps, hasErrors, validateEntry, type RosterIssue, type ValidationContext } from '@/services/rosterValidation'
import type { Brand, Employee, Pod, Process, RosterEntry } from '@/types/domain'
import { parseIsoDate, toIsoDate } from '@/utils/date'

export interface DayInfo {
  iso: string
  day: number
  weekday: string
  isSunday: boolean
  holiday?: string
  isToday: boolean
  isPast: boolean
}

export interface RosterCell {
  iso: string
  kind: CellKind
  availability: Availability
  entry?: RosterEntry
  issues: RosterIssue[]
  conflict: boolean
  holidayDuty: boolean
}

export type RowStatus = 'complete' | 'partial' | 'unassigned' | 'conflict' | 'unavailable'

export const ROW_STATUS: Record<RowStatus, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' | 'info' }> = {
  complete: { label: 'Fully assigned', tone: 'success' },
  partial: { label: 'Partially assigned', tone: 'warning' },
  unassigned: { label: 'Not assigned', tone: 'danger' },
  conflict: { label: 'Has conflicts', tone: 'danger' },
  unavailable: { label: 'Unavailable', tone: 'neutral' },
}

export interface RowCounts {
  shifts: number
  unassigned: number
  weeklyOffs: number
  markedOff: number
  leave: number
  holidays: number
  conflicts: number
  holidayDuty: number
}

export interface RosterRow {
  employee: Employee
  pod?: Pod
  cells: RosterCell[]
  cellByDate: Map<string, RosterCell>
  /** Brands / processes rostered this month (valid shifts), most frequent first. */
  brandIds: string[]
  processIds: string[]
  counts: RowCounts
  status: RowStatus
}

export interface RosterKpis {
  totalEmployees: number
  scheduledEmployees: number
  weeklyOffs: number
  markedOff: number
  onLeaveEmployees: number
  leaveDays: number
  publicHolidays: string[]
  unassigned: number
  openSlots: number
  conflicts: number
  conflictEmployees: number
  coverage: number | null
  coverageOnTarget: boolean
}

export interface RosterModel {
  month: string
  days: DayInfo[]
  rows: RosterRow[]
  coverage: RosterCoverage
  kpis: RosterKpis
  conflicts: Array<{ row: RosterRow; cell: RosterCell }>
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function buildDays(month: string): DayInfo[] {
  const today = toIsoDate(new Date())
  return monthDates(month).map((iso) => {
    const d = parseIsoDate(iso)
    return {
      iso,
      day: d.getDate(),
      weekday: WEEKDAY_SHORT[d.getDay()],
      isSunday: d.getDay() === 0,
      holiday: findHoliday(iso)?.name,
      isToday: iso === today,
      isPast: iso < today,
    }
  })
}

function cellKind(entry: RosterEntry | undefined, a: Availability): CellKind {
  if (entry) return entry.kind === 'shift' ? 'shift' : entry.kind === 'weekly_off' ? 'marked_off' : 'marked_holiday'
  switch (a.status) {
    case 'available':
      return 'unassigned'
    case 'holiday':
      return 'public_holiday'
    default:
      return a.status
  }
}

const POD_LEAD_FIRST = (e: Employee) => (e.designation === 'Pod Lead' ? 0 : 1)

export function buildRosterModel(month: string, employees: Employee[], pods: Pod[], brands: Brand[], entries: RosterEntry[], adjacent: RosterEntry[] = []): RosterModel {
  const days = buildDays(month)
  const ctx: ValidationContext = { brands: new Map(brands.map((b) => [b.id, b])) }
  const podById = new Map(pods.map((p) => [p.id, p]))
  const entryMap = new Map(entries.map((e) => [entryKey(e.employeeId, e.date), e]))
  const withEntries = new Set(entries.map((e) => e.employeeId))

  const people = employees
    .filter((e) => e.status !== 'inactive' || withEntries.has(e.id))
    .sort(
      (a, b) =>
        (podById.get(a.podId)?.name ?? '').localeCompare(podById.get(b.podId)?.name ?? '') ||
        POD_LEAD_FIRST(a) - POD_LEAD_FIRST(b) ||
        a.name.localeCompare(b.name),
    )

  // Pass 1 — each entry against its own rules.
  const cellsByEmployee = people.map((employee) =>
    days.map(({ iso }): RosterCell => {
      const availability = getAvailability(employee, iso)
      const entry = entryMap.get(entryKey(employee.id, iso))
      const issues = entry ? validateEntry(entry, employee, availability, ctx) : []
      return { iso, kind: cellKind(entry, availability), availability, entry, issues, conflict: hasErrors(issues), holidayDuty: false }
    }),
  )

  // Pass 2 — rules spanning entries: overlapping shifts on consecutive days (same check as publishing).
  const cellIndex = new Map(people.flatMap((e, i) => cellsByEmployee[i].map((c) => [entryKey(e.id, c.iso), c] as const)))
  const ownShifts = cellsByEmployee.flatMap((cells) => cells.filter((c) => c.entry?.kind === 'shift' && !c.conflict).map((c) => c.entry!))
  for (const o of findShiftOverlaps(month, ownShifts, new Map(people.map((e) => [e.id, e])), adjacent)) {
    const later = cellIndex.get(entryKey(o.entry.employeeId, o.entry.date))
    const earlier = cellIndex.get(entryKey(o.earlier.employeeId, o.earlier.date))
    // Blocking error on this month's offending shift (the later one, or ours when next month's shift is later).
    const flagged = later ?? earlier
    if (!flagged) continue
    flagged.issues = [...flagged.issues, { level: 'error', code: 'overlap', message: o.message, hint: o.hint }]
    flagged.conflict = true
    if (later && earlier) earlier.issues = [...earlier.issues, { level: 'warning', code: 'overlap_next', message: o.message, hint: 'The next day’s shift is flagged — change or remove either one.' }]
  }

  const validShifts: RosterEntry[] = []
  const rows: RosterRow[] = people.map((employee, index) => {
    const counts: RowCounts = { shifts: 0, unassigned: 0, weeklyOffs: 0, markedOff: 0, leave: 0, holidays: 0, conflicts: 0, holidayDuty: 0 }
    const brandFreq = new Map<string, number>()
    const processFreq = new Map<string, number>()
    const cells = cellsByEmployee[index]
    for (const cell of cells) {
      const { availability, entry, kind, conflict } = cell
      cell.holidayDuty = kind === 'shift' && !conflict && Boolean(availability.holiday)
      if (availability.status === 'leave') counts.leave++
      if (kind === 'weekly_off') counts.weeklyOffs++
      if (kind === 'marked_off') counts.markedOff++
      if (kind === 'public_holiday' || kind === 'marked_holiday') counts.holidays++
      if (kind === 'unassigned') counts.unassigned++
      if (conflict) counts.conflicts++
      if (cell.holidayDuty) counts.holidayDuty++
      if (entry?.kind === 'shift' && !conflict) {
        counts.shifts++
        validShifts.push(entry)
        if (entry.brandId) brandFreq.set(entry.brandId, (brandFreq.get(entry.brandId) ?? 0) + 1)
        if (entry.processId) processFreq.set(entry.processId, (processFreq.get(entry.processId) ?? 0) + 1)
      }
    }
    const byFreq = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).map(([id]) => id)
    const schedulable = counts.shifts + counts.unassigned
    const status: RowStatus =
      counts.conflicts > 0
        ? 'conflict'
        : schedulable === 0
          ? 'unavailable'
          : counts.unassigned === 0
            ? 'complete'
            : counts.shifts === 0
              ? 'unassigned'
              : 'partial'
    return {
      employee,
      pod: podById.get(employee.podId),
      cells,
      cellByDate: new Map(cells.map((c) => [c.iso, c])),
      brandIds: byFreq(brandFreq),
      processIds: byFreq(processFreq),
      counts,
      status,
    }
  })

  // Entries for employees who no longer exist are conflicts too (shown in the list only).
  const existing = new Set(employees.map((e) => e.id))
  const orphanCount = entries.filter((e) => !existing.has(e.employeeId)).length

  const holidays = new Set(days.filter((d) => d.holiday).map((d) => d.iso))
  const coverage = getRosterCoverage(
    days.map((d) => d.iso),
    brands,
    validShifts,
    holidays,
  )
  const conflicts = rows.flatMap((row) => row.cells.filter((c) => c.conflict).map((cell) => ({ row, cell })))

  return {
    month,
    days,
    rows,
    coverage,
    conflicts,
    kpis: {
      totalEmployees: rows.filter((r) => r.employee.status !== 'inactive').length,
      scheduledEmployees: rows.filter((r) => r.counts.shifts > 0).length,
      weeklyOffs: rows.reduce((s, r) => s + r.counts.weeklyOffs + r.counts.markedOff, 0),
      markedOff: rows.reduce((s, r) => s + r.counts.markedOff, 0),
      onLeaveEmployees: rows.filter((r) => r.counts.leave > 0).length,
      leaveDays: rows.reduce((s, r) => s + r.counts.leave, 0),
      publicHolidays: days.filter((d) => d.holiday).map((d) => d.holiday as string),
      unassigned: rows.reduce((s, r) => s + r.counts.unassigned, 0),
      openSlots: coverage.shortage,
      conflicts: conflicts.length + orphanCount,
      conflictEmployees: rows.filter((r) => r.counts.conflicts > 0).length,
      coverage: coverage.percent,
      coverageOnTarget: coverage.onTarget,
    },
  }
}

/* --------------------------------- Filters -------------------------------- */

export type RosterStatusFilter = '' | 'assigned' | 'unassigned' | 'conflict' | 'leave' | 'off'

export const ROSTER_STATUS_OPTIONS: ReadonlyArray<{ value: Exclude<RosterStatusFilter, ''>; label: string }> = [
  { value: 'assigned', label: 'Assigned' },
  { value: 'unassigned', label: 'Unassigned' },
  { value: 'conflict', label: 'Conflicts' },
  { value: 'leave', label: 'On approved leave' },
  { value: 'off', label: 'Weekly off / holiday' },
]

export interface RosterFilters {
  q: string
  pod: string
  brand: string
  process: string
  /** ISO date inside the month; narrows status matching to that day. */
  date: string
  status: RosterStatusFilter
}

export const EMPTY_ROSTER_FILTERS: RosterFilters = { q: '', pod: '', brand: '', process: '', date: '', status: '' }

const OFF_KINDS: CellKind[] = ['weekly_off', 'marked_off', 'marked_holiday', 'public_holiday']

function matchesStatus(row: RosterRow, status: RosterStatusFilter, date: string): boolean {
  if (!status) return true
  const cell = date ? row.cellByDate.get(date) : undefined
  if (date && cell) {
    switch (status) {
      case 'assigned':
        return cell.kind === 'shift' && !cell.conflict
      case 'unassigned':
        return cell.kind === 'unassigned'
      case 'conflict':
        return cell.conflict
      case 'leave':
        return cell.availability.status === 'leave'
      case 'off':
        return OFF_KINDS.includes(cell.kind)
    }
  }
  switch (status) {
    case 'assigned':
      return row.status === 'complete'
    case 'unassigned':
      return row.counts.unassigned > 0
    case 'conflict':
      return row.counts.conflicts > 0
    case 'leave':
      return row.counts.leave > 0
    case 'off':
      return row.counts.markedOff > 0 || row.cells.some((c) => c.kind === 'marked_holiday')
  }
  return true
}

export const isMappedToBrand = (row: RosterRow, brandId: string) =>
  row.brandIds.includes(brandId) || row.employee.assignments.some((a) => a.brandId === brandId)

export const isMappedToProcess = (row: RosterRow, processId: string) =>
  row.processIds.includes(processId) || row.employee.assignments.some((a) => a.processIds.includes(processId))

export function filterRosterRows(rows: RosterRow[], f: RosterFilters, brands: Map<string, Brand>): RosterRow[] {
  const q = f.q.trim().toLowerCase()
  return rows.filter((row) => {
    const e = row.employee
    if (f.pod && e.podId !== f.pod) return false
    if (f.brand && !isMappedToBrand(row, f.brand)) return false
    if (f.process && !isMappedToProcess(row, f.process)) return false
    if (!matchesStatus(row, f.status, f.date)) return false
    if (q) {
      const hay = [e.name, e.id, e.designation, row.pod?.name ?? '', ...e.assignments.map((a) => brands.get(a.brandId)?.name ?? '')].join(' ').toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
}

/* --------------------------------- Groups --------------------------------- */

export type GroupBy = 'brand' | 'pod' | 'process'

export interface DaySummary {
  /** Valid shifts (brand/process views) or people on duty (pod view). */
  value: number
  /** Required staff (brand/process views) or pod members (pod view). */
  target: number
}

export interface RosterGroup {
  id: string
  label: string
  sublabel: string
  color: string
  rows: RosterRow[]
  /** Cells outside the focus (other brands / processes) render dimmed. */
  focus?: { brandId?: string; processId?: string }
  summary: Map<string, DaySummary>
  percent: number | null
}

export function groupRosterRows(
  rows: RosterRow[],
  by: GroupBy,
  model: RosterModel,
  lookups: { brands: Brand[]; pods: Pod[]; processes: Process[] },
): RosterGroup[] {
  const isoList = model.days.map((d) => d.iso)
  if (by === 'pod') {
    return lookups.pods
      .map((pod) => {
        const members = rows.filter((r) => r.employee.podId === pod.id)
        const summary = new Map(
          isoList.map((iso) => [
            iso,
            { value: members.filter((r) => r.cellByDate.get(iso)?.kind === 'shift' && !r.cellByDate.get(iso)?.conflict).length, target: members.length },
          ]),
        )
        const schedulable = members.reduce((s, r) => s + r.counts.shifts + r.counts.unassigned, 0)
        const shifts = members.reduce((s, r) => s + r.counts.shifts, 0)
        return {
          id: pod.id,
          label: `Pod ${pod.name}`,
          sublabel: `${members.length} employee${members.length === 1 ? '' : 's'} · on duty per day`,
          color: pod.color,
          rows: members,
          summary,
          percent: schedulable ? Math.round((shifts / schedulable) * 1000) / 10 : null,
        }
      })
      .filter((g) => g.rows.length > 0)
  }

  const coverage = model.coverage.processes
  if (by === 'brand') {
    const groups: RosterGroup[] = lookups.brands
      .map((brand) => {
        const members = rows.filter((r) => isMappedToBrand(r, brand.id))
        const procs = coverage.filter((p) => p.brand.id === brand.id)
        const summary = new Map(
          isoList.map((iso) => [
            iso,
            procs.reduce(
              (acc, p) => {
                const slot = p.days.get(iso)
                return slot ? { value: acc.value + slot.assigned, target: acc.target + slot.required } : acc
              },
              { value: 0, target: 0 } as DaySummary,
            ),
          ]),
        )
        const required = procs.reduce((s, p) => s + p.required, 0)
        const filled = procs.reduce((s, p) => s + p.filled, 0)
        return {
          id: brand.id,
          label: brand.name,
          sublabel:
            brand.status === 'paused'
              ? 'Paused · no staffing required'
              : `${procs.length} process${procs.length === 1 ? '' : 'es'} · assigned / required per day`,
          color: brand.color,
          rows: members,
          focus: { brandId: brand.id },
          summary,
          percent: required ? Math.round((filled / required) * 1000) / 10 : null,
        }
      })
      .filter((g) => g.rows.length > 0)
    const unmapped = rows.filter((r) => r.employee.assignments.length === 0 && r.brandIds.length === 0)
    if (unmapped.length) {
      groups.push({
        id: '__none',
        label: 'No brand',
        sublabel: 'Not mapped to any brand',
        color: '#94a3b8',
        rows: unmapped,
        focus: { brandId: '__none' },
        summary: new Map(),
        percent: null,
      })
    }
    return groups
  }

  return lookups.processes
    .map((process) => {
      const members = rows.filter((r) => isMappedToProcess(r, process.id))
      const procs = coverage.filter((p) => p.processId === process.id)
      const summary = new Map(
        isoList.map((iso) => [
          iso,
          procs.reduce(
            (acc, p) => {
              const slot = p.days.get(iso)
              return slot ? { value: acc.value + slot.assigned, target: acc.target + slot.required } : acc
            },
            { value: 0, target: 0 } as DaySummary,
          ),
        ]),
      )
      const required = procs.reduce((s, p) => s + p.required, 0)
      const filled = procs.reduce((s, p) => s + p.filled, 0)
      return {
        id: process.id,
        label: process.name,
        sublabel: `${procs.length} brand${procs.length === 1 ? '' : 's'} · assigned / required per day`,
        color: process.color,
        rows: members,
        focus: { processId: process.id },
        summary,
        percent: required ? Math.round((filled / required) * 1000) / 10 : null,
      }
    })
    .filter((g) => g.rows.length > 0)
}

/** CSV / print code for a cell, e.g. "LUM-CS", "WO", "L-CL". */
export function cellCode(
  cell: RosterCell,
  brandName: (id: string) => string,
  processCode: (id: string) => string,
  leaveCode: (typeId?: string) => string,
): string {
  switch (cell.kind) {
    case 'shift':
      return `${brandName(cell.entry?.brandId ?? '')}-${processCode(cell.entry?.processId ?? '')}${cell.conflict ? ' !' : ''}`
    case 'unassigned':
      return ''
    case 'weekly_off':
    case 'marked_off':
      return 'WO'
    case 'marked_holiday':
      return 'H'
    case 'leave':
      return `L-${leaveCode(cell.availability.leaveTypeId)}`
    case 'public_holiday':
      return 'PH'
    default:
      return '-'
  }
}
