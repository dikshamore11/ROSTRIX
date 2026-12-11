import { ChevronDown, TriangleExclamationPoint, Wrench } from 'lucide-react'
import { useState } from 'react'
import { formatShortDate } from '@/utils/date'
import type { RosterViolation } from '@/services/rosterValidation'
import type { RosterCell, RosterRow } from '../model'

interface Props {
  conflicts: Array<{ row: RosterRow; cell: RosterCell }>
  onReview: (employeeId: string, date: string) => void
  onRemoveAll: () => void
}

/** Lists rule violations in the roster (e.g. shifts on approved leave) with quick fixes. */
export function ConflictsBanner({ conflicts, onReview, onRemoveAll }: Props) {
  const [open, setOpen] = useState(false)
  if (conflicts.length === 0) return null
  const visible = open ? conflicts : conflicts.slice(0, 3)

  return (
    <section className="rounded-card border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-900 dark:bg-rose-950/30 print:hidden" aria-live="polite">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-900">
            <TriangleExclamationPoint className="size-5" />
          </span>
          <div>
            <p className="font-semibold text-rose-900 dark:text-rose-200">
              {conflicts.length} scheduling conflict{conflicts.length === 1 ? '' : 's'}
            </p>
            <p className="text-xs text-rose-800/80 dark:text-rose-300/80">
              These entries break a rule (approved leave, weekly off, overlapping shifts, brand calendar or mapping), don’t count towards coverage and block publishing.
            </p>
          </div>
        </div>
        <button type="button" className="btn btn-secondary shrink-0 border-rose-200 text-rose-700 hover:bg-rose-100" onClick={onRemoveAll}>
          <Wrench className="size-4" />
          Remove all conflicting entries
        </button>
      </div>
      <ul className="mt-3 space-y-1.5">
        {visible.map(({ row, cell }) => (
          <li key={`${row.employee.id}-${cell.iso}`} className="flex items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2 text-xs shadow-card">
            <span className="min-w-0">
              <span className="font-semibold">{row.employee.name}</span>
              <span className="text-muted"> · {formatShortDate(cell.iso)} · </span>
              {cell.issues.find((i) => i.level === 'error')?.message}
              {cell.issues.find((i) => i.level === 'error')?.hint && (
                <span className="block text-muted">Suggestion: {cell.issues.find((i) => i.level === 'error')?.hint}</span>
              )}
            </span>
            <button type="button" className="btn btn-secondary h-7 shrink-0 px-2.5 text-xs" onClick={() => onReview(row.employee.id, cell.iso)}>
              Review
            </button>
          </li>
        ))}
      </ul>
      {conflicts.length > 3 && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline"
        >
          {open ? 'Show fewer' : `Show all ${conflicts.length}`}
          <ChevronDown className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
    </section>
  )
}

const VIOLATION_LABEL: Partial<Record<RosterViolation['code'], string>> = {
  leave: 'Approved leave',
  weekly_off: 'Weekly off',
  unavailable: 'Unavailable',
  employee_missing: 'Deleted employee',
  brand_missing: 'Deleted brand',
  brand_paused: 'Paused brand',
  process_missing: 'Process removed',
  process_inactive: 'Inactive process',
  not_mapped: 'Not mapped',
  not_operating: 'Closed day',
  holiday_closed: 'Closed on holiday',
  overlap: 'Overlapping shift',
  duplicate: 'Duplicate entry',
}

/**
 * Every validation error that blocks publishing, with the reason and a link
 * that opens the affected assignment.
 */
export function BlockingIssuesList({ violations, onOpen }: { violations: RosterViolation[]; onOpen: (employeeId: string, date: string) => void }) {
  return (
    <div className="space-y-3 text-sm">
      <p className="text-muted">
        Publishing is blocked until these entries are fixed. Open each one to reassign or remove it, or remove them all at once — the roster is
        re-validated after every change.
      </p>
      <ul className="max-h-72 space-y-1.5 overflow-y-auto" aria-label="Blocking issues">
        {violations.map((v) => (
          <li
            key={`${v.entry.employeeId}-${v.entry.date}-${v.code}`}
            className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50/60 px-3 py-2 text-xs dark:border-rose-900 dark:bg-rose-950/30"
          >
            <span className="min-w-0">
              <span className="font-semibold">{v.employee?.name ?? v.entry.employeeId}</span>
              <span className="text-muted"> · {formatShortDate(v.entry.date)} · </span>
              <span className="font-medium text-rose-700 dark:text-rose-300">{VIOLATION_LABEL[v.code] ?? 'Rule violation'}: </span>
              {v.message}
              {v.hint && <span className="block text-muted">Suggestion: {v.hint}</span>}
            </span>
            {v.employee && (
              <button type="button" className="btn btn-secondary h-7 shrink-0 px-2.5 text-xs" onClick={() => onOpen(v.entry.employeeId, v.entry.date)}>
                Open
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
