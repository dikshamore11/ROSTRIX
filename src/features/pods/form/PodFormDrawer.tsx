import { Boxes, Building, Crown, LoaderCircle, Mail, Phone, Save, UsersRound, Workflow, X, type LucideIcon } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Drawer } from '@/components/ui/Drawer'
import { Field } from '@/components/ui/Field'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/toast-context'
import { BrandLogo } from '@/features/brands/components/BrandLogo'
import { ToggleChips } from '@/features/employees/form/ToggleChips'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { usePods } from '@/hooks/usePods'
import { POD_COLORS, POD_STATUS, POD_STATUSES } from '@/lib/pods'
import { leadBlocker, PodAssignmentError, podAssignmentService, podLead, transferBlocker } from '@/services/podAssignmentService'
import { podService, PodValidationError } from '@/services/podService'
import type { Pod } from '@/types/domain'
import { cn } from '@/utils/cn'
import { PodTile } from '../components/PodTile'
import { emptyPodValues, podValuesFrom, suggestPodCode, toPodInput, validatePod, type PodFormErrors, type PodFormValues } from './podForm'

export type PodFormState = { mode: 'create' } | { mode: 'edit'; pod: Pod } | null

interface Props {
  state: PodFormState
  onClose: () => void
  onSaved?: (pod: Pod, mode: 'create' | 'edit') => void
}

export function PodFormDrawer({ state, onClose, onSaved }: Props) {
  if (!state) return null
  return <PodForm key={state.mode === 'edit' ? state.pod.id : 'create'} state={state} onClose={onClose} onSaved={onSaved} />
}

function PodForm({ state, onClose, onSaved }: Props & { state: NonNullable<PodFormState> }) {
  const toast = useToast()
  const employees = useEmployees()
  const brands = useBrands()
  const processes = useProcesses()
  const pods = usePods()
  const editing = state.mode === 'edit' ? state.pod : null
  const currentLead = editing ? podLead(editing, employees) : null

  const [values, setValues] = useState<PodFormValues>(() => (editing ? podValuesFrom(editing, currentLead?.id) : emptyPodValues(podService.nextColor())))
  const [touched, setTouched] = useState<Set<keyof PodFormValues>>(new Set())
  const [submitted, setSubmitted] = useState(false)
  const [serverErrors, setServerErrors] = useState<PodFormErrors>({})
  const [saving, setSaving] = useState(false)

  const members = editing ? employees.filter((e) => e.podId === editing.id) : []
  const ownBrands = editing ? brands.filter((b) => b.podId === editing.id) : []
  const finalBrands = [...ownBrands, ...brands.filter((b) => values.brandIds.includes(b.id))]
  const brandProcessIds = [...new Set(finalBrands.flatMap((b) => b.processes.map((r) => r.processId)))]
  const podName = (id: string) => pods.find((p) => p.id === id)?.name ?? '—'
  const lead = employees.find((e) => e.id === values.leadId)

  const blockerFor = (id: string) => {
    const e = employees.find((x) => x.id === id)
    if (!e) return 'Employee not found.'
    return leadBlocker(e, editing?.id ?? '') ?? (e.podId !== editing?.id ? transferBlocker(e, editing?.id ?? '') : null)
  }

  const hasAdditions = values.memberIds.length > 0 || values.brandIds.length > 0 || (!!values.leadId && values.leadId !== currentLead?.id)

  const errors = useMemo(
    () =>
      ({
        ...validatePod(values, {
          isNameTaken: (n) => podService.isNameTaken(n, editing?.id),
          isCodeTaken: (c) => podService.isCodeTaken(c, editing?.id),
          leadBlocker: blockerFor,
          hasAdditions,
        }),
        ...Object.fromEntries(Object.entries(serverErrors).filter(([, m]) => m)),
      }) as PodFormErrors,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [values, editing, serverErrors, employees, hasAdditions],
  )

  const errorFor = (f: keyof PodFormValues) => (submitted || touched.has(f) ? errors[f] : undefined)
  const touch = (f: keyof PodFormValues) => () => setTouched((t) => new Set(t).add(f))

  function set<K extends keyof PodFormValues>(field: K, value: PodFormValues[K]) {
    setValues((v) => ({ ...v, [field]: value }))
    setServerErrors((e) => ({ ...e, [field]: undefined }))
  }

  const submit = async () => {
    setSubmitted(true)
    const first = (Object.keys(errors) as Array<keyof PodFormValues>).find((k) => errors[k])
    if (first) {
      document.getElementById(`pod-${first}`)?.focus()
      toast({ title: 'Please fix the highlighted fields', description: errors[first], tone: 'error' })
      return
    }
    setSaving(true)
    try {
      const processIds = [...new Set([...values.processIds, ...brandProcessIds])]
      const saved = await podAssignmentService.savePod(toPodInput({ ...values, processIds }), { memberIds: values.memberIds, brandIds: values.brandIds }, editing?.id)
      toast({
        title: editing ? 'Pod updated' : 'Pod created',
        description: `Pod ${saved.name} (${saved.code}) · led by ${lead?.name ?? '—'}${values.memberIds.length ? ` · ${values.memberIds.length} member(s) added` : ''}${values.brandIds.length ? ` · ${values.brandIds.length} brand(s) allocated` : ''}.`,
        tone: 'success',
      })
      onSaved?.(saved, editing ? 'edit' : 'create')
      onClose()
    } catch (err) {
      if (err instanceof PodValidationError) {
        setServerErrors({ [err.field]: err.message })
        document.getElementById(`pod-${err.field}`)?.focus()
      } else if (err instanceof PodAssignmentError) {
        setServerErrors({ leadId: err.message })
        toast({ title: 'Could not save pod', description: err.message, tone: 'error' })
      } else {
        toast({ title: 'Could not save pod', description: err instanceof Error ? err.message : 'Unexpected error', tone: 'error' })
      }
    } finally {
      setSaving(false)
    }
  }

  const errorCount = submitted ? Object.values(errors).filter(Boolean).length : 0
  const leadOptions = [...employees].sort((a, b) => Number(a.podId !== editing?.id) - Number(b.podId !== editing?.id) || a.name.localeCompare(b.name))
  const joinCandidates = employees.filter((e) => e.podId !== editing?.id && !values.memberIds.includes(e.id) && e.id !== values.leadId).sort((a, b) => a.name.localeCompare(b.name))
  const brandCandidates = brands.filter((b) => b.podId !== editing?.id && !values.brandIds.includes(b.id))
  const processOptions = processes
    .filter((p) => p.status === 'active' || values.processIds.includes(p.id) || brandProcessIds.includes(p.id))
    .map((p) => ({ value: p.id, label: p.name, hint: p.shortName + (brandProcessIds.includes(p.id) ? ' · run by pod brands' : '') }))

  return (
    <Drawer
      open
      onClose={onClose}
      title={editing ? `Edit Pod ${editing.name}` : 'Create pod'}
      description={editing ? `${editing.code} · Update details, lead, members, brands and processes.` : 'Set up a team, its lead, members, brands and processes.'}
      icon={<PodTile pod={{ name: values.name || 'New', color: values.color, status: values.status }} />}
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
          <button type="submit" form="pod-form" className="btn btn-primary min-w-32" disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
            {editing ? 'Save changes' : 'Create pod'}
          </button>
        </>
      }
    >
      <form
        id="pod-form"
        noValidate
        className="space-y-7"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <Section icon={Boxes} title="Pod details">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Pod name" htmlFor="pod-name" required error={errorFor('name')} className="sm:col-span-2">
              <input
                id="pod-name"
                className={cn('input', errorFor('name') && 'input-invalid')}
                value={values.name}
                onChange={(e) => set('name', e.target.value)}
                onBlur={() => {
                  touch('name')()
                  if (!values.code) set('code', suggestPodCode(values.name))
                }}
                placeholder="e.g. Orion"
                autoComplete="off"
              />
            </Field>
            <Field label="Pod ID" htmlFor="pod-code" required error={errorFor('code')} hint="Unique · e.g. POD-ORI">
              <input
                id="pod-code"
                className={cn('input font-mono uppercase', errorFor('code') && 'input-invalid')}
                value={values.code}
                maxLength={10}
                onChange={(e) => set('code', e.target.value.toUpperCase())}
                onBlur={touch('code')}
                placeholder="POD-ORI"
              />
            </Field>
            <Field label="Description" htmlFor="pod-description" error={errorFor('description')} hint={`${values.description.length}/280`} className="sm:col-span-3">
              <textarea
                id="pod-description"
                rows={2}
                className={cn('input min-h-18 py-2', errorFor('description') && 'input-invalid')}
                value={values.description}
                onChange={(e) => set('description', e.target.value)}
                onBlur={touch('description')}
                placeholder="Which brands or work this team focuses on."
              />
            </Field>
            <Field label="Status" htmlFor="pod-status" required error={errorFor('status')} hint={errorFor('status') ? undefined : POD_STATUS[values.status].description}>
              <Select id="pod-status" value={values.status} invalid={!!errorFor('status')} onChange={(e) => set('status', e.target.value as PodFormValues['status'])}>
                {POD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {POD_STATUS[s].label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Colour" className="sm:col-span-2">
              <div role="radiogroup" aria-label="Pod colour" className="flex flex-wrap gap-1.5 pt-2">
                {POD_COLORS.map((c) => (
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

        <Section icon={Crown} title="Pod lead">
          <Field label="Pod lead" htmlFor="pod-leadId" required error={errorFor('leadId')} hint="Members report to the lead. Inactive employees can’t lead a pod.">
            <Select id="pod-leadId" value={values.leadId} invalid={!!errorFor('leadId')} onChange={(e) => set('leadId', e.target.value)} onBlur={touch('leadId')}>
              <option value="">Select pod lead</option>
              {leadOptions.map((e) => {
                const blocked = e.id !== currentLead?.id ? blockerFor(e.id) : null
                return (
                  <option key={e.id} value={e.id} disabled={!!blocked}>
                    {e.name} · {e.designation} · Pod {podName(e.podId)}
                    {e.status === 'inactive' ? ' (inactive)' : blocked ? ' (leads another pod)' : ''}
                  </option>
                )
              })}
            </Select>
          </Field>
          {lead && (
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl border border-border bg-surface-muted/50 px-3 py-2.5 text-xs text-muted">
              <span className="font-medium text-foreground">{lead.name}</span>
              <span className="inline-flex items-center gap-1">
                <Mail className="size-3.5" aria-hidden="true" />
                {lead.email}
              </span>
              <span className="inline-flex items-center gap-1">
                <Phone className="size-3.5" aria-hidden="true" />
                {lead.phone}
              </span>
              {lead.podId !== editing?.id && <span className="font-medium text-warning">Moves from Pod {podName(lead.podId)}</span>}
              {currentLead && lead.id !== currentLead.id && <span className="font-medium text-brand-700">{currentLead.name} will report to them</span>}
            </div>
          )}
        </Section>

        <Section icon={UsersRound} title="Assigned employees">
          <p className="mb-3 text-xs text-muted">
            Each employee has one primary pod, so adding someone moves them here. {editing ? 'To remove a member, transfer them from the Team Members tab.' : ''}
          </p>
          <ul className="mb-3 flex flex-wrap gap-1.5" aria-label="Members">
            {members.map((e) => (
              <li key={e.id} className="rounded-full border border-border bg-surface-muted px-2.5 py-1 text-xs font-medium" title="Current member">
                {e.name}
              </li>
            ))}
            {values.memberIds.map((id) => {
              const e = employees.find((x) => x.id === id)
              return (
                <li key={id} className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 py-1 pr-1 pl-2.5 text-xs font-medium text-brand-700">
                  {e?.name} <span className="font-normal text-brand-600/80">from {podName(e?.podId ?? '')}</span>
                  <button type="button" className="grid size-4 place-items-center rounded-full hover:bg-brand-100" aria-label={`Remove ${e?.name}`} onClick={() => set('memberIds', values.memberIds.filter((x) => x !== id))}>
                    <X className="size-3" />
                  </button>
                </li>
              )
            })}
            {members.length === 0 && values.memberIds.length === 0 && <li className="text-xs text-muted">The lead will be the first member.</li>}
          </ul>
          <Select
            value=""
            aria-label="Add employee"
            className="h-9 text-sm sm:max-w-sm"
            onChange={(e) => e.target.value && set('memberIds', [...values.memberIds, e.target.value])}
            disabled={joinCandidates.length === 0}
          >
            <option value="">+ Add employee…</option>
            {joinCandidates.map((e) => {
              const blocked = transferBlocker(e, editing?.id ?? '')
              return (
                <option key={e.id} value={e.id} disabled={!!blocked}>
                  {e.name} · {e.designation} · Pod {podName(e.podId)}
                  {blocked ? ' (pod lead)' : e.status === 'inactive' ? ' (inactive)' : ''}
                </option>
              )
            })}
          </Select>
        </Section>

        <Section icon={Building} title="Assigned brands">
          <p className="mb-3 text-xs text-muted">A brand belongs to one pod; adding it here moves it from its current pod. {editing ? 'Move brands out from the Brands tab.' : ''}</p>
          <ul className="mb-3 flex flex-wrap gap-1.5" aria-label="Brands">
            {ownBrands.map((b) => (
              <li key={b.id} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted py-0.5 pr-2.5 pl-0.5 text-xs font-medium">
                <BrandLogo brand={b} size="sm" className="size-5 text-[8px]" /> {b.name}
              </li>
            ))}
            {values.brandIds.map((id) => {
              const b = brands.find((x) => x.id === id)
              if (!b) return null
              return (
                <li key={id} className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 py-0.5 pr-1 pl-0.5 text-xs font-medium text-brand-700">
                  <BrandLogo brand={b} size="sm" className="size-5 text-[8px]" /> {b.name} <span className="font-normal text-brand-600/80">from {podName(b.podId)}</span>
                  <button type="button" className="grid size-4 place-items-center rounded-full hover:bg-brand-100" aria-label={`Remove ${b.name}`} onClick={() => set('brandIds', values.brandIds.filter((x) => x !== id))}>
                    <X className="size-3" />
                  </button>
                </li>
              )
            })}
            {ownBrands.length === 0 && values.brandIds.length === 0 && <li className="text-xs text-muted">No brands yet.</li>}
          </ul>
          <Select value="" aria-label="Add brand" className="h-9 text-sm sm:max-w-sm" onChange={(e) => e.target.value && set('brandIds', [...values.brandIds, e.target.value])} disabled={brandCandidates.length === 0}>
            <option value="">+ Add brand…</option>
            {brandCandidates.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} · Pod {podName(b.podId)}
              </option>
            ))}
          </Select>
        </Section>

        <Section icon={Workflow} title="Assigned processes">
          <p className="mb-3 text-xs text-muted">Processes the team supports. Processes run by the pod’s brands are always included.</p>
          <ToggleChips
            label="Assigned processes"
            options={processOptions}
            value={[...new Set([...values.processIds, ...brandProcessIds])]}
            locked={brandProcessIds}
            onChange={(ids) => set('processIds', ids)}
          />
        </Section>
      </form>
    </Drawer>
  )
}

function Section({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <span className="grid size-7 place-items-center rounded-lg bg-brand-50 text-brand-600">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        {title}
      </h3>
      {children}
    </section>
  )
}
