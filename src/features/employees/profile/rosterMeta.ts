import type { RosterDayStatus } from '@/types/domain'

/** Visual language for roster day states (calendar cells, legends, strips). */
export const ROSTER_STATUS: Record<RosterDayStatus, { label: string; cell: string; dot: string }> = {
  working: { label: 'Scheduled', cell: 'bg-brand-50 text-brand-800 ring-brand-100', dot: 'bg-brand-500' },
  absent: { label: 'Absent', cell: 'bg-rose-50 text-rose-700 ring-rose-100', dot: 'bg-rose-500' },
  weekly_off: { label: 'Weekly off', cell: 'bg-sky-50 text-sky-700 ring-sky-100', dot: 'bg-sky-400' },
  leave: { label: 'Leave', cell: 'bg-amber-50 text-amber-800 ring-amber-100', dot: 'bg-amber-400' },
  holiday: { label: 'Holiday', cell: 'bg-violet-50 text-violet-700 ring-violet-100', dot: 'bg-violet-400' },
  inactive: { label: 'Inactive', cell: 'bg-slate-50 text-slate-400 ring-slate-100', dot: 'bg-slate-300' },
  not_joined: { label: 'Before joining', cell: 'bg-transparent text-slate-300 ring-transparent', dot: 'bg-slate-200' },
}
