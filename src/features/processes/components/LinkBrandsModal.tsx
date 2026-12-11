import { Building, Check, LoaderCircle, Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import { ScheduleEditor } from '@/features/brands/components/ScheduleEditor'
import { useBrands } from '@/hooks/useBrands'
import { describeSchedule } from '@/lib/brands'
import { MAX_PROCESS_STAFF } from '@/lib/processes'
import { AssignmentError, assignmentService } from '@/services/assignmentService'
import { findPod } from '@/services/catalogService'
import type { OperatingSchedule, Process } from '@/types/domain'
import { cn } from '@/utils/cn'

interface Props {
  process: Process
  open: boolean
  onClose: () => void
}

/** Adds the process to one or more brands with an initial operating rule. */
export function LinkBrandsModal({ open, ...rest }: Props) {
  if (!open) return null
  return <Content {...rest} />
}

function Content({ process, onClose }: Omit<Props, 'open'>) {
  const toast = useToast()
  const brands = useBrands()
  const candidates = brands.filter((b) => !b.processes.some((r) => r.processId === process.id))
  const [selected, setSelected] = useState<string[]>([])
  const [minStaff, setMinStaff] = useState(process.defaultMinStaff)
  const [own, setOwn] = useState(false)
  const [schedule, setSchedule] = useState<OperatingSchedule>({ days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'], holidayPolicy: 'closed' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    if (selected.length === 0) return setError('Select at least one brand.')
    if (own && schedule.days.length === 0) return setError('Select at least one operating day.')
    setSaving(true)
    try {
      await assignmentService.linkBrands(process.id, selected, { minStaff, schedule: own ? schedule : null })
      toast({ title: 'Brands assigned', description: `${process.name} now runs for ${selected.length} more brand${selected.length > 1 ? 's' : ''}. Assign employees next.`, tone: 'success' })
      onClose()
    } catch (err) {
      setError(err instanceof AssignmentError ? err.message : 'Could not assign brands.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={`Assign brands · ${process.name}`}
      description="Each brand gets its own copy of the rule below, which you can change per brand later."
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <Building className="size-5" />
        </span>
      }
      footer={
        <>
          {error ? (
            <p className="mr-auto self-center text-xs font-medium text-danger" role="alert">
              {error}
            </p>
          ) : (
            <p className="mr-auto self-center text-xs text-muted">{selected.length} selected</p>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving || candidates.length === 0}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />} Assign brands
          </button>
        </>
      }
    >
      {candidates.length === 0 ? (
        <p className="text-sm text-muted">Every brand already runs {process.name}.</p>
      ) : (
        <div className="space-y-5">
          <div>
            <p className="label">Brands</p>
            <ul className="grid max-h-60 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2" aria-label="Brands">
              {candidates.map((b) => {
                const on = selected.includes(b.id)
                return (
                  <li key={b.id}>
                    <label className={cn('flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 transition-colors', on ? 'border-brand-400 bg-brand-50' : 'border-border hover:bg-surface-muted/60')}>
                      <input
                        type="checkbox"
                        className="size-4 accent-brand-600"
                        checked={on}
                        onChange={() => {
                          setSelected((s) => (on ? s.filter((x) => x !== b.id) : [...s, b.id]))
                          setError(null)
                        }}
                      />
                      <BrandLogo brand={b} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{b.name}</span>
                        <span className="block truncate text-xs text-muted">
                          Pod {findPod(b.podId)?.name} · {describeSchedule(b.schedule)}
                        </span>
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </div>

          <div>
            <p className="label">Minimum staff per operating day</p>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-secondary size-9 px-0" onClick={() => setMinStaff((n) => Math.max(1, n - 1))} disabled={minStaff <= 1} aria-label="Decrease">
                <Minus className="size-4" />
              </button>
              <span className="w-10 text-center text-lg font-semibold tabular-nums">{minStaff}</span>
              <button type="button" className="btn btn-secondary size-9 px-0" onClick={() => setMinStaff((n) => Math.min(MAX_PROCESS_STAFF, n + 1))} disabled={minStaff >= MAX_PROCESS_STAFF} aria-label="Increase">
                <Plus className="size-4" />
              </button>
              <span className="text-xs text-muted">Process default: {process.defaultMinStaff}</span>
            </div>
          </div>

          <div>
            <p className="label">Operating calendar</p>
            <div role="radiogroup" aria-label="Calendar source" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {[
                { value: false, title: "Inherit each brand's calendar", text: 'Follows the brand’s own operating rule.' },
                { value: true, title: 'Set a calendar for this process', text: 'Applied to every selected brand.' },
              ].map((o) => (
                <label key={String(o.value)} className={cn('flex cursor-pointer items-start gap-2.5 rounded-xl border p-3', own === o.value ? 'border-brand-400 bg-brand-50' : 'border-border hover:bg-surface-muted/60')}>
                  <input type="radio" name="link-calendar" className="mt-0.5 accent-brand-600" checked={own === o.value} onChange={() => setOwn(o.value)} />
                  <span>
                    <span className="block text-sm font-medium">{o.title}</span>
                    <span className="block text-xs text-muted">{o.text}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
          {own && <ScheduleEditor idPrefix="link-schedule" value={schedule} onChange={setSchedule} invalid={schedule.days.length === 0} />}
        </div>
      )}
    </Modal>
  )
}
