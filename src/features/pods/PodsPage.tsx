import { Boxes, Download, Plus, SearchX } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/toast-context'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { usePods } from '@/hooks/usePods'
import { ROUTES } from '@/lib/navigation'
import { POD_STATUS } from '@/lib/pods'
import { getCoverageMap } from '@/services/coverageService'
import { getPodAvailability, getPodOverview } from '@/services/podMetrics'
import type { Pod } from '@/types/domain'
import { downloadCsv } from '@/utils/exportCsv'
import { PodAnalytics } from './components/PodAnalytics'
import { PodStats } from './components/PodStats'
import { PodTable } from './components/PodTable'
import { PodToolbar } from './components/PodToolbar'
import { filterPods, sortPods } from './directory'
import { usePodDialogs } from './hooks/usePodDialogs'
import { usePodDirectoryState } from './hooks/usePodDirectoryState'
import { useLeaves } from '@/hooks/useLeaves'
import { useRosterPlans } from '@/hooks/useRoster'

export default function PodsPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const pods = usePods()
  const brands = useBrands()
  const employees = useEmployees()
  // Approved leave changes availability; re-derive when leave records change.
  const leaveRecords = useLeaves()
  const rosterPlans = useRosterPlans()
  const processes = useProcesses()
  const directory = usePodDirectoryState()
  const { filters, sort } = directory

  const dialogs = usePodDialogs({ onSaved: (pod, mode) => mode === 'create' && navigate(`${ROUTES.pods}/${pod.id}?tab=team`) })

  // Brand coverage is computed once and shared by every pod row and chart.
  const { rows, availability } = useMemo(() => {
    const coverageMap = getCoverageMap(brands, employees)
    return {
      rows: pods.map((pod) => getPodOverview(pod, employees, brands, coverageMap)),
      availability: new Map(pods.map((pod) => [pod.id, getPodAvailability(pod, employees, brands, coverageMap)])),
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- leave records and saved rosters feed availability via rosterService
  }, [pods, brands, employees, leaveRecords, rosterPlans])

  const results = useMemo(() => sortPods(filterPods(rows, filters), sort), [rows, filters, sort])
  const open = (p: Pod) => navigate(`${ROUTES.pods}/${p.id}`)
  const shortName = (id: string) => processes.find((p) => p.id === id)?.shortName ?? id

  const exportCsv = () => {
    downloadCsv(`rostrix-pods-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Pod ID', 'Pod', 'Status', 'Pod lead', 'Lead email', 'Members', 'Active', 'On leave today', 'Inactive', 'Brands', 'Processes', 'Coverage, next 14 days (%)', 'Issues'],
      ...results.map((o) => [
        o.pod.code,
        o.pod.name,
        POD_STATUS[o.pod.status].label,
        o.lead?.name ?? 'None',
        o.lead?.email,
        o.members.length,
        o.active.length,
        o.onLeave.length,
        o.inactive.length,
        o.brands.map((b) => b.name).join('; '),
        o.processIds.map(shortName).join('; '),
        o.coverage ?? 'Not tracked',
        o.issues.join('; '),
      ]),
    ])
    toast({ title: 'Pods exported', description: `${results.length} pods exported to CSV.`, tone: 'success' })
  }

  return (
    <div className="page">
      <PageHeader
        title="Pods & Teams"
        description="Organise people into pods, assign leads, allocate brands and processes, and track team availability."
        actions={
          <>
            <button type="button" className="btn btn-secondary h-10 rounded-xl shadow-card" onClick={exportCsv} disabled={results.length === 0}>
              <Download className="size-4" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button
              type="button"
              onClick={dialogs.openCreate}
              className="btn btn-primary h-10 rounded-xl bg-linear-to-r from-brand-600 to-violet-600 shadow-md shadow-brand-600/25 hover:from-brand-700 hover:to-violet-700"
            >
              <Plus className="size-4" />
              Add pod
            </button>
          </>
        }
      />

      <PodStats rows={rows} attentionActive={filters.health === 'attention'} onToggleAttention={() => directory.setFilter('health', filters.health === 'attention' ? '' : 'attention')} />

      <section className="card overflow-hidden">
        <PodToolbar filters={filters} sort={sort} activeFilterCount={directory.activeFilterCount} onFilter={directory.setFilter} onSort={directory.setSort} onClear={directory.clearFilters} />
        {pods.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title="No pods yet"
            description="Create a pod and assign a lead to start organising your team."
            action={
              <button type="button" className="btn btn-primary" onClick={dialogs.openCreate}>
                <Plus className="size-4" /> Add pod
              </button>
            }
          />
        ) : results.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No pods match your filters"
            description="Try a different search term or remove some filters."
            action={
              <button type="button" className="btn btn-secondary" onClick={directory.clearFilters}>
                Clear all filters
              </button>
            }
          />
        ) : (
          <PodTable rows={results} onView={open} onEdit={dialogs.openEdit} onDelete={dialogs.openDelete} />
        )}
        {results.length > 0 && (
          <p className="border-t border-border px-5 py-3.5 text-xs text-muted">
            Showing <strong className="text-foreground">{results.length}</strong> of {pods.length} pods
          </p>
        )}
      </section>

      {rows.length > 0 && <PodAnalytics rows={rows} availability={availability} />}

      {dialogs.dialogs}
    </div>
  )
}
