import { CalendarCog, Clock, Sparkles, Target } from 'lucide-react'
import { Field } from '@/components/ui/Field'
import { Switch } from '@/components/ui/Switch'
import { HOLIDAY_POLICY } from '@/lib/brands'
import { SHIFT_IDS, SHIFTS } from '@/lib/workforce'
import { shiftLength, splitHours } from '@/services/settingsService'
import type { HolidayPolicy, Weekday } from '@/types/domain'
import { cn } from '@/utils/cn'
import { DayPicker, SettingsGroup, type SectionProps } from './shared'

export function RosterSection({ value, onChange, errors }: SectionProps<'roster'>) {
  const setShift = (id: (typeof SHIFT_IDS)[number], part: 0 | 1, time: string) => {
    const parts = splitHours(value.shiftHours[id])
    parts[part] = time
    onChange({ shiftHours: { ...value.shiftHours, [id]: `${parts[0]}–${parts[1]}` } })
  }

  return (
    <div className="space-y-5">
      <SettingsGroup icon={Target} title="Staffing rules" description="The coverage target drives brand health, alerts, analytics and the roster generator.">
        <Field label="Coverage target" htmlFor="roster-target" error={errors['roster.coverageTarget']} hint="Brands below this percentage are flagged as under target.">
          <div className="flex items-center gap-4">
            <input
              type="range"
              min={50}
              max={100}
              step={1}
              value={Number.isFinite(value.coverageTarget) ? value.coverageTarget : 95}
              onChange={(e) => onChange({ coverageTarget: Number(e.target.value) })}
              className="h-2 flex-1 cursor-pointer accent-brand-600"
              aria-label="Coverage target slider"
            />
            <div className="relative w-24">
              <input
                id="roster-target"
                type="number"
                min={50}
                max={100}
                className={cn('input pr-7 text-right tabular-nums', errors['roster.coverageTarget'] && 'input-invalid')}
                value={Number.isNaN(value.coverageTarget) ? '' : value.coverageTarget}
                onChange={(e) => onChange({ coverageTarget: e.target.value === '' ? Number.NaN : Number(e.target.value) })}
                aria-invalid={Boolean(errors['roster.coverageTarget']) || undefined}
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">%</span>
            </div>
          </div>
        </Field>
      </SettingsGroup>

      <SettingsGroup icon={Clock} title="Shift timings" description="Used on rosters, employee profiles, exports and the overlap check between consecutive days.">
        <div className="divide-y divide-border">
          {SHIFT_IDS.map((id) => {
            const [start, end] = splitHours(value.shiftHours[id])
            const error = errors[`roster.shift.${id}`]
            const overnight = start && end && end <= start
            return (
              <div key={id} className="grid items-start gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[9rem_1fr]">
                <div className="pt-2">
                  <p className="text-sm font-medium">{SHIFTS[id].label}</p>
                  <p className="text-xs text-muted">
                    {!error && start && end ? `${shiftLength(start, end).toFixed(1).replace(/\.0$/, '')} h${overnight ? ' · overnight' : ''}` : ' '}
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <input type="time" aria-label={`${SHIFTS[id].label} start`} className={cn('input w-32', error && 'input-invalid')} value={start} onChange={(e) => setShift(id, 0, e.target.value)} />
                    <span className="text-muted">–</span>
                    <input type="time" aria-label={`${SHIFTS[id].label} end`} className={cn('input w-32', error && 'input-invalid')} value={end} onChange={(e) => setShift(id, 1, e.target.value)} />
                  </div>
                  {error && (
                    <p role="alert" className="mt-1.5 text-xs font-medium text-danger">
                      {error}
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </SettingsGroup>

      <SettingsGroup icon={CalendarCog} title="Working days" description="Defaults pre-filled when you add new brands and employees (existing records are not changed).">
        <div className="space-y-5">
          <Field label="Brand operating days" error={errors['roster.workingDays']}>
            <DayPicker label="Brand operating days" value={value.workingDays} onChange={(d) => onChange({ workingDays: d as Weekday[] })} invalid={Boolean(errors['roster.workingDays'])} />
          </Field>
          <Field label="Public holidays">
            <div role="radiogroup" aria-label="Public holidays" className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(HOLIDAY_POLICY) as HolidayPolicy[]).map((p) => {
                const on = value.holidayPolicy === p
                return (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => onChange({ holidayPolicy: p })}
                    className={cn('rounded-xl border p-3 text-left transition-colors', on ? 'border-brand-400 bg-brand-50/70 ring-1 ring-brand-200' : 'border-border hover:border-brand-200')}
                  >
                    <span className="block text-sm font-medium">{HOLIDAY_POLICY[p].label}</span>
                    <span className="mt-0.5 block text-xs text-muted">{HOLIDAY_POLICY[p].description}</span>
                  </button>
                )
              })}
            </div>
          </Field>
          <Field label="Employee weekly off" error={errors['roster.defaultWeeklyOff']} hint="One or two days.">
            <DayPicker
              label="Employee weekly off"
              value={value.defaultWeeklyOff}
              onChange={(d) => onChange({ defaultWeeklyOff: d as Weekday[] })}
              invalid={Boolean(errors['roster.defaultWeeklyOff'])}
            />
          </Field>
        </div>
      </SettingsGroup>

      <SettingsGroup icon={Sparkles} title="Roster generator defaults" description="Options pre-selected each time you open the Intelligent Roster Generator.">
        <div className="divide-y divide-border">
          <Switch label="Keep manual assignments" description="Shifts set by hand stay fixed; the generator plans around them." checked={value.keepManual} onChange={(keepManual) => onChange({ keepManual })} />
          <Switch
            label="Allow cross-pod support"
            description="People mapped to another pod’s brand may be scheduled there, ranked below home-pod staff."
            checked={value.allowCrossPod}
            onChange={(allowCrossPod) => onChange({ allowCrossPod })}
          />
          <Switch
            label="Use spare capacity as buffer staff"
            description="After every minimum is met, free mapped people are added to the least-covered processes."
            checked={value.useSpareCapacity}
            onChange={(useSpareCapacity) => onChange({ useSpareCapacity })}
          />
        </div>
      </SettingsGroup>
    </div>
  )
}
