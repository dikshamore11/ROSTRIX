/**
 * Roster data integrity checks.
 *
 * Saved rosters and drafts come from localStorage, which can be edited by
 * hand, written by an older release or left half-written by another tab. The
 * audit finds entries the rest of the app assumes can never exist and the
 * repair drops them, so one bad record can't break the roster page, coverage
 * or the generator:
 *   • duplicates     — more than one entry for the same employee and day (the
 *                      most recently updated one is kept)
 *   • outside_month  — an entry dated outside the month it is stored under
 *   • invalid_date   — not a real yyyy-mm-dd calendar date
 *   • invalid_kind   — not shift / weekly_off / holiday
 *   • incomplete_shift — a shift without a brand or process
 *   • unknown_shift  — a shift id that doesn't exist
 */
import { entryKey } from '@/lib/roster'
import { SHIFT_IDS } from '@/lib/workforce'
import type { RosterEntry } from '@/types/domain'

export type IntegrityProblem = 'duplicate' | 'outside_month' | 'invalid_date' | 'invalid_kind' | 'incomplete_shift' | 'unknown_shift'

export interface IntegrityIssue {
  problem: IntegrityProblem
  employeeId: string
  date: string
}

export interface IntegrityReport {
  entries: RosterEntry[]
  issues: IntegrityIssue[]
}

const KINDS = new Set(['shift', 'weekly_off', 'holiday'])
const SHIFTS = new Set<string>(SHIFT_IDS)
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export function isRealIsoDate(value: string): boolean {
  const m = ISO_RE.exec(value)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(y, mo - 1, d)
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d
}

function entryProblem(month: string, e: RosterEntry): IntegrityProblem | null {
  if (typeof e.date !== 'string' || !isRealIsoDate(e.date)) return 'invalid_date'
  if (!e.date.startsWith(`${month}-`)) return 'outside_month'
  if (!KINDS.has(e.kind)) return 'invalid_kind'
  if (e.kind === 'shift') {
    if (!e.brandId || !e.processId) return 'incomplete_shift'
    if (e.shift !== undefined && !SHIFTS.has(e.shift)) return 'unknown_shift'
  }
  return null
}

/** Checks one month's entries and returns the repaired list (sorted, one per employee/day). */
export function auditMonthEntries(month: string, entries: RosterEntry[]): IntegrityReport {
  const issues: IntegrityIssue[] = []
  const kept = new Map<string, RosterEntry>()
  for (const e of entries) {
    if (!e || typeof e.employeeId !== 'string') continue
    const problem = entryProblem(month, e)
    if (problem) {
      issues.push({ problem, employeeId: e.employeeId, date: String(e.date) })
      continue
    }
    const key = entryKey(e.employeeId, e.date)
    const prev = kept.get(key)
    if (prev) {
      issues.push({ problem: 'duplicate', employeeId: e.employeeId, date: e.date })
      if ((prev.updatedAt ?? '') > (e.updatedAt ?? '')) continue
    }
    kept.set(key, e)
  }
  const repaired = [...kept.values()].sort((a, b) => a.employeeId.localeCompare(b.employeeId) || a.date.localeCompare(b.date))
  return { entries: repaired, issues }
}

/**
 * Store `upgrade` hook: repairs every month of a `Record<month, { entries }>`
 * store. Returns the same object when nothing needed fixing.
 */
export function repairMonthRecords<T extends { entries: RosterEntry[] }>(storeName: string, records: Record<string, T>): Record<string, T> {
  let changed = false
  const next: Record<string, T> = {}
  for (const [month, record] of Object.entries(records)) {
    const { entries, issues } = auditMonthEntries(month, record.entries)
    if (issues.length) {
      changed = true
      const counts = issues.reduce<Record<string, number>>((acc, i) => ((acc[i.problem] = (acc[i.problem] ?? 0) + 1), acc), {})
      console.warn(`[rostrix] ${storeName} ${month}: repaired roster data`, counts)
      next[month] = { ...record, entries }
    } else {
      next[month] = record
    }
  }
  return changed ? next : records
}
