import { Check, LoaderCircle, Search, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { useEmployees } from '@/hooks/useEmployees'
import { usePods } from '@/hooks/usePods'
import { EMPLOYMENT_STATUS } from '@/lib/workforce'
import { PodAssignmentError, podAssignmentService, transferBlocker } from '@/services/podAssignmentService'
import type { Pod } from '@/types/domain'
import { cn } from '@/utils/cn'

interface Props {
  pod: Pod
  open: boolean
  onClose: () => void
}

/** Adds existing employees from other pods (a transfer — each person keeps one primary pod). */
export function AddMembersModal({ open, ...rest }: Props) {
  if (!open) return null
  return <Content {...rest} />
}

function Content({ pod, onClose }: Omit<Props, 'open'>) {
  const toast = useToast()
  const employees = useEmployees()
  const pods = usePods()
  const [query, setQuery] = useState('')
  const [fromPod, setFromPod] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const candidates = useMemo(() => {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
    return employees
      .filter((e) => e.podId !== pod.id && (!fromPod || e.podId === fromPod))
      .filter((e) => terms.every((t) => `${e.name} ${e.id} ${e.designation}`.toLowerCase().includes(t)))
      .sort((a, b) => Number(a.status === 'inactive') - Number(b.status === 'inactive') || a.name.localeCompare(b.name))
  }, [employees, pod.id, fromPod, query])

  const save = async () => {
    if (selected.length === 0) return setError('Select at least one employee.')
    setSaving(true)
    try {
      await podAssignmentService.transfer(selected, pod.id)
      toast({ title: 'Members added', description: `${selected.length} employee${selected.length > 1 ? 's' : ''} moved to Pod ${pod.name}. Brand assignments were kept.`, tone: 'success' })
      onClose()
    } catch (err) {
      setError(err instanceof PodAssignmentError ? err.message : 'Could not add members.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={`Add members · Pod ${pod.name}`}
      description="Employees have one primary pod, so adding someone moves them out of their current pod. They report to this pod's lead."
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <UserPlus className="size-5" />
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
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving || selected.length === 0}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />} Add to pod
          </button>
        </>
      }
    >
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input type="search" className="input h-10 pl-9" placeholder="Search name, ID or role…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search employees" />
        </div>
        <select className="input h-10 sm:w-48" value={fromPod} onChange={(e) => setFromPod(e.target.value)} aria-label="From pod">
          <option value="">All other pods</option>
          {pods
            .filter((p) => p.id !== pod.id)
            .map((p) => (
              <option key={p.id} value={p.id}>
                Pod {p.name}
              </option>
            ))}
        </select>
      </div>
      {candidates.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">No employees match.</p>
      ) : (
        <ul className="max-h-80 space-y-1.5 overflow-y-auto" aria-label="Employees">
          {candidates.map((e) => {
            const blocker = transferBlocker(e, pod.id)
            const on = selected.includes(e.id)
            const from = pods.find((p) => p.id === e.podId)
            return (
              <li key={e.id}>
                <label
                  className={cn(
                    'flex items-center gap-3 rounded-xl border p-2.5 transition-colors',
                    blocker ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                    on ? 'border-brand-400 bg-brand-50' : 'border-border hover:bg-surface-muted/60',
                  )}
                  title={blocker ?? undefined}
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-brand-600"
                    checked={on}
                    disabled={!!blocker}
                    onChange={() => {
                      setSelected((s) => (on ? s.filter((x) => x !== e.id) : [...s, e.id]))
                      setError(null)
                    }}
                  />
                  <Avatar name={e.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{e.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {e.id} · {e.designation} · Pod {from?.name ?? '—'}
                    </span>
                  </span>
                  {blocker ? (
                    <span className="shrink-0 text-[11px] font-medium text-warning">Leads Pod {from?.name}</span>
                  ) : (
                    e.status !== 'active' && <span className="shrink-0 text-[11px] text-muted">{EMPLOYMENT_STATUS[e.status].label}</span>
                  )}
                </label>
              </li>
            )
          })}
        </ul>
      )}
    </Modal>
  )
}
