import { CalendarPlus, CalendarRange, LoaderCircle, PencilLine, Save } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Drawer } from '@/components/ui/Drawer'
import { Field } from '@/components/ui/Field'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/toast-context'
import { useBrands } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { useLeaves, useLeaveTypes } from '@/hooks/useLeaves'
import { usePods } from '@/hooks/usePods'
import { getLeaveImpact } from '@/services/leaveImpact'
import { leaveService, LeaveValidationError, type LeaveCheck } from '@/services/leaveService'
import type { LeaveRequest, LeaveRequestInput } from '@/types/domain'
import { cn } from '@/utils/cn'
import { addDays, daysBetween, formatShortDate, toIsoDate } from '@/utils/date'
import { LeaveImpactList } from './LeaveImpactList'

export type LeaveFormState = { mode: 'create'; prefill?: Partial<LeaveRequestInput> } | { mode: 'edit'; leave: LeaveRequest } | null

type Values = Required<Omit<LeaveRequestInput, 'notes'>> & { notes: string }
type FieldKey = keyof Values
type Errors = Partial<Record<FieldKey | 'form', string>>

interface Props {
  state: LeaveFormState
  onClose: () => void
  onSaved?: (leave: LeaveRequest, mode: 'create' | 'edit') => void
}

export function LeaveFormDrawer({ state, onClose, onSaved }: Props) {
  if (!state) return null
  return <LeaveForm key={state.mode === 'edit' ? state.leave.id : 'create'} state={state} onClose={onClose} onSaved={onSaved} />
}

const PLACEHOLDER_REASON = 'placeholder reason'

function LeaveForm({ state, onClose, onSaved }: Props & { state: NonNullable<LeaveFormState> }) {
  const toast = useToast()
  const employees = useEmployees()
  const pods = usePods()
  const brands = useBrands()
  const types = useLeaveTypes()
  const leaves = useLeaves()
  const editing = state.mode === 'edit' ? state.leave : null

  const [values, setValues] = useState<Values>(() => {
    if (editing)
      return {
        employeeId: editing.employeeId,
        typeId: editing.typeId,
        startDate: editing.startDate,
        endDate: editing.endDate,
        reason: editing.reason,
        notes: editing.notes ?? '',
      }
    const p = state.mode === 'create' ? state.prefill : undefined
    return {
      employeeId: p?.employeeId ?? '',
      typeId: p?.typeId ?? '',
      startDate: p?.startDate ?? '',
      endDate: p?.endDate ?? p?.startDate ?? '',
      reason: p?.reason ?? '',
      notes: p?.notes ?? '',
    }
  })
  const [touched, setTouched] = useState<Set<FieldKey>>(new Set())
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)

  const type = types.find((t) => t.id === values.typeId)
  const employee = employees.find((e) => e.id === values.employeeId)

  // Dates/type/employee are validated with the real service (overlaps, allowance, calendar);
  // reason/notes are checked locally so date feedback shows while the reason is still empty.
  const { errors, result } = useMemo(() => {
    const errs: Errors = {}
    if (!values.employeeId) errs.employeeId = 'Select an employee.'
    if (!values.typeId) errs.typeId = 'Select a leave type.'
    if (!values.startDate) errs.startDate = 'Choose a start date.'
    if (!values.endDate) errs.endDate = 'Choose an end date.'
    const reason = values.reason.trim()
    if (reason.length < 5) errs.reason = reason ? 'Give a bit more detail (at least 5 characters).' : 'A reason is required.'
    else if (reason.length > 240) errs.reason = 'Keep the reason under 240 characters.'
    if (values.notes.trim().length > 500) errs.notes = 'Keep notes under 500 characters.'

    let res: LeaveCheck | null = null
    if (!errs.employeeId && !errs.typeId && !errs.startDate && !errs.endDate) {
      try {
        res = leaveService.check({ ...values, reason: PLACEHOLDER_REASON, notes: '' }, editing?.id)
      } catch (err) {
        if (err instanceof LeaveValidationError) errs[err.field === 'reason' || err.field === 'notes' ? 'form' : err.field] = err.message
        else errs.form = err instanceof Error ? err.message : 'Invalid request.'
      }
    }
    return { errors: errs, result: res }
    // `leaves`/`employees`/`types` keep the check live when other requests or records change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, editing, leaves, employees, types])

  const impact = useMemo(
    () =>
      result
        ? getLeaveImpact({ employeeId: values.employeeId, startDate: values.startDate, endDate: values.endDate, status: 'pending' }, employees, brands)
        : [],
    [result, values.employeeId, values.startDate, values.endDate, employees, brands],
  )

  const show = (f: FieldKey) => (submitted || touched.has(f) ? errors[f] : undefined)
  // Date-rule errors (overlap, allowance…) are shown as soon as both dates are set.
  const dateError = (f: 'startDate' | 'endDate') => (submitted || (values.startDate && values.endDate) || touched.has(f) ? errors[f] : undefined)
  const touch = (f: FieldKey) => () => setTouched((t) => new Set(t).add(f))
  const set = <K extends FieldKey>(f: K, v: Values[K]) => setValues((prev) => ({ ...prev, [f]: v }))

  const setStart = (v: string) => setValues((prev) => ({ ...prev, startDate: v, endDate: !prev.endDate || prev.endDate < v ? v : prev.endDate }))

  const submit = () => {
    setSubmitted(true)
    const first = (['employeeId', 'typeId', 'startDate', 'endDate', 'reason', 'notes'] as FieldKey[]).find((k) => errors[k])
    if (first || errors.form) {
      if (first) document.getElementById(`leave-${first}`)?.focus()
      toast({ title: 'Please fix the highlighted fields', description: (first && errors[first]) || errors.form, tone: 'error' })
      return
    }
    setSaving(true)
    try {
      const input: LeaveRequestInput = { ...values, notes: values.notes.trim() || undefined }
      const saved = editing ? leaveService.update(editing.id, input) : leaveService.apply(input)
      toast({
        title: editing ? 'Leave request updated' : 'Leave request submitted',
        description: `${saved.id} · ${employee?.name} · ${type?.name} · ${saved.days} working day${saved.days === 1 ? '' : 's'} · awaiting approval.`,
        tone: 'success',
      })
      onSaved?.(saved, editing ? 'edit' : 'create')
      onClose()
    } catch (err) {
      toast({ title: 'Could not save request', description: err instanceof Error ? err.message : 'Unexpected error', tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const today = toIsoDate(new Date())
  const minStart = type ? toIsoDate(addDays(new Date(), -type.backdateDays)) : today
  const maxDate = toIsoDate(addDays(new Date(), 365))
  const selectable = employees.filter((e) => e.status !== 'inactive' || e.id === values.employeeId)
  const groups = [
    ...pods.map((p) => ({ label: `Pod ${p.name}`, list: selectable.filter((e) => e.podId === p.id) })),
    { label: 'No pod', list: selectable.filter((e) => !pods.some((p) => p.id === e.podId)) },
  ].filter((g) => g.list.length)
  const typeOptions = types.filter((t) => t.active || t.id === values.typeId)
  const year = values.startDate ? Number(values.startDate.slice(0, 4)) : new Date().getFullYear()
  const used = employee && type ? leaveService.usedInYear(employee.id, type.id, year, editing?.id) : 0
  const errorCount = submitted ? Object.values(errors).filter(Boolean).length : 0

  return (
    <Drawer
      open
      onClose={onClose}
      title={editing ? `Edit ${editing.id}` : 'Apply for leave'}
      description={
        editing
          ? 'Only pending requests can be edited. Changes keep the request pending.'
          : 'New requests are created as Pending and do not affect availability until approved.'
      }
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
          {editing ? <PencilLine className="size-5" /> : <CalendarPlus className="size-5" />}
        </span>
      }
      footer={
        <>
          {errorCount > 0 && (
            <p className="mr-auto text-xs font-medium text-danger" role="status">
              {errorCount} issue{errorCount > 1 ? 's' : ''} to fix
            </p>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="leave-form" className="btn btn-primary min-w-36" disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
            {editing ? 'Save changes' : 'Submit request'}
          </button>
        </>
      }
    >
      <form
        id="leave-form"
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Employee"
            htmlFor="leave-employeeId"
            required
            error={show('employeeId')}
            hint={editing ? 'The employee cannot be changed.' : employee ? `${employee.id} · ${employee.designation}` : 'Active and on-leave employees.'}
          >
            <Select
              id="leave-employeeId"
              value={values.employeeId}
              disabled={!!editing}
              invalid={!!show('employeeId')}
              onChange={(e) => set('employeeId', e.target.value)}
              onBlur={touch('employeeId')}
            >
              <option value="">Select employee…</option>
              {groups.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.list.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.id})
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
          <Field label="Leave type" htmlFor="leave-typeId" required error={show('typeId')} hint={type?.description}>
            <Select id="leave-typeId" value={values.typeId} invalid={!!show('typeId')} onChange={(e) => set('typeId', e.target.value)} onBlur={touch('typeId')}>
              <option value="">Select type…</option>
              {typeOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.code}){t.paid ? '' : ' · unpaid'}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Start date"
            htmlFor="leave-startDate"
            required
            error={dateError('startDate')}
            hint={
              type
                ? type.backdateDays
                  ? `Can be back-dated up to ${type.backdateDays} day${type.backdateDays === 1 ? '' : 's'}.`
                  : 'Cannot start in the past.'
                : undefined
            }
          >
            <input
              id="leave-startDate"
              type="date"
              className={cn('input', dateError('startDate') && 'input-invalid')}
              value={values.startDate}
              min={minStart}
              max={maxDate}
              onChange={(e) => setStart(e.target.value)}
              onBlur={touch('startDate')}
            />
          </Field>
          <Field
            label="End date"
            htmlFor="leave-endDate"
            required
            error={dateError('endDate')}
            hint={type?.maxDaysPerRequest ? `Up to ${type.maxDaysPerRequest} working days per request.` : undefined}
          >
            <input
              id="leave-endDate"
              type="date"
              className={cn('input', dateError('endDate') && 'input-invalid')}
              value={values.endDate}
              min={values.startDate || minStart}
              max={maxDate}
              onChange={(e) => set('endDate', e.target.value)}
              onBlur={touch('endDate')}
            />
          </Field>
        </div>

        {errors.form && (submitted || (values.startDate && values.endDate)) && (
          <p className="rounded-xl border border-danger/20 bg-danger/5 p-3 text-sm text-danger" role="alert">
            {errors.form}
          </p>
        )}

        <section className="rounded-xl border border-border bg-surface-muted/40 p-4" aria-live="polite">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <CalendarRange className="size-4 text-brand-600" aria-hidden="true" /> Working-day calculation
          </h3>
          {result ? (
            <>
              <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Working days" value={result.breakdown.days} strong />
                <Stat label="Calendar days" value={daysBetween(values.startDate, values.endDate)} />
                <Stat label="Weekly offs" value={result.breakdown.weeklyOffs.length} />
                <Stat label="Holidays" value={result.breakdown.holidays.length} />
              </dl>
              <p className="mt-3 text-xs text-muted">
                Based on {result.employee.name}’s calendar (weekly off:{' '}
                {result.employee.weeklyOff.map((d) => d[0].toUpperCase() + d.slice(1)).join(', ') || 'none'})
                {result.breakdown.holidays.length > 0 &&
                  ` · excludes ${result.breakdown.holidays.map((h) => `${h.name} (${formatShortDate(h.date)})`).join(', ')}`}
                .
              </p>
              {type && (
                <p className="mt-2 text-xs">
                  {type.annualAllowance == null ? (
                    <span className="text-muted">{type.name} has no annual limit.</span>
                  ) : (
                    <>
                      <span className="text-muted">
                        {year} {type.name.toLowerCase()} allowance:
                      </span>{' '}
                      <strong className="tabular-nums">
                        {used} used + {result.breakdown.days} requested of {type.annualAllowance}
                      </strong>{' '}
                      <span className="text-muted">· {result.remaining} left after this request</span>
                    </>
                  )}
                </p>
              )}
            </>
          ) : (
            <p className="mt-2 text-xs text-muted">Choose an employee, type and valid dates to see working days, allowance and staffing impact.</p>
          )}
        </section>

        {result && (
          <section>
            <h3 className="mb-2 text-sm font-semibold">Staffing impact if approved</h3>
            <LeaveImpactList impact={impact} simulated />
          </section>
        )}

        <Field label="Reason" htmlFor="leave-reason" required error={show('reason')} hint={`${values.reason.trim().length}/240`}>
          <textarea
            id="leave-reason"
            rows={2}
            className={cn('input min-h-18 py-2', show('reason') && 'input-invalid')}
            value={values.reason}
            onChange={(e) => set('reason', e.target.value)}
            onBlur={touch('reason')}
            placeholder="e.g. Family function out of town"
          />
        </Field>
        <Field label="Notes (optional)" htmlFor="leave-notes" error={show('notes')} hint="Handover details, contact while away, certificates…">
          <textarea
            id="leave-notes"
            rows={3}
            className={cn('input min-h-20 py-2', show('notes') && 'input-invalid')}
            value={values.notes}
            onChange={(e) => set('notes', e.target.value)}
            onBlur={touch('notes')}
          />
        </Field>
      </form>
    </Drawer>
  )
}

function Stat({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className={cn('text-lg font-semibold tabular-nums', strong && 'text-brand-700')}>{value}</dd>
    </div>
  )
}
