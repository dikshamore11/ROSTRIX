import { CalendarCheck2, ChevronLeft, ChevronRight, CircleDot, ClipboardList, Copy, RotateCcw } from 'lucide-react'
import { Select } from '@/components/ui/Select'
import { currentMonthKey, monthKeyOf, parseMonthKey, shiftMonthKey } from '@/lib/roster'
import type { RosterMonth } from '@/types/domain'
import { formatRelativeTime } from '@/utils/date'

interface Props {
  month: string
  record?: RosterMonth
  changeCount: number
  onMonth: (month: string) => void
  onDailySummary: () => void
  onCopy: () => void
  onReset: () => void
}

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString('en-IN', { month: 'long' }))

/** Month / year selection plus the month-level roster actions. */
export function MonthNavigator({ month, record, changeCount, onMonth, onDailySummary, onCopy, onReset }: Props) {
  const { year, month: m } = parseMonthKey(month)
  const thisYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => thisYear - 2 + i)
  if (!years.includes(year)) years.push(year)
  const isCurrent = month === currentMonthKey()

  return (
    <div className="flex flex-col gap-3 border-b border-border p-4 2xl:flex-row 2xl:items-center 2xl:justify-between print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-secondary size-11 shrink-0 px-0 sm:size-9"
          onClick={() => onMonth(shiftMonthKey(month, -1))}
          aria-label="Previous month"
        >
          <ChevronLeft className="size-4" />
        </button>
        <Select
          value={String(m)}
          onChange={(e) => onMonth(monthKeyOf(year, Number(e.target.value)))}
          aria-label="Month"
          className="h-11 font-medium sm:h-9 sm:w-36"
          wrapperClassName="min-w-0 flex-1 sm:flex-none"
        >
          {MONTHS.map((label, i) => (
            <option key={label} value={i}>
              {label}
            </option>
          ))}
        </Select>
        <Select
          value={String(year)}
          onChange={(e) => onMonth(monthKeyOf(Number(e.target.value), m))}
          aria-label="Year"
          className="h-11 w-24 font-medium sm:h-9"
        >
          {years
            .sort((a, b) => a - b)
            .map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
        </Select>
        <button
          type="button"
          className="btn btn-secondary size-11 shrink-0 px-0 sm:size-9"
          onClick={() => onMonth(shiftMonthKey(month, 1))}
          aria-label="Next month"
        >
          <ChevronRight className="size-4" />
        </button>
        <button type="button" className="btn btn-ghost h-11 sm:h-9" onClick={() => onMonth(currentMonthKey())} disabled={isCurrent}>
          <CalendarCheck2 className="size-4" />
          Current month
        </button>
        <span className="inline-flex w-full items-center gap-1.5 text-xs text-muted sm:ml-1 sm:w-auto">
          {changeCount > 0 ? (
            <>
              <CircleDot className="size-3.5 text-amber-500" aria-hidden="true" />
              <span className="font-medium text-amber-700">
                {changeCount} unsaved change{changeCount === 1 ? '' : 's'}
              </span>
            </>
          ) : record ? (
            <>
              <CircleDot className="size-3.5 text-emerald-500" aria-hidden="true" />
              Saved {formatRelativeTime(record.savedAt).toLowerCase()} · rev {record.revision}
            </>
          ) : (
            <>
              <CircleDot className="size-3.5 text-slate-400" aria-hidden="true" />
              No roster saved for this month
            </>
          )}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <button
          type="button"
          className="btn btn-secondary h-auto min-h-11 flex-col gap-1 px-2 py-1.5 text-xs whitespace-normal sm:h-9 sm:min-h-0 sm:flex-row sm:gap-2 sm:px-4 sm:text-sm"
          onClick={onDailySummary}
        >
          <ClipboardList className="size-4" />
          Daily summary
        </button>
        <button
          type="button"
          className="btn btn-secondary h-auto min-h-11 flex-col gap-1 px-2 py-1.5 text-xs whitespace-normal sm:h-9 sm:min-h-0 sm:flex-row sm:gap-2 sm:px-4 sm:text-sm"
          onClick={onCopy}
        >
          <Copy className="size-4" />
          Copy previous month
        </button>
        <button
          type="button"
          className="btn btn-secondary h-auto min-h-11 flex-col gap-1 px-2 py-1.5 text-xs whitespace-normal sm:h-9 sm:min-h-0 sm:flex-row sm:gap-2 sm:px-4 sm:text-sm"
          onClick={onReset}
          disabled={changeCount === 0}
        >
          <RotateCcw className="size-4" />
          Reset changes
        </button>
      </div>
    </div>
  )
}
