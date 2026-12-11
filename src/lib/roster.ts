/** Roster vocabularies and month helpers (pure). */
import type { BadgeTone } from '@/components/ui/Badge'
import { toIsoDate } from '@/utils/date'

/** yyyy-mm */
export const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/

export function parseMonthKey(key: string): { year: number; month: number } {
  const [y, m] = key.split('-').map(Number)
  return { year: y, month: m - 1 }
}

export const monthKeyOf = (year: number, month: number) => {
  const d = new Date(year, month, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export const shiftMonthKey = (key: string, delta: number) => {
  const { year, month } = parseMonthKey(key)
  return monthKeyOf(year, month + delta)
}

export const currentMonthKey = () => {
  const d = new Date()
  return monthKeyOf(d.getFullYear(), d.getMonth())
}

/** Every ISO date of the month. */
export function monthDates(key: string): string[] {
  const { year, month } = parseMonthKey(key)
  const days = new Date(year, month + 1, 0).getDate()
  return Array.from({ length: days }, (_, i) => toIsoDate(new Date(year, month, i + 1)))
}

export const entryKey = (employeeId: string, date: string) => `${employeeId}|${date}`

/** What a roster cell shows once availability and the plan are combined. */
export type CellKind = 'shift' | 'unassigned' | 'weekly_off' | 'marked_off' | 'marked_holiday' | 'leave' | 'public_holiday' | 'inactive' | 'not_joined'

export const CELL_META: Record<CellKind, { label: string; code: string; tone: BadgeTone; description: string }> = {
  shift: { label: 'Assigned shift', code: '', tone: 'brand', description: 'Scheduled on a brand process.' },
  unassigned: { label: 'Unassigned', code: '·', tone: 'neutral', description: 'Available, but no brand or process assigned yet.' },
  weekly_off: { label: 'Weekly off', code: 'WO', tone: 'neutral', description: "The employee's regular weekly off." },
  marked_off: { label: 'Weekly off (rostered)', code: 'WO', tone: 'neutral', description: 'Extra weekly off given by the manager.' },
  marked_holiday: { label: 'Holiday (rostered)', code: 'H', tone: 'info', description: 'Day marked as a holiday for this employee.' },
  leave: { label: 'Approved leave', code: 'L', tone: 'warning', description: 'Approved leave — cannot be scheduled.' },
  public_holiday: { label: 'Public holiday', code: 'PH', tone: 'danger', description: 'Public holiday — only holiday-duty processes can be scheduled.' },
  inactive: { label: 'Inactive', code: '—', tone: 'neutral', description: 'Inactive employee — not schedulable.' },
  not_joined: { label: 'Not joined', code: '—', tone: 'neutral', description: 'Before the joining date.' },
}

/** Short code for a brand name, e.g. "Lumora" → "LUM". */
export const brandCode = (name: string) => {
  const words = name.trim().split(/\s+/)
  return (words.length > 1 ? words.map((w) => w[0]).join('') : name).slice(0, 3).toUpperCase()
}
