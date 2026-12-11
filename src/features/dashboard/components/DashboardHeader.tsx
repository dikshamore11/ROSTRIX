import { CalendarDays, ChevronDown, Download, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useSettings } from '@/hooks/useSettings'
import { formatLongDate, getGreeting, getMonthOptions } from '@/utils/date'

interface DashboardHeaderProps {
  month: string
  onMonthChange: (month: string) => void
  onGenerateRoster: () => void
  onExportReport: () => void
}

export function DashboardHeader({ month, onMonthChange, onGenerateRoster, onExportReport }: DashboardHeaderProps) {
  const today = new Date()
  const profileName = useSettings().profile.name
  const [monthOptions] = useState(getMonthOptions)

  return (
    <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
      <div className="min-w-0">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted shadow-card">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-success" />
          </span>
          <time dateTime={today.toISOString()}>{formatLongDate(today)}</time>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
          {getGreeting(today)}, <span className="bg-linear-to-r from-brand-600 to-violet-600 bg-clip-text text-transparent">{profileName}</span>
        </h1>
        <p className="mt-1.5 text-sm text-muted">Here&apos;s what&apos;s happening across your workforce today.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <label className="relative">
          <span className="sr-only">Roster month</span>
          <CalendarDays className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-brand-600" aria-hidden="true" />
          <select
            value={month}
            onChange={(e) => onMonthChange(e.target.value)}
            className="input h-10 cursor-pointer appearance-none rounded-xl pr-9 pl-9 font-medium shadow-card"
          >
            {monthOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        </label>
        <button type="button" onClick={onExportReport} className="btn btn-secondary h-10 rounded-xl shadow-card">
          <Download className="size-4" aria-hidden="true" />
          Export Report
        </button>
        <button
          type="button"
          onClick={onGenerateRoster}
          className="btn btn-primary h-10 rounded-xl bg-linear-to-r from-brand-600 to-violet-600 shadow-md shadow-brand-600/25 hover:from-brand-700 hover:to-violet-700"
        >
          <Sparkles className="size-4" aria-hidden="true" />
          Generate Roster
        </button>
      </div>
    </div>
  )
}
