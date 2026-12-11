import { ArrowRightLeft, Crown, Search, UserMinus, UserPlus, UsersRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/Select'
import { ProcessBadge } from '@/features/brands/components/ProcessBadge'
import { ROUTES } from '@/lib/navigation'
import { EMPLOYMENT_STATUS, EMPLOYMENT_STATUSES } from '@/lib/workforce'
import type { PodOverview } from '@/services/podMetrics'
import type { Brand, Employee } from '@/types/domain'
import { cn } from '@/utils/cn'

interface Props {
  overview: PodOverview
  brands: Brand[]
  employees: Employee[]
  onAddMembers: () => void
  onTransfer: (e: Employee) => void
  onRemove: (e: Employee) => void
  onMakeLead: (e: Employee) => void
}

const TH = 'px-3 py-3 font-medium whitespace-nowrap'
const ICON = 'grid size-8 place-items-center rounded-lg text-muted transition-colors disabled:opacity-40 disabled:hover:bg-transparent'

export function TeamTab({ overview: o, brands, employees, onAddMembers, onTransfer, onRemove, onMakeLead }: Props) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const inactivePod = o.pod.status === 'inactive'

  const rows = useMemo(() => {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
    return o.members
      .filter((e) => !status || e.status === status)
      .filter((e) => terms.every((t) => `${e.name} ${e.id} ${e.designation}`.toLowerCase().includes(t)))
      .sort((a, b) => Number(b.id === o.lead?.id) - Number(a.id === o.lead?.id) || a.name.localeCompare(b.name))
  }, [o.members, o.lead, query, status])

  const brandOf = (id: string) => brands.find((b) => b.id === id)
  const nameOf = (id: string | null) => (id ? employees.find((e) => e.id === id)?.name : undefined)

  return (
    <section className="card overflow-hidden">
      <header className="flex flex-col gap-3 border-b border-border px-5 py-4 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <h2 className="section-title">Team members</h2>
          <p className="section-subtitle">
            {o.members.length} people · each has Pod {o.pod.name} as their one primary pod
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" className="input h-9 pl-9 sm:w-56" placeholder="Search members…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search members" />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter members by status" className="h-9 sm:w-40">
            <option value="">All statuses</option>
            {EMPLOYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {EMPLOYMENT_STATUS[s].label}
              </option>
            ))}
          </Select>
          <button type="button" className="btn btn-primary h-9" onClick={onAddMembers} disabled={inactivePod} title={inactivePod ? 'Activate the pod to add members' : undefined}>
            <UserPlus className="size-4" /> Add members
          </button>
        </div>
      </header>

      {o.members.length === 0 ? (
        <EmptyState icon={UsersRound} title="No members yet" description="Add existing employees to this pod." />
      ) : rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted">No members match.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
                <th scope="col" className={`${TH} pl-5`}>Employee</th>
                <th scope="col" className={TH}>Status</th>
                <th scope="col" className={TH}>Brand &amp; process responsibilities</th>
                <th scope="col" className={TH}>Reports to</th>
                <th scope="col" className={`${TH} pr-5 text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((e) => {
                const isLead = e.id === o.lead?.id
                return (
                  <tr key={e.id}>
                    <td className="py-3 pr-3 pl-5">
                      <Link to={`${ROUTES.employees}/${e.id}`} className="flex items-center gap-2.5 hover:text-brand-700">
                        <Avatar name={e.name} size="sm" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 font-medium">
                            <span className="truncate">{e.name}</span>
                            {isLead && <Crown className="size-3.5 shrink-0 text-amber-500" aria-label="Pod lead" />}
                          </span>
                          <span className="block truncate text-xs text-muted">
                            {e.id} · {e.designation}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={EMPLOYMENT_STATUS[e.status].tone} dot>
                        {EMPLOYMENT_STATUS[e.status].label}
                      </Badge>
                    </td>
                    <td className="px-3 py-3">
                      {e.assignments.length === 0 ? (
                        <span className="text-xs text-muted">No brand assignments</span>
                      ) : (
                        <ul className="space-y-1">
                          {e.assignments.map((a) => {
                            const b = brandOf(a.brandId)
                            const crossPod = b && b.podId !== o.pod.id
                            return (
                              <li key={a.brandId} className="flex flex-wrap items-center gap-1.5 text-xs">
                                <Link to={`${ROUTES.brands}/${a.brandId}`} className={cn('font-medium hover:text-brand-700', crossPod && 'text-muted')}>
                                  {b?.name ?? a.brandId}
                                </Link>
                                {a.processIds.map((p) => (
                                  <ProcessBadge key={p} processId={p} />
                                ))}
                                {crossPod && <span className="text-[10px] text-muted">(other pod)</span>}
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs">{isLead ? <span className="text-muted">Operations</span> : (nameOf(e.podLeadId) ?? <span className="text-warning">Unassigned</span>)}</td>
                    <td className="py-3 pr-5 pl-3">
                      <div className="flex justify-end gap-0.5">
                        <button
                          type="button"
                          className={cn(ICON, 'hover:bg-amber-50 hover:text-amber-600')}
                          onClick={() => onMakeLead(e)}
                          disabled={isLead || e.status === 'inactive' || inactivePod}
                          title={isLead ? 'Already the lead' : e.status === 'inactive' ? 'Inactive employees can’t lead a pod' : 'Make pod lead'}
                          aria-label={`Make ${e.name} pod lead`}
                        >
                          <Crown className="size-4" />
                        </button>
                        <button
                          type="button"
                          className={cn(ICON, 'hover:bg-brand-50 hover:text-brand-600')}
                          onClick={() => onTransfer(e)}
                          disabled={isLead}
                          title={isLead ? 'Assign a new lead before transferring the current one' : 'Transfer to another pod'}
                          aria-label={`Transfer ${e.name}`}
                        >
                          <ArrowRightLeft className="size-4" />
                        </button>
                        <button
                          type="button"
                          className={cn(ICON, 'hover:bg-danger/10 hover:text-danger')}
                          onClick={() => onRemove(e)}
                          disabled={isLead}
                          title={isLead ? 'Assign a new lead before removing the current one' : 'Remove from pod'}
                          aria-label={`Remove ${e.name} from pod`}
                        >
                          <UserMinus className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
