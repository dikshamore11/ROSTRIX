import { LoaderCircle, Minus, Plus, Save, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/toast-context'
import { useProcesses } from '@/hooks/useBrands'
import { describeSchedule } from '@/lib/brands'
import { brandService } from '@/services/brandService'
import { recommendedHeadcount } from '@/services/coverageService'
import type { Brand, OperatingSchedule } from '@/types/domain'
import { cn } from '@/utils/cn'
import { MAX_STAFF } from '../form/brandForm'
import { CustomProcessModal } from './CustomProcessModal'
import { ScheduleEditor } from './ScheduleEditor'

export type ProcessRuleTarget = { mode: 'add' } | { mode: 'edit'; processId: string } | null

interface Props {
  brand: Brand
  target: ProcessRuleTarget
  onClose: () => void
}

/** Adds a process to a brand, or edits its minimum staffing and calendar. */
export function ProcessRuleModal({ brand, target, onClose }: Props) {
  if (!target) return null
  return <Content key={target.mode === 'edit' ? target.processId : 'add'} brand={brand} target={target} onClose={onClose} />
}

function Content({ brand, target, onClose }: Props & { target: NonNullable<ProcessRuleTarget> }) {
  const toast = useToast()
  const processes = useProcesses()
  const existing = target.mode === 'edit' ? brand.processes.find((r) => r.processId === target.processId) : undefined
  const addable = processes.filter((p) => p.status === 'active' && !brand.processes.some((r) => r.processId === p.id))

  const [processId, setProcessId] = useState(existing?.processId ?? addable[0]?.id ?? '')
  const [minStaff, setMinStaff] = useState(existing?.minStaff ?? 1)
  const [ownSchedule, setOwnSchedule] = useState(!!existing?.schedule)
  const [schedule, setSchedule] = useState<OperatingSchedule>(() => {
    const s = existing?.schedule ?? brand.schedule
    return { days: [...s.days], holidayPolicy: s.holidayPolicy }
  })
  const [customOpen, setCustomOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const process = processes.find((p) => p.id === processId)
  const effective = ownSchedule ? schedule : brand.schedule
  const scheduleInvalid = ownSchedule && schedule.days.length === 0

  const save = async () => {
    if (!processId) return setError('Select a process.')
    if (scheduleInvalid) return setError('Select at least one operating day.')
    setSaving(true)
    try {
      await brandService.upsertProcessRule(brand.id, { processId, minStaff, schedule: ownSchedule ? schedule : null })
      toast({
        title: existing ? 'Operating rule updated' : 'Process added',
        description: `${process?.name} on ${brand.name}: min ${minStaff} on duty · ${describeSchedule(effective)}.`,
        tone: 'success',
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the rule.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Modal
        open
        size="lg"
        onClose={onClose}
        title={existing ? `Operating rule · ${process?.name ?? ''}` : `Add process to ${brand.name}`}
        description="Set the minimum employees on duty and when this process operates."
        icon={
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
            <SlidersHorizontal className="size-5" />
          </span>
        }
        footer={
          <>
            {error && (
              <p className="mr-auto self-center text-xs font-medium text-danger" role="alert">
                {error}
              </p>
            )}
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving || (!existing && !processId)}>
              {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
              {existing ? 'Save rule' : 'Add process'}
            </button>
          </>
        }
      >
        <div className="space-y-5">
          {!existing && (
            <Field label="Process" htmlFor="rule-process" required>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Select id="rule-process" value={processId} onChange={(e) => setProcessId(e.target.value)} wrapperClassName="flex-1" disabled={addable.length === 0}>
                  {addable.length === 0 && <option value="">All processes already added</option>}
                  {addable.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.shortName}){p.custom ? ' · custom' : ''}
                    </option>
                  ))}
                </Select>
                <button type="button" className="btn btn-secondary h-10" onClick={() => setCustomOpen(true)}>
                  <Plus className="size-4" /> Custom process
                </button>
              </div>
            </Field>
          )}

          <Field label="Minimum staff on duty" hint={`Recommended headcount for this calendar: ${recommendedHeadcount(minStaff, effective.days.length)} (assumes 6-day working weeks).`}>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-secondary size-10 px-0" onClick={() => setMinStaff((n) => Math.max(1, n - 1))} disabled={minStaff <= 1} aria-label="Decrease">
                <Minus className="size-4" />
              </button>
              <span className="w-12 text-center text-xl font-semibold tabular-nums" aria-live="polite">
                {minStaff}
              </span>
              <button type="button" className="btn btn-secondary size-10 px-0" onClick={() => setMinStaff((n) => Math.min(MAX_STAFF, n + 1))} disabled={minStaff >= MAX_STAFF} aria-label="Increase">
                <Plus className="size-4" />
              </button>
              <span className="text-sm text-muted">employee{minStaff === 1 ? '' : 's'} per operating day</span>
            </div>
          </Field>

          <div>
            <p className="label">Operating calendar</p>
            <div role="radiogroup" aria-label="Calendar source" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {[
                { own: false, title: 'Inherit brand calendar', text: describeSchedule(brand.schedule) },
                { own: true, title: 'Process-specific calendar', text: 'E.g. ACC runs Mon–Sat while CS runs 365 days.' },
              ].map((o) => (
                <label
                  key={String(o.own)}
                  className={cn('flex cursor-pointer items-start gap-2.5 rounded-xl border p-3', ownSchedule === o.own ? 'border-brand-400 bg-brand-50' : 'border-border hover:bg-surface-muted/60')}
                >
                  <input type="radio" name="rule-calendar" className="mt-0.5 accent-brand-600" checked={ownSchedule === o.own} onChange={() => setOwnSchedule(o.own)} />
                  <span>
                    <span className="block text-sm font-medium">{o.title}</span>
                    <span className="block text-xs text-muted">{o.text}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          {ownSchedule && <ScheduleEditor idPrefix="rule-schedule" value={schedule} onChange={setSchedule} invalid={scheduleInvalid} />}
        </div>
      </Modal>

      <CustomProcessModal open={customOpen} onClose={() => setCustomOpen(false)} onCreated={(p) => setProcessId(p.id)} />
    </>
  )
}
