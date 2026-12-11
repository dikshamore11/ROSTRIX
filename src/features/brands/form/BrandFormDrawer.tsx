import { Building, CalendarClock, CircleExclamationPoint, LoaderCircle, Minus, Plus, Save, Store, Users, Workflow } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Drawer } from '@/components/ui/Drawer'
import { Field } from '@/components/ui/Field'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/toast-context'
import { useProcesses } from '@/hooks/useBrands'
import { BRAND_COLORS, BRAND_STATUS, BRAND_STATUSES, INDUSTRIES, describeSchedule } from '@/lib/brands'
import { assignmentService } from '@/services/assignmentService'
import { BrandValidationError, brandService } from '@/services/brandService'
import { getPods } from '@/services/catalogService'
import type { Brand, BrandProcessRule } from '@/types/domain'
import { cn } from '@/utils/cn'
import { BrandLogo } from '../components/BrandLogo'
import { CustomProcessModal } from '../components/CustomProcessModal'
import { ScheduleEditor } from '../components/ScheduleEditor'
import { brandValuesFrom, emptyBrandValues, MAX_STAFF, toBrandInput, validateBrand, type BrandFormErrors, type BrandFormValues } from './brandForm'

export type BrandFormState = { mode: 'create' } | { mode: 'edit'; brand: Brand } | null

interface Props {
  state: BrandFormState
  onClose: () => void
  onSaved?: (brand: Brand, mode: 'create' | 'edit') => void
}

export function BrandFormDrawer({ state, onClose, onSaved }: Props) {
  if (!state) return null
  return <BrandForm key={state.mode === 'edit' ? state.brand.id : 'create'} state={state} onClose={onClose} onSaved={onSaved} />
}

function BrandForm({ state, onClose, onSaved }: Props & { state: NonNullable<BrandFormState> }) {
  const toast = useToast()
  const processes = useProcesses()
  const editing = state.mode === 'edit' ? state.brand : null

  const [values, setValues] = useState<BrandFormValues>(() => (editing ? brandValuesFrom(editing) : emptyBrandValues(brandService.nextId(), brandService.nextColor())))
  const [touched, setTouched] = useState<Set<keyof BrandFormValues>>(new Set())
  const [submitted, setSubmitted] = useState(false)
  const [serverErrors, setServerErrors] = useState<BrandFormErrors>({})
  const [saving, setSaving] = useState(false)
  const [customOpen, setCustomOpen] = useState(false)

  const errors = useMemo(
    () =>
      ({
        ...validateBrand(values, {
          isIdTaken: (id) => brandService.isIdTaken(id, editing?.id),
          isNameTaken: (name) => brandService.isNameTaken(name, editing?.id),
        }),
        ...Object.fromEntries(Object.entries(serverErrors).filter(([, m]) => m)),
      }) as BrandFormErrors,
    [values, editing, serverErrors],
  )

  const errorFor = (f: keyof BrandFormValues) => (submitted || touched.has(f) ? errors[f] : undefined)
  const touch = (f: keyof BrandFormValues) => () => setTouched((t) => new Set(t).add(f))

  function set<K extends keyof BrandFormValues>(field: K, value: BrandFormValues[K]) {
    setValues((v) => ({ ...v, [field]: value }))
    setServerErrors((e) => ({ ...e, [field]: undefined }))
  }

  /* Processes run by the brand */
  const ruleFor = (processId: string) => values.processes.find((r) => r.processId === processId)
  const toggleProcess = (processId: string) => {
    setValues((v) => ({
      ...v,
      processes: v.processes.some((r) => r.processId === processId)
        ? v.processes.filter((r) => r.processId !== processId)
        : [...v.processes, { processId, minStaff: 1, schedule: null }],
    }))
    setTouched((t) => new Set(t).add('processes'))
  }
  const setMinStaff = (processId: string, minStaff: number) =>
    setValues((v) => ({ ...v, processes: v.processes.map((r): BrandProcessRule => (r.processId === processId ? { ...r, minStaff } : r)) }))

  // Assignments that would be dropped by deselecting processes (edit only).
  const droppedAssignments = useMemo(() => {
    if (!editing) return []
    const removed = editing.processes.map((r) => r.processId).filter((p) => !values.processes.some((r) => r.processId === p))
    return removed.length ? assignmentService.impactOfRemovingProcesses(editing.id, removed) : []
  }, [editing, values.processes])

  const submit = async () => {
    setSubmitted(true)
    const first = (Object.keys(errors) as Array<keyof BrandFormValues>).find((k) => errors[k])
    if (first) {
      document.getElementById(`brand-${first}`)?.focus()
      toast({ title: 'Please fix the highlighted fields', description: errors[first], tone: 'error' })
      return
    }
    setSaving(true)
    try {
      const input = toBrandInput(values)
      const saved = editing ? await assignmentService.updateBrand(editing.id, input) : await brandService.create(input)
      toast({
        title: editing ? 'Brand updated' : 'Brand created',
        description: editing
          ? `${saved.name} was updated${droppedAssignments.length ? ` · ${droppedAssignments.length} assignment${droppedAssignments.length > 1 ? 's' : ''} removed` : ''}.`
          : `${saved.name} (${saved.id}) is ready — assign employees from its Employees tab.`,
        tone: 'success',
      })
      onSaved?.(saved, editing ? 'edit' : 'create')
      onClose()
    } catch (err) {
      if (err instanceof BrandValidationError) {
        setServerErrors({ [err.field]: err.message })
        document.getElementById(`brand-${err.field}`)?.focus()
      } else {
        toast({ title: 'Could not save brand', description: err instanceof Error ? err.message : 'Unexpected error', tone: 'error' })
      }
    } finally {
      setSaving(false)
    }
  }

  const errorCount = submitted ? Object.values(errors).filter(Boolean).length : 0
  const totalMinStaff = values.processes.reduce((s, r) => s + r.minStaff, 0)

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={editing ? `Edit ${editing.name}` : 'Add brand'}
        description={editing ? `${editing.id} · Update details, processes and operating rules.` : 'Onboard a new D2C brand and define its staffing rules.'}
        icon={<BrandLogo brand={{ name: values.name || 'New brand', color: values.color, status: values.status }} />}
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
            <button type="submit" form="brand-form" className="btn btn-primary min-w-36" disabled={saving}>
              {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
              {editing ? 'Save changes' : 'Create brand'}
            </button>
          </>
        }
      >
        <form
          id="brand-form"
          noValidate
          className="space-y-7"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <Section icon={Store} title="Brand details">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Brand name" htmlFor="brand-name" required error={errorFor('name')}>
                <input id="brand-name" className={cn('input', errorFor('name') && 'input-invalid')} value={values.name} onChange={(e) => set('name', e.target.value)} onBlur={touch('name')} placeholder="e.g. Lumora Skin" autoComplete="off" />
              </Field>
              <Field label="Brand ID" htmlFor="brand-id" required error={errorFor('id')} hint={editing ? 'Brand IDs cannot be changed.' : 'Auto-suggested; must be unique.'}>
                <input id="brand-id" className={cn('input font-mono uppercase', errorFor('id') && 'input-invalid', editing && 'bg-surface-muted text-muted')} value={values.id} readOnly={!!editing} onChange={(e) => set('id', e.target.value.toUpperCase())} onBlur={touch('id')} />
              </Field>
              <Field label="Description" htmlFor="brand-description" error={errorFor('description')} hint={`${values.description.length}/280 · what the brand sells and who it serves`} className="sm:col-span-2">
                <textarea id="brand-description" rows={2} className={cn('input min-h-18 py-2', errorFor('description') && 'input-invalid')} value={values.description} onChange={(e) => set('description', e.target.value)} onBlur={touch('description')} placeholder="e.g. Clean skincare sold direct to consumers." />
              </Field>
              <Field label="Industry" htmlFor="brand-industry" required error={errorFor('industry')}>
                <Select id="brand-industry" value={values.industry} invalid={!!errorFor('industry')} onChange={(e) => set('industry', e.target.value)} onBlur={touch('industry')}>
                  <option value="">Select industry</option>
                  {INDUSTRIES.map((i) => (
                    <option key={i} value={i}>{i}</option>
                  ))}
                  {values.industry && !INDUSTRIES.includes(values.industry as (typeof INDUSTRIES)[number]) && <option value={values.industry}>{values.industry}</option>}
                </Select>
              </Field>
              <Field label="Status" htmlFor="brand-status" required hint={BRAND_STATUS[values.status].description}>
                <Select id="brand-status" value={values.status} onChange={(e) => set('status', e.target.value as BrandFormValues['status'])}>
                  {BRAND_STATUSES.map((s) => (
                    <option key={s} value={s}>{BRAND_STATUS[s].label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Assigned pod" htmlFor="brand-podId" required error={errorFor('podId')} hint="The pod that owns day-to-day operations.">
                <Select id="brand-podId" value={values.podId} invalid={!!errorFor('podId')} onChange={(e) => set('podId', e.target.value)} onBlur={touch('podId')}>
                  <option value="">Select pod</option>
                  {getPods().filter((p) => p.status === 'active' || p.id === values.podId).map((p) => (
                    <option key={p.id} value={p.id}>Pod {p.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Brand colour">
                <div role="radiogroup" aria-label="Brand colour" className="flex flex-wrap gap-1.5 pt-1">
                  {BRAND_COLORS.map((c) => (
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

          <Section icon={Workflow} title="Processes & staffing">
            <Field
              label="Processes run for this brand"
              required
              error={errorFor('processes')}
              hint={`${values.processes.length} selected · minimum ${totalMinStaff} employee${totalMinStaff === 1 ? '' : 's'} on duty across processes per operating day`}
            >
              <div id="brand-processes" tabIndex={-1} className="space-y-2">
                {processes.filter((p) => p.status === 'active' || ruleFor(p.id)).map((p) => {
                  const rule = ruleFor(p.id)
                  return (
                    <div key={p.id} className={cn('flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors', rule ? 'border-brand-300 bg-brand-50/50' : 'border-border')}>
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                        <input type="checkbox" className="size-4 accent-brand-600" checked={!!rule} onChange={() => toggleProcess(p.id)} />
                        <span className="grid h-6 min-w-10 place-items-center rounded-md px-1.5 text-[11px] font-bold text-white" style={{ backgroundColor: p.color }}>
                          {p.shortName}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">
                            {p.name} {p.custom && <span className="ml-1 text-[10px] font-semibold tracking-wide text-muted uppercase">Custom</span>}
                          </span>
                          {rule?.schedule && <span className="block truncate text-[11px] text-muted">Own calendar · {describeSchedule(rule.schedule)}</span>}
                        </span>
                      </label>
                      {rule && (
                        <div className="flex shrink-0 items-center gap-1" aria-label={`Minimum staff for ${p.name}`}>
                          <span className="mr-1 hidden text-xs text-muted sm:inline">Min staff</span>
                          <button type="button" className="btn btn-secondary size-7 px-0" onClick={() => setMinStaff(p.id, Math.max(1, rule.minStaff - 1))} disabled={rule.minStaff <= 1} aria-label="Decrease minimum staff">
                            <Minus className="size-3.5" />
                          </button>
                          <span className="w-7 text-center text-sm font-semibold tabular-nums">{rule.minStaff}</span>
                          <button type="button" className="btn btn-secondary size-7 px-0" onClick={() => setMinStaff(p.id, Math.min(MAX_STAFF, rule.minStaff + 1))} disabled={rule.minStaff >= MAX_STAFF} aria-label="Increase minimum staff">
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
                <button type="button" className="btn btn-ghost h-9 text-brand-600" onClick={() => setCustomOpen(true)}>
                  <Plus className="size-4" /> New custom process
                </button>
              </div>
            </Field>

            {droppedAssignments.length > 0 && (
              <div className="mt-3 flex gap-2.5 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-amber-800">
                <CircleExclamationPoint className="size-4 shrink-0" aria-hidden="true" />
                <p>
                  Removing these processes will unassign <strong>{droppedAssignments.length}</strong> employee{droppedAssignments.length > 1 ? 's' : ''} from them:{' '}
                  {droppedAssignments.map((d) => d.employee.name).join(', ')}.
                </p>
              </div>
            )}

            <Field
              label="Minimum daily coverage"
              htmlFor="brand-minDailyCoverage"
              required
              error={errorFor('minDailyCoverage')}
              hint="Distinct employees that must be on duty for this brand on every operating day."
              className="mt-4 sm:max-w-xs"
            >
              <div className="relative">
                <Users className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input
                  id="brand-minDailyCoverage"
                  type="number"
                  min={1}
                  max={MAX_STAFF}
                  inputMode="numeric"
                  className={cn('input pl-9', errorFor('minDailyCoverage') && 'input-invalid')}
                  value={values.minDailyCoverage}
                  onChange={(e) => set('minDailyCoverage', e.target.value)}
                  onBlur={touch('minDailyCoverage')}
                />
              </div>
            </Field>
          </Section>

          <Section icon={CalendarClock} title="Operating calendar & holiday policy">
            <ScheduleEditor idPrefix="brand-schedule" value={values.schedule} onChange={(s) => set('schedule', s)} invalid={!!errorFor('schedule')} />
            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
              <Building className="size-3.5" aria-hidden="true" /> Processes inherit this calendar unless given their own in the Operating Rules tab.
            </p>
          </Section>
        </form>
      </Drawer>

      <CustomProcessModal
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        onCreated={(p) => {
          setValues((v) => ({ ...v, processes: [...v.processes, { processId: p.id, minStaff: 1, schedule: null }] }))
          setTouched((t) => new Set(t).add('processes'))
        }}
      />
    </>
  )
}

function Section({ icon: Icon, title, children }: { icon: typeof Store; title: string; children: ReactNode }) {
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
