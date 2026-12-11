import { Check, Crown, LoaderCircle, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { useEmployees } from '@/hooks/useEmployees'
import { usePods } from '@/hooks/usePods'
import { leadBlocker, PodAssignmentError, podAssignmentService, podLead, transferBlocker } from '@/services/podAssignmentService'
import type { Pod } from '@/types/domain'
import { cn } from '@/utils/cn'

interface Props {
  pod: Pod
  open: boolean
  /** Pre-selected employee (e.g. "Make lead" from a member row). */
  employeeId?: string
  onClose: () => void
}

/** Assigns or changes a pod's lead and re-points reporting lines. */
export function LeadModal({ open, ...rest }: Props) {
  if (!open) return null
  return <Content {...rest} />
}

function Content({ pod, employeeId, onClose }: Omit<Props, 'open'>) {
  const toast = useToast()
  const employees = useEmployees()
  const pods = usePods()
  const current = podLead(pod, employees)
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<'pod' | 'all'>(employeeId && employees.find((e) => e.id === employeeId)?.podId !== pod.id ? 'all' : 'pod')
  const [selected, setSelected] = useState(employeeId ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const blockerOf = (id: string) => {
    const e = employees.find((x) => x.id === id)
    if (!e) return 'Employee not found.'
    if (current?.id === id) return `${e.name} already leads this pod.`
    return leadBlocker(e, pod.id) ?? (e.podId !== pod.id ? transferBlocker(e, pod.id) : null)
  }

  const candidates = useMemo(() => {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
    return employees
      .filter((e) => scope === 'all' || e.podId === pod.id)
      .filter((e) => terms.every((t) => `${e.name} ${e.id} ${e.designation}`.toLowerCase().includes(t)))
      .sort((a, b) => Number(a.podId !== pod.id) - Number(b.podId !== pod.id) || Number(a.status === 'inactive') - Number(b.status === 'inactive') || a.name.localeCompare(b.name))
  }, [employees, scope, query, pod.id])

  const chosen = employees.find((e) => e.id === selected)
  const blocker = selected ? blockerOf(selected) : null
  const reports = employees.filter((e) => e.podId === pod.id && e.id !== selected).length

  const save = async () => {
    if (!chosen) return setError('Select an employee.')
    setSaving(true)
    try {
      await podAssignmentService.setLead(pod.id, chosen.id)
      toast({ title: 'Pod lead updated', description: `${chosen.name} now leads Pod ${pod.name}.`, tone: 'success' })
      onClose()
    } catch (err) {
      setError(err instanceof PodAssignmentError ? err.message : 'Could not change the lead.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={current ? `Change lead · Pod ${pod.name}` : `Assign lead · Pod ${pod.name}`}
      description={current ? `Currently led by ${current.name}.` : 'This pod has no active lead.'}
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600">
          <Crown className="size-5" />
        </span>
      }
      footer={
        <>
          {(error || blocker) && (
            <p className="mr-auto self-center text-xs font-medium text-danger" role="alert">
              {error ?? blocker}
            </p>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving || !chosen || !!blocker}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />} Make pod lead
          </button>
        </>
      }
    >
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input type="search" className="input h-10 pl-9" placeholder="Search name, ID or role…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search employees" />
        </div>
        <div role="group" aria-label="Candidates" className="flex shrink-0 rounded-control border border-border bg-surface-muted p-0.5">
          {(['pod', 'all'] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={scope === s}
              onClick={() => setScope(s)}
              className={cn('rounded-lg px-3 text-xs font-semibold transition-all', scope === s ? 'bg-surface text-brand-600 shadow-card' : 'text-muted hover:text-foreground')}
            >
              {s === 'pod' ? 'This pod' : 'All employees'}
            </button>
          ))}
        </div>
      </div>
      <ul className="max-h-72 space-y-1.5 overflow-y-auto" role="radiogroup" aria-label="Lead candidates">
        {candidates.map((e) => {
          const b = blockerOf(e.id)
          const on = selected === e.id
          return (
            <li key={e.id}>
              <label
                className={cn('flex items-center gap-3 rounded-xl border p-2.5', b ? 'cursor-not-allowed opacity-60' : 'cursor-pointer', on ? 'border-brand-400 bg-brand-50' : 'border-border hover:bg-surface-muted/60')}
                title={b ?? undefined}
              >
                <input type="radio" name="pod-lead" className="accent-brand-600" checked={on} disabled={!!b} onChange={() => (setSelected(e.id), setError(null))} />
                <Avatar name={e.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{e.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {e.designation} · Pod {pods.find((p) => p.id === e.podId)?.name}
                    {e.status !== 'active' && ` · ${e.status === 'inactive' ? 'Inactive' : 'On leave'}`}
                  </span>
                </span>
                {current?.id === e.id && <span className="shrink-0 text-[11px] font-semibold text-amber-600">Current lead</span>}
              </label>
            </li>
          )
        })}
      </ul>
      {chosen && !blocker && (
        <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50/60 p-3 text-sm">
          <p className="font-medium">What changes</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted">
            {chosen.podId !== pod.id && <li>{chosen.name} moves to Pod {pod.name} (their brand assignments are kept).</li>}
            <li>{chosen.name}’s designation becomes Pod Lead.</li>
            {current && <li>{current.name} becomes a Senior Associate reporting to {chosen.name.split(' ')[0]}.</li>}
            <li>
              {reports} member{reports === 1 ? '' : 's'} of Pod {pod.name} will report to {chosen.name.split(' ')[0]}.
            </li>
          </ul>
        </div>
      )}
    </Modal>
  )
}
