import { CalendarDays, CalendarOff, CalendarRange, Settings2, type LucideIcon } from 'lucide-react'
import { HOLIDAY_POLICY, matchPreset, OPERATING_PRESETS, type OperatingPresetId } from '@/lib/brands'
import { WEEKDAYS } from '@/lib/workforce'
import type { HolidayPolicy, OperatingSchedule, Weekday } from '@/types/domain'
import { cn } from '@/utils/cn'

const PRESET_ICON: Record<OperatingPresetId, LucideIcon> = {
  all_year: CalendarDays,
  except_holidays: CalendarRange,
  sundays_holidays_off: CalendarOff,
}

interface Props {
  value: OperatingSchedule
  onChange: (next: OperatingSchedule) => void
  idPrefix: string
  invalid?: boolean
}

/**
 * Operating calendar (weekdays) + public holiday policy, with one-click
 * presets for the three standard operating rules.
 */
export function ScheduleEditor({ value, onChange, idPrefix, invalid }: Props) {
  const preset = matchPreset(value)

  const toggleDay = (day: Weekday) =>
    onChange({ ...value, days: value.days.includes(day) ? value.days.filter((d) => d !== day) : [...value.days, day] })

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Operating rule" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {OPERATING_PRESETS.map((p) => {
          const Icon = PRESET_ICON[p.id]
          const active = preset?.id === p.id
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange({ days: [...p.schedule.days], holidayPolicy: p.schedule.holidayPolicy })}
              className={cn(
                'flex items-start gap-3 rounded-xl border p-3 text-left transition-all',
                active ? 'border-brand-400 bg-brand-50 ring-2 ring-brand-500/10' : 'border-border hover:border-brand-200 hover:bg-surface-muted/60',
              )}
            >
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', active ? 'bg-brand-600 text-white' : 'bg-surface-muted text-muted')}>
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{p.label}</span>
                <span className="block text-xs text-muted">{p.description}</span>
              </span>
            </button>
          )
        })}
        <div
          role="radio"
          aria-checked={!preset}
          aria-disabled="true"
          className={cn('flex items-start gap-3 rounded-xl border p-3', !preset ? 'border-brand-400 bg-brand-50 ring-2 ring-brand-500/10' : 'border-dashed border-border')}
        >
          <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', !preset ? 'bg-brand-600 text-white' : 'bg-surface-muted text-muted')}>
            <Settings2 className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold">Custom</span>
            <span className="block text-xs text-muted">Pick operating days and holiday policy below.</span>
          </span>
        </div>
      </div>

      <div>
        <p className="label" id={`${idPrefix}-days-label`}>
          Operating days
        </p>
        <div id={`${idPrefix}-days`} tabIndex={-1} role="group" aria-labelledby={`${idPrefix}-days-label`} className="flex flex-wrap gap-1.5">
          {WEEKDAYS.map((d) => {
            const on = value.days.includes(d.id)
            return (
              <button
                key={d.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                aria-label={d.label}
                onClick={() => toggleDay(d.id)}
                className={cn(
                  'h-10 w-12 rounded-lg border text-sm font-semibold transition-all',
                  on
                    ? 'border-brand-600 bg-brand-600 text-white shadow-sm shadow-brand-600/20'
                    : cn('bg-surface text-muted hover:border-brand-200 hover:text-foreground', invalid ? 'border-danger/50' : 'border-border'),
                )}
              >
                {d.short}
              </button>
            )
          })}
        </div>
        {invalid && <p className="mt-1.5 text-xs font-medium text-danger">Select at least one operating day.</p>}
      </div>

      <div>
        <p className="label">Public holiday policy</p>
        <div role="radiogroup" aria-label="Public holiday policy" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(Object.keys(HOLIDAY_POLICY) as HolidayPolicy[]).map((policy) => {
            const active = value.holidayPolicy === policy
            return (
              <label
                key={policy}
                className={cn(
                  'flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors',
                  active ? 'border-brand-400 bg-brand-50' : 'border-border hover:bg-surface-muted/60',
                )}
              >
                <input
                  type="radio"
                  name={`${idPrefix}-holiday`}
                  checked={active}
                  onChange={() => onChange({ ...value, holidayPolicy: policy })}
                  className="mt-0.5 accent-brand-600"
                />
                <span>
                  <span className="block text-sm font-medium">{HOLIDAY_POLICY[policy].label}</span>
                  <span className="block text-xs text-muted">{HOLIDAY_POLICY[policy].description}</span>
                </span>
              </label>
            )
          })}
        </div>
      </div>
    </div>
  )
}
