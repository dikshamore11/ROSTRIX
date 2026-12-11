import { Download, Layers, Plus, SearchX } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/toast-context'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { describeSchedule } from '@/lib/brands'
import { ROUTES } from '@/lib/navigation'
import { PROCESS_CATEGORY, PROCESS_PRIORITY, PROCESS_STATUS } from '@/lib/processes'
import { getCoverageMap, getProcessOverview, PROCESS_COVERAGE_STATUS } from '@/services/coverageService'
import type { Process } from '@/types/domain'
import { downloadCsv } from '@/utils/exportCsv'
import { ProcessStats } from './components/ProcessStats'
import { ProcessTable } from './components/ProcessTable'
import { ProcessToolbar } from './components/ProcessToolbar'
import { filterProcesses, sortProcesses, type ProcessRow } from './directory'
import { useProcessDialogs } from './hooks/useProcessDialogs'
import { useProcessDirectoryState } from './hooks/useProcessDirectoryState'
import { useLeaves } from '@/hooks/useLeaves'
import { useRosterPlans } from '@/hooks/useRoster'

export default function ProcessesPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const processes = useProcesses()
  const brands = useBrands()
  const employees = useEmployees()
  // Approved leave changes availability; re-derive when leave records change.
  const leaveRecords = useLeaves()
  const rosterPlans = useRosterPlans()
  const directory = useProcessDirectoryState()
  const { filters, sort } = directory

  const dialogs = useProcessDialogs({
    onSaved: (process, mode) => mode === 'create' && navigate(`${ROUTES.processes}/${process.id}`),
  })

  // Brand coverage is computed once and shared by every process row.
  const rows: ProcessRow[] = useMemo(() => {
    const coverageMap = getCoverageMap(brands, employees)
    return processes.map((process) => ({ process, overview: getProcessOverview(process.id, process.status === 'active', brands, employees, coverageMap) }))
  // eslint-disable-next-line react-hooks/exhaustive-deps -- leave records and saved rosters feed availability via rosterService
  }, [processes, brands, employees, leaveRecords, rosterPlans])

  const results = useMemo(() => sortProcesses(filterProcesses(rows, filters), sort), [rows, filters, sort])
  const open = (p: Process) => navigate(`${ROUTES.processes}/${p.id}`)

  const exportCsv = () => {
    downloadCsv(`rostrix-processes-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Code', 'Process', 'Category', 'Type', 'Status', 'Priority', 'Default min staff', 'Brands (min staff · calendar)', 'Required per day', 'Assigned employees', 'Coverage, next 14 days (%)', 'Coverage status'],
      ...results.map(({ process: p, overview: o }) => [
        p.shortName,
        p.name,
        PROCESS_CATEGORY[p.category].label,
        p.custom ? 'Custom' : 'Standard',
        PROCESS_STATUS[p.status].label,
        PROCESS_PRIORITY[p.priority].label,
        p.defaultMinStaff,
        o.links.map((l) => `${l.brand.name} (${l.coverage.minStaff} · ${describeSchedule(l.coverage.schedule)})`).join('; '),
        o.requiredPerDay,
        o.assigned.map((e) => e.name).join('; '),
        o.percent ?? 'Not tracked',
        PROCESS_COVERAGE_STATUS[o.status].label,
      ]),
    ])
    toast({ title: 'Processes exported', description: `${results.length} processes exported to CSV.`, tone: 'success' })
  }

  return (
    <div className="page">
      <PageHeader
        title="Process Management"
        description="Define the work your teams do, which brands run it, who is assigned and how well it is covered."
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
              Add process
            </button>
          </>
        }
      />

      <ProcessStats rows={rows} attentionActive={filters.coverage === 'attention'} onToggleAttention={() => directory.setFilter('coverage', filters.coverage === 'attention' ? '' : 'attention')} />

      <section className="card overflow-hidden">
        <ProcessToolbar filters={filters} sort={sort} activeFilterCount={directory.activeFilterCount} onFilter={directory.setFilter} onSort={directory.setSort} onClear={directory.clearFilters} />

        {processes.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="No processes yet"
            description="Create a process, then assign it to brands and employees."
            action={
              <button type="button" className="btn btn-primary" onClick={dialogs.openCreate}>
                <Plus className="size-4" /> Add process
              </button>
            }
          />
        ) : results.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No processes match your filters"
            description="Try a different search term or remove some filters."
            action={
              <button type="button" className="btn btn-secondary" onClick={directory.clearFilters}>
                Clear all filters
              </button>
            }
          />
        ) : (
          <ProcessTable rows={results} onView={open} onEdit={dialogs.openEdit} onDelete={dialogs.openDelete} />
        )}

        {results.length > 0 && (
          <p className="border-t border-border px-5 py-3.5 text-xs text-muted">
            Showing <strong className="text-foreground">{results.length}</strong> of {processes.length} processes
          </p>
        )}
      </section>

      {dialogs.dialogs}
    </div>
  )
}
