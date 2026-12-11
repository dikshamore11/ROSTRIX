import { Building, Gauge, LoaderCircle, Save, Workflow } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Drawer } from '@/components/ui/Drawer'
import { Field } from '@/components/ui/Field'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/toast-context'
import { useBrands } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { MAX_PROCESS_STAFF, PROCESS_CATEGORIES, PROCESS_CATEGORY, PROCESS_COLORS, PROCESS_PRIORITIES, PROCESS_PRIORITY, PROCESS_STATUS, PROCESS_STATUSES } from '@/lib/processes'
import { AssignmentError, assignmentService } from '@/services/assignmentService'
import { processService, ProcessValidationError } from '@/services/processService'
import type { Process } from '@/types/domain'
import { cn } from '@/utils/cn'
import { ProcessTile } from '../components/ProcessTile'
import { BrandLinkEditor } from './BrandLinkEditor'
import { emptyProcessValues, processValuesFrom, toLinks, toProcessInput, validateProcess, type ProcessFormErrors, type ProcessFormValues } from './processForm'

export type ProcessFormState = { mode: 'create' } | { mode: 'edit'; process: Process } | null

interface Props {
  state: ProcessFormState
  onClose: () => void
  onSaved?: (process: Process, mode: 'create' | 'edit') => void
}

export function ProcessFormDrawer({ state, onClose, onSaved }: Props) {
  if (!state) return null
  return <ProcessForm key={state.mode === 'edit' ? state.process.id : 'create'} state={state} onClose={onClose} onSaved={onSaved} />
}

function ProcessForm({ state, onClose, onSaved }: Props & { state: NonNullable<ProcessFormState> }) {
  const toast = useToast()
  const brands = useBrands()
  const employees = useEmployees()
  const editing = state.mode === 'edit' ? state.process : null

  const [values, setValues] = useState<ProcessFormValues>(() => (editing ? processValuesFrom(editing, brands, employees) : emptyProcessValues(processService.nextColor())))
  const [touched, setTouched] = useState<Set<keyof ProcessFormValues>>(new Set())
  const [submitted, setSubmitted] = useState(false)
  const [serverErrors, setServerErrors] = useState<ProcessFormErrors>({})
  const [saving, setSaving] = useState(false)

  const soleProcessBrands = useMemo(() => (editing ? assignmentService.soleProcessBrands(editing.id) : []), [editing])

  const errors = useMemo(
    () =>
      ({
        ...validateProcess(values, {
          isNameTaken: (n) => processService.isNameTaken(n, editing?.id),
          isCodeTaken: (c) => processService.isCodeTaken(c, editing?.id),
          soleProcessBrands,
        }),
        ...Object.fromEntries(Object.entries(serverErrors).filter(([, m]) => m)),
      }) as ProcessFormErrors,
    [values, editing, soleProcessBrands, serverErrors],
  )

  const errorFor = (f: keyof ProcessFormValues) => (submitted || touched.has(f) ? errors[f] : undefined)
  const touch = (f: keyof ProcessFormValues) => () => setTouched((t) => new Set(t).add(f))

  function set<K extends keyof ProcessFormValues>(field: K, value: ProcessFormValues[K]) {
    setValues((v) => ({ ...v, [field]: value }))
    setServerErrors((e) => ({ ...e, [field]: undefined }))
  }

  const suggestCode = () => {
    if (values.shortName || !values.name.trim()) return
    const words = values.name.trim().split(/[\s&/-]+/).filter(Boolean)
    const code = (words.length > 1 ? words.map((w) => w[0]).join('') : values.name.trim().slice(0, 3)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
    if (code.length >= 2) set('shortName', code)
  }

  const submit = async () => {
    setSubmitted(true)
    const first = (Object.keys(errors) as Array<keyof ProcessFormValues>).find((k) => errors[k])
    if (first) {
      document.getElementById(`process-${first}`)?.focus()
      toast({ title: 'Please fix the highlighted fields', description: errors[first], tone: 'error' })
      return
    }
    setSaving(true)
    try {
      const saved = await assignmentService.saveProcess(toProcessInput(values), toLinks(values), editing?.id)
      const people = new Set(values.links.flatMap((l) => l.employeeIds)).size
      toast({
        title: editing ? 'Process updated' : 'Process created',
        description: `${saved.name} (${saved.shortName}) · ${values.links.length} brand${values.links.length === 1 ? '' : 's'} · ${people} employee${people === 1 ? '' : 's'}.`,
        tone: 'success',
      })
      onSaved?.(saved, editing ? 'edit' : 'create')
      onClose()
    } catch (err) {
      if (err instanceof ProcessValidationError) {
        setServerErrors({ [err.field]: err.message })
        document.getElementById(`process-${err.field}`)?.focus()
      } else if (err instanceof AssignmentError) {
        setServerErrors({ links: err.message })
      } else {
        toast({ title: 'Could not save process', description: err instanceof Error ? err.message : 'Unexpected error', tone: 'error' })
      }
    } finally {
      setSaving(false)
    }
  }

  const errorCount = submitted ? Object.values(errors).filter(Boolean).length : 0
  const requiredPerDay = values.links.reduce((s, l) => s + l.minStaff, 0)

  return (
    <Drawer
      open
      onClose={onClose}
      title={editing ? `Edit ${editing.name}` : 'Create process'}
      description={editing ? `${editing.shortName} · Update details, brands, employees and staffing.` : 'Define a process, the brands that run it and who handles it.'}
      icon={<ProcessTile process={{ shortName: values.shortName || 'NEW', color: values.color, status: values.status }} />}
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
          <button type="submit" form="process-form" className="btn btn-primary min-w-36" disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
            {editing ? 'Save changes' : 'Create process'}
          </button>
        </>
      }
    >
      <form
        id="process-form"
        noValidate
        className="space-y-7"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <Section icon={Workflow} title="Process details">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Process name" htmlFor="process-name" required error={errorFor('name')} className="sm:col-span-2">
              <input
                id="process-name"
                className={cn('input', errorFor('name') && 'input-invalid')}
                value={values.name}
                onChange={(e) => set('name', e.target.value)}
                onBlur={() => {
                  touch('name')()
                  suggestCode()
                }}
                placeholder="e.g. COD Verification"
                autoComplete="off"
              />
            </Field>
            <Field label="Process code" htmlFor="process-shortName" required error={errorFor('shortName')} hint="Unique · 2–6 characters">
              <input
                id="process-shortName"
                className={cn('input font-mono uppercase', errorFor('shortName') && 'input-invalid')}
                value={values.shortName}
                maxLength={6}
                onChange={(e) => set('shortName', e.target.value.toUpperCase())}
                onBlur={touch('shortName')}
                placeholder="COD"
              />
            </Field>
            <Field label="Description" htmlFor="process-description" error={errorFor('description')} hint={`${values.description.length}/280`} className="sm:col-span-3">
              <textarea
                id="process-description"
                rows={2}
                className={cn('input min-h-18 py-2', errorFor('description') && 'input-invalid')}
                value={values.description}
                onChange={(e) => set('description', e.target.value)}
                onBlur={touch('description')}
                placeholder="What the team does in this process."
              />
            </Field>
            <Field label="Category" htmlFor="process-category" required error={errorFor('category')}>
              <Select id="process-category" value={values.category} invalid={!!errorFor('category')} onChange={(e) => set('category', e.target.value as ProcessFormValues['category'])} onBlur={touch('category')}>
                <option value="">Select category</option>
                {PROCESS_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {PROCESS_CATEGORY[c].label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status" htmlFor="process-status" required hint={PROCESS_STATUS[values.status].description}>
              <Select id="process-status" value={values.status} onChange={(e) => set('status', e.target.value as ProcessFormValues['status'])}>
                {PROCESS_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {PROCESS_STATUS[s].label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Priority" htmlFor="process-priority" required hint="Used to rank coverage alerts.">
              <Select id="process-priority" value={values.priority} onChange={(e) => set('priority', e.target.value as ProcessFormValues['priority'])}>
                {PROCESS_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PROCESS_PRIORITY[p].label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Colour" className="sm:col-span-3">
              <div role="radiogroup" aria-label="Process colour" className="flex flex-wrap gap-1.5">
                {PROCESS_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={values.color === c}
                    aria-label={`Colour ${c}`}
                    onClick={() => set('color', c)}
                    className={cn('size-6 rounded-full ring-offset-2 transition-transform hover:scale-110', values.color === c && 'ring-2 ring-brand-500')}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </Field>
          </div>
        </Section>

        <Section icon={Gauge} title="Staffing">
          <Field
            label="Minimum daily staffing"
            htmlFor="process-defaultMinStaff"
            required
            error={errorFor('defaultMinStaff')}
            hint="Default minimum on duty per operating day when this process is added to a brand. Each brand can override it below."
            className="sm:max-w-sm"
          >
            <input
              id="process-defaultMinStaff"
              type="number"
              min={1}
              max={MAX_PROCESS_STAFF}
              inputMode="numeric"
              className={cn('input', errorFor('defaultMinStaff') && 'input-invalid')}
              value={values.defaultMinStaff}
              onChange={(e) => set('defaultMinStaff', e.target.value)}
              onBlur={touch('defaultMinStaff')}
            />
          </Field>
        </Section>

        <Section icon={Building} title="Brand & employee assignments">
          <Field
            label="Assigned brands"
            error={errorFor('links')}
            hint={`${values.links.length} brand${values.links.length === 1 ? '' : 's'} · ${requiredPerDay} employee${requiredPerDay === 1 ? '' : 's'} required per day in total · each brand keeps its own calendar and minimum`}
          >
            <div id="process-links" tabIndex={-1}>
              <BrandLinkEditor
                processId={editing?.id}
                value={values.links}
                onChange={(links) => {
                  set('links', links)
                  setTouched((t) => new Set(t).add('links'))
                }}
                defaultMinStaff={Math.max(1, Number(values.defaultMinStaff) || 1)}
                invalid={!!errorFor('links')}
              />
            </div>
          </Field>
          {values.status === 'inactive' && values.links.length > 0 && (
            <p className="mt-3 rounded-xl border border-border bg-surface-muted/60 px-3 py-2 text-xs text-muted">
              While inactive, these brands keep the process and its assignments, but it carries no staffing requirement and new employees can’t be assigned from brand screens.
            </p>
          )}
        </Section>
      </form>
    </Drawer>
  )
}

function Section({ icon: Icon, title, children }: { icon: typeof Workflow; title: string; children: ReactNode }) {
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
