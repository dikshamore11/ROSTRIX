import { Briefcase, LoaderCircle, Save, UserPlus, UserRound, Workflow, CalendarOff } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Drawer } from '@/components/ui/Drawer'
import { Field } from '@/components/ui/Field'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/toast-context'
import { useEmployees } from '@/hooks/useEmployees'
import { DESIGNATIONS, EMPLOYMENT_STATUS, EMPLOYMENT_STATUSES, SHIFT_IDS, SHIFTS, WEEKDAYS, EMAIL_DOMAIN } from '@/lib/workforce'
import { useProcesses } from '@/hooks/useBrands'
import { withAssignedSkills } from '@/lib/assignments'
import { findBrand, findPod, getPods, resolvePodLead } from '@/services/catalogService'
import { EmployeeValidationError, employeeService } from '@/services/employeeService'
import type { BrandAssignment, Employee, Weekday } from '@/types/domain'
import { cn } from '@/utils/cn'
import { emptyFormValues, formValuesFrom, toEmployeeInput, validateEmployee, type EmployeeFormValues, type FormErrors } from './employeeForm'
import { AssignmentEditor } from './AssignmentEditor'
import { ToggleChips } from './ToggleChips'

interface Props {
  /** `null` = closed; `{ mode: 'create' }` or `{ mode: 'edit', employee }`. */
  state: { mode: 'create' } | { mode: 'edit'; employee: Employee } | null
  onClose: () => void
  onSaved?: (employee: Employee, mode: 'create' | 'edit') => void
}

export function EmployeeFormDrawer({ state, onClose, onSaved }: Props) {
  if (!state) return null
  // Keyed so the form state resets whenever a different employee / mode opens.
  return <EmployeeForm key={state.mode === 'edit' ? state.employee.id : 'create'} state={state} onClose={onClose} onSaved={onSaved} />
}

function EmployeeForm({ state, onClose, onSaved }: Props & { state: NonNullable<Props['state']> }) {
  const toast = useToast()
  const employees = useEmployees()
  const processes = useProcesses()
  const editing = state.mode === 'edit' ? state.employee : null

  const [values, setValues] = useState<EmployeeFormValues>(() => (editing ? formValuesFrom(editing) : emptyFormValues(employeeService.nextId())))
  const [touched, setTouched] = useState<Set<keyof EmployeeFormValues>>(new Set())
  const [submitted, setSubmitted] = useState(false)
  const [serverErrors, setServerErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)

  const podLeads = useMemo(() => employees.filter((e) => e.designation === 'Pod Lead' && e.status !== 'inactive' && e.id !== editing?.id), [employees, editing])
  const podHasLead = podLeads.some((l) => l.podId === values.podId)

  const errors = useMemo(
    () => ({
      ...validateEmployee(values, {
        isIdTaken: (id) => employeeService.isIdTaken(id, editing?.id),
        isEmailTaken: (email) => employeeService.isEmailTaken(email, editing?.id),
        podHasLead,
        brandName: (id) => findBrand(id)?.name ?? id,
      }),
      ...Object.fromEntries(Object.entries(serverErrors).filter(([, msg]) => msg)),
    }) as FormErrors,
    [values, editing, podHasLead, serverErrors],
  )

  const errorFor = (field: keyof EmployeeFormValues) => (submitted || touched.has(field) ? errors[field] : undefined)
  const touch = (field: keyof EmployeeFormValues) => () => setTouched((t) => new Set(t).add(field))

  function set<K extends keyof EmployeeFormValues>(field: K, value: EmployeeFormValues[K]) {
    setValues((v) => ({ ...v, [field]: value }))
    setServerErrors((e) => ({ ...e, [field]: undefined }))
  }

  const changePod = (podId: string) => {
    setValues((v) => {
      const keepLead = podLeads.some((l) => l.id === v.podLeadId && l.podId === podId)
      return { ...v, podId, podLeadId: keepLead ? v.podLeadId : (resolvePodLead(podId, podLeads)?.id ?? '') }
    })
  }

  const suggestEmail = () => {
    if (values.email || !values.name.trim()) return
    const local = values.name.trim().toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/).join('.')
    if (local) set('email', `${local}@${EMAIL_DOMAIN}`)
  }

  const submit = async () => {
    setSubmitted(true)
    const firstError = (Object.keys(errors) as Array<keyof EmployeeFormValues>).find((k) => errors[k])
    if (firstError) {
      document.getElementById(`emp-${firstError}`)?.focus()
      toast({ title: 'Please fix the highlighted fields', description: errors[firstError], tone: 'error' })
      return
    }
    setSaving(true)
    try {
      const input = toEmployeeInput(values)
      const saved = editing ? await employeeService.update(editing.id, input) : await employeeService.create(input)
      toast({
        title: editing ? 'Employee updated' : 'Employee added',
        description: `${saved.name} (${saved.id}) ${editing ? 'has been updated' : 'was added to Pod ' + (findPod(saved.podId)?.name ?? '')}.`,
        tone: 'success',
      })
      onSaved?.(saved, editing ? 'edit' : 'create')
      onClose()
    } catch (err) {
      if (err instanceof EmployeeValidationError) {
        setServerErrors({ [err.field]: err.message })
        document.getElementById(`emp-${err.field}`)?.focus()
      } else {
        toast({ title: 'Could not save employee', description: err instanceof Error ? err.message : 'Unexpected error', tone: 'error' })
      }
    } finally {
      setSaving(false)
    }
  }

  const toggleWeeklyOff = (day: Weekday) => {
    // Functional update so rapid consecutive toggles never read stale state.
    setValues((v) => ({ ...v, weeklyOff: v.weeklyOff.includes(day) ? v.weeklyOff.filter((d) => d !== day) : [...v.weeklyOff, day] }))
    setTouched((t) => new Set(t).add('weeklyOff'))
  }

  const setAssignments = (assignments: BrandAssignment[]) => {
    // Assigned processes are always part of the trained skill set.
    setValues((v) => ({ ...v, assignments, processIds: withAssignedSkills(v.processIds, assignments) }))
    setTouched((t) => new Set(t).add('assignments'))
  }
  const assignedProcessIds = new Set(values.assignments.flatMap((a) => a.processIds))

  const errorCount = submitted ? Object.values(errors).filter(Boolean).length : 0

  return (
    <Drawer
      open
      onClose={onClose}
      title={editing ? `Edit ${editing.name}` : 'Add employee'}
      description={editing ? `${editing.id} · Update details, assignments and availability.` : 'Create a new employee profile and assign them to a pod.'}
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand-500 to-violet-600 text-white">
          {editing ? <UserRound className="size-5" /> : <UserPlus className="size-5" />}
        </span>
      }
      footer={
        <>
          {errorCount > 0 && (
            <p className="mr-auto text-xs font-medium text-danger" role="status">
              {errorCount} field{errorCount > 1 ? 's' : ''} need{errorCount === 1 ? 's' : ''} attention
            </p>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="employee-form" className="btn btn-primary min-w-36" disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
            {editing ? 'Save changes' : 'Add employee'}
          </button>
        </>
      }
    >
      <form
        id="employee-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
        className="space-y-7"
      >
        {/* Personal information */}
        <Section icon={UserRound} title="Personal information">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="emp-name" required error={errorFor('name')} className="sm:col-span-2">
              <input id="emp-name" className={cn('input', errorFor('name') && 'input-invalid')} value={values.name} onChange={(e) => set('name', e.target.value)} onBlur={() => { touch('name')(); suggestEmail() }} placeholder="e.g. Ritika Sharma" autoComplete="off" aria-invalid={!!errorFor('name')} />
            </Field>
            <Field label="Employee ID" htmlFor="emp-id" required error={errorFor('id')} hint={editing ? 'Employee IDs cannot be changed.' : 'Auto-suggested; must be unique.'}>
              <input id="emp-id" className={cn('input font-mono uppercase', errorFor('id') && 'input-invalid', editing && 'bg-surface-muted text-muted')} value={values.id} onChange={(e) => set('id', e.target.value.toUpperCase())} onBlur={touch('id')} readOnly={!!editing} aria-invalid={!!errorFor('id')} />
            </Field>
            <Field label="Location" htmlFor="emp-location" hint="City or Remote">
              <input id="emp-location" className="input" value={values.location} onChange={(e) => set('location', e.target.value)} placeholder="e.g. Pune" />
            </Field>
            <Field label="Email" htmlFor="emp-email" required error={errorFor('email')}>
              <input id="emp-email" type="email" className={cn('input', errorFor('email') && 'input-invalid')} value={values.email} onChange={(e) => set('email', e.target.value)} onBlur={touch('email')} placeholder={`name@${EMAIL_DOMAIN}`} aria-invalid={!!errorFor('email')} />
            </Field>
            <Field label="Phone" htmlFor="emp-phone" required error={errorFor('phone')}>
              <input id="emp-phone" type="tel" className={cn('input', errorFor('phone') && 'input-invalid')} value={values.phone} onChange={(e) => set('phone', e.target.value)} onBlur={touch('phone')} placeholder="+91 98123 45678" aria-invalid={!!errorFor('phone')} />
            </Field>
          </div>
        </Section>

        {/* Role & team */}
        <Section icon={Briefcase} title="Role & team">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Designation" htmlFor="emp-designation" required error={errorFor('designation')}>
              <Select id="emp-designation" value={values.designation} invalid={!!errorFor('designation')} onChange={(e) => set('designation', e.target.value as EmployeeFormValues['designation'])} onBlur={touch('designation')}>
                <option value="">Select designation</option>
                {DESIGNATIONS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </Select>
            </Field>
            <Field label="Employment status" htmlFor="emp-status" required>
              <Select id="emp-status" value={values.status} onChange={(e) => set('status', e.target.value as EmployeeFormValues['status'])}>
                {EMPLOYMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>{EMPLOYMENT_STATUS[s].label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Pod assignment" htmlFor="emp-podId" required error={errorFor('podId')}>
              <Select id="emp-podId" value={values.podId} invalid={!!errorFor('podId')} onChange={(e) => changePod(e.target.value)} onBlur={touch('podId')}>
                <option value="">Select pod</option>
                {getPods().filter((p) => p.status === 'active' || p.id === values.podId).map((p) => (
                  <option key={p.id} value={p.id}>Pod {p.name}</option>
                ))}
              </Select>
            </Field>
            <Field
              label="Pod lead"
              htmlFor="emp-podLeadId"
              required={values.designation !== 'Pod Lead' && podHasLead}
              error={errorFor('podLeadId')}
              hint={values.designation === 'Pod Lead' ? 'Pod leads report directly to operations.' : values.podId && !podHasLead ? 'This pod has no active lead yet.' : undefined}
            >
              <Select id="emp-podLeadId" value={values.designation === 'Pod Lead' ? '' : values.podLeadId} invalid={!!errorFor('podLeadId')} disabled={values.designation === 'Pod Lead' || !values.podId} onChange={(e) => set('podLeadId', e.target.value)} onBlur={touch('podLeadId')}>
                <option value="">{values.designation === 'Pod Lead' ? 'Leads this pod' : 'Select pod lead'}</option>
                {podLeads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} · Pod {findPod(l.podId)?.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Joining date" htmlFor="emp-joiningDate" required error={errorFor('joiningDate')}>
              <input id="emp-joiningDate" type="date" className={cn('input', errorFor('joiningDate') && 'input-invalid')} value={values.joiningDate} onChange={(e) => set('joiningDate', e.target.value)} onBlur={touch('joiningDate')} aria-invalid={!!errorFor('joiningDate')} />
            </Field>
            <Field label="Default shift" htmlFor="emp-shift" required>
              <Select id="emp-shift" value={values.shift} onChange={(e) => set('shift', e.target.value as EmployeeFormValues['shift'])}>
                {SHIFT_IDS.map((s) => (
                  <option key={s} value={s}>{SHIFTS[s].label} · {SHIFTS[s].hours}</option>
                ))}
              </Select>
            </Field>
          </div>
        </Section>

        {/* Assignments */}
        <Section icon={Workflow} title="Assignments">
          <div className="space-y-5">
            <Field label="Trained processes" required error={errorFor('processIds')} hint="The first selected process is the primary skill. Processes used in brand assignments stay selected.">
              <div id="emp-processIds" tabIndex={-1}>
                <ToggleChips
                  label="Trained processes"
                  options={processes.map((p) => ({ value: p.id, label: p.name, hint: p.shortName, tag: values.processIds[0] === p.id ? 'Primary' : undefined }))}
                  value={values.processIds}
                  locked={[...assignedProcessIds]}
                  onChange={(v) => { set('processIds', v); setTouched((t) => new Set(t).add('processIds')) }}
                  invalid={!!errorFor('processIds')}
                />
              </div>
            </Field>
            <Field label="Brand assignments" error={errorFor('assignments')} hint={`${values.assignments.length} brand${values.assignments.length === 1 ? '' : 's'} · pick the processes this employee handles for each brand`}>
              <div id="emp-assignments" tabIndex={-1}>
                <AssignmentEditor value={values.assignments} onChange={setAssignments} skills={values.processIds} invalid={!!errorFor('assignments')} />
              </div>
            </Field>
          </div>
        </Section>

        {/* Weekly off */}
        <Section icon={CalendarOff} title="Weekly off preference">
          <Field label="Weekly off days" required error={errorFor('weeklyOff')} hint="Select one or two days. Used when generating rosters.">
            <div id="emp-weeklyOff" tabIndex={-1} role="group" aria-label="Weekly off days" className="flex flex-wrap gap-2">
              {WEEKDAYS.map((d) => {
                const on = values.weeklyOff.includes(d.id)
                return (
                  <button
                    key={d.id}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    aria-label={d.label}
                    onClick={() => toggleWeeklyOff(d.id)}
                    className={cn(
                      'h-11 w-14 rounded-xl border text-sm font-semibold transition-all',
                      on ? 'border-brand-600 bg-brand-600 text-white shadow-md shadow-brand-600/20' : 'border-border bg-surface text-muted hover:border-brand-200 hover:text-foreground',
                    )}
                  >
                    {d.short}
                  </button>
                )
              })}
            </div>
          </Field>
        </Section>
      </form>
    </Drawer>
  )
}

function Section({ icon: Icon, title, children }: { icon: typeof UserRound; title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-4 flex items-center gap-2 text-xs font-semibold tracking-wider text-muted uppercase">
        <Icon className="size-4 text-brand-600" aria-hidden="true" />
        {title}
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
      </h3>
      {children}
    </section>
  )
}
