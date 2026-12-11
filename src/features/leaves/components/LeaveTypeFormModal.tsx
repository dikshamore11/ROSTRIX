import { LoaderCircle, Save, Tags } from 'lucide-react'
import { useState } from 'react'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { LEAVE_TYPE_COLORS } from '@/lib/leaves'
import { leaveTypeService, LeaveTypeValidationError } from '@/services/leaveTypeService'
import type { LeaveTypeConfig, LeaveTypeInput } from '@/types/domain'
import { cn } from '@/utils/cn'

export type LeaveTypeFormState = { mode: 'create' } | { mode: 'edit'; type: LeaveTypeConfig } | null

interface Values {
  name: string
  code: string
  description: string
  color: string
  paid: boolean
  backdateDays: string
  maxDaysPerRequest: string
  annualAllowance: string
  active: boolean
}

export function LeaveTypeFormModal({ state, onClose }: { state: LeaveTypeFormState; onClose: () => void }) {
  if (!state) return null
  return <TypeForm key={state.mode === 'edit' ? state.type.id : 'new'} state={state} onClose={onClose} />
}

function TypeForm({ state, onClose }: { state: NonNullable<LeaveTypeFormState>; onClose: () => void }) {
  const toast = useToast()
  const editing = state.mode === 'edit' ? state.type : null
  const [values, setValues] = useState<Values>(() =>
    editing
      ? {
          ...editing,
          backdateDays: String(editing.backdateDays),
          maxDaysPerRequest: editing.maxDaysPerRequest == null ? '' : String(editing.maxDaysPerRequest),
          annualAllowance: editing.annualAllowance == null ? '' : String(editing.annualAllowance),
        }
      : {
          name: '',
          code: '',
          description: '',
          color: leaveTypeService.nextColor(),
          paid: true,
          backdateDays: '0',
          maxDaysPerRequest: '',
          annualAllowance: '',
          active: true,
        },
  )
  const [errors, setErrors] = useState<Partial<Record<keyof LeaveTypeInput, string>>>({})
  const [busy, setBusy] = useState(false)

  const set = <K extends keyof Values>(k: K, v: Values[K]) => {
    setValues((p) => ({ ...p, [k]: v }))
    setErrors((e) => ({ ...e, [k]: undefined }))
  }
  const num = (v: string) => (v.trim() === '' ? null : Number(v))

  const save = () => {
    const local: typeof errors = {}
    if (!values.name.trim()) local.name = 'Name is required.'
    if (!values.code.trim()) local.code = 'Code is required.'
    for (const k of ['backdateDays', 'maxDaysPerRequest', 'annualAllowance'] as const) {
      if (values[k].trim() !== '' && !Number.isInteger(Number(values[k]))) local[k] = 'Use a whole number.'
    }
    if (Object.keys(local).length) return setErrors(local)
    const input: LeaveTypeInput = {
      name: values.name,
      code: values.code,
      description: values.description,
      color: values.color,
      paid: values.paid,
      backdateDays: num(values.backdateDays) ?? 0,
      maxDaysPerRequest: num(values.maxDaysPerRequest),
      annualAllowance: num(values.annualAllowance),
      active: values.active,
    }
    setBusy(true)
    try {
      const saved = editing ? leaveTypeService.update(editing.id, input) : leaveTypeService.create(input)
      toast({ title: editing ? 'Leave type updated' : 'Leave type created', description: `${saved.name} (${saved.code})`, tone: 'success' })
      onClose()
    } catch (err) {
      if (err instanceof LeaveTypeValidationError) setErrors({ [err.field]: err.message })
      else toast({ title: 'Could not save leave type', description: err instanceof Error ? err.message : 'Unexpected error', tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={editing ? `Edit ${editing.name}` : 'Add leave type'}
      description="Rules apply to new and edited requests. Existing decisions are not changed."
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
          <Tags className="size-5" />
        </span>
      }
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="leave-type-form" className="btn btn-primary" disabled={busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />} {editing ? 'Save changes' : 'Create type'}
          </button>
        </>
      }
    >
      <form
        id="leave-type-form"
        noValidate
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <Field label="Name" htmlFor="lt-name" required error={errors.name}>
          <input
            id="lt-name"
            className={cn('input', errors.name && 'input-invalid')}
            value={values.name}
            onChange={(e) => set('name', e.target.value)}
            placeholder="e.g. Bereavement Leave"
          />
        </Field>
        <Field label="Code" htmlFor="lt-code" required error={errors.code} hint="2–4 letters, unique.">
          <input
            id="lt-code"
            className={cn('input uppercase', errors.code && 'input-invalid')}
            value={values.code}
            maxLength={4}
            onChange={(e) => set('code', e.target.value.toUpperCase())}
            placeholder="BL"
          />
        </Field>
        <Field label="Description" htmlFor="lt-description" error={errors.description} className="sm:col-span-2">
          <textarea
            id="lt-description"
            rows={2}
            className="input min-h-16 py-2"
            value={values.description}
            onChange={(e) => set('description', e.target.value)}
          />
        </Field>
        <Field label="Back-dating allowed (days)" htmlFor="lt-backdate" error={errors.backdateDays} hint="0 = cannot start in the past.">
          <input
            id="lt-backdate"
            type="number"
            min={0}
            max={90}
            className={cn('input', errors.backdateDays && 'input-invalid')}
            value={values.backdateDays}
            onChange={(e) => set('backdateDays', e.target.value)}
          />
        </Field>
        <Field label="Max working days per request" htmlFor="lt-max" error={errors.maxDaysPerRequest} hint="Blank = no limit.">
          <input
            id="lt-max"
            type="number"
            min={1}
            max={60}
            className={cn('input', errors.maxDaysPerRequest && 'input-invalid')}
            value={values.maxDaysPerRequest}
            onChange={(e) => set('maxDaysPerRequest', e.target.value)}
          />
        </Field>
        <Field label="Annual allowance (days)" htmlFor="lt-allowance" error={errors.annualAllowance} hint="Blank = unlimited. Counts pending + approved.">
          <input
            id="lt-allowance"
            type="number"
            min={1}
            max={60}
            className={cn('input', errors.annualAllowance && 'input-invalid')}
            value={values.annualAllowance}
            onChange={(e) => set('annualAllowance', e.target.value)}
          />
        </Field>
        <Field label="Colour">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Leave type colour">
            {LEAVE_TYPE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={values.color === c}
                aria-label={c}
                onClick={() => set('color', c)}
                className={cn('size-7 rounded-full ring-offset-2 transition', values.color === c && 'ring-2 ring-brand-500')}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </Field>
        <div className="flex flex-col gap-2.5 sm:col-span-2 sm:flex-row sm:gap-6">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-brand-600" checked={values.paid} onChange={(e) => set('paid', e.target.checked)} /> Paid leave
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-brand-600" checked={values.active} onChange={(e) => set('active', e.target.checked)} /> Active
            (available for new requests)
          </label>
        </div>
      </form>
    </Modal>
  )
}
