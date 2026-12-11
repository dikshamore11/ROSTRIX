import { Download, RotateCcw, SearchX, UserPlus, UsersRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { PageHeader } from '@/components/shared/PageHeader'
import { useToast } from '@/components/ui/toast-context'
import { useEmployees } from '@/hooks/useEmployees'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import { ROUTES } from '@/lib/navigation'
import { EMPLOYMENT_STATUS, formatWeeklyOff, SHIFTS } from '@/lib/workforce'
import { findBrand, findPod, findProcess } from '@/services/catalogService'
import { assignmentService } from '@/services/assignmentService'
import type { Employee, EmploymentStatus } from '@/types/domain'
import { downloadCsv } from '@/utils/exportCsv'
import { DirectoryToolbar } from './components/DirectoryToolbar'
import { EmployeeGrid } from './components/EmployeeGrid'
import { EmployeeStats } from './components/EmployeeStats'
import { EmployeeTable } from './components/EmployeeTable'
import { filterEmployees, sortEmployees, type ViewMode } from './directory'
import { useDirectoryState } from './hooks/useDirectoryState'
import { useEmployeeDialogs } from './hooks/useEmployeeDialogs'
import { useLeaves } from '@/hooks/useLeaves'
import { useRosterPlans } from '@/hooks/useRoster'

const PAGE_SIZE: Record<ViewMode, number> = { table: 10, grid: 12 }

export default function EmployeesPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const employees = useEmployees()
  // Approved leave changes availability; re-derive when leave records change.
  const leaveRecords = useLeaves()
  const rosterPlans = useRosterPlans()
  const directory = useDirectoryState()
  const { filters, sort, page, setPage } = directory
  const [view, setView] = useLocalStorage<ViewMode>('rostrix:employees:view', 'table')
  const [resetOpen, setResetOpen] = useState(false)

  const dialogs = useEmployeeDialogs()

  // eslint-disable-next-line react-hooks/exhaustive-deps -- leave records and saved rosters feed availability via rosterService
  const results = useMemo(() => sortEmployees(filterEmployees(employees, filters), sort), [employees, filters, sort, leaveRecords, rosterPlans])
  const pageSize = PAGE_SIZE[view]
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visible = results.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  // Keep the URL page in range after deletions / filter changes.
  useEffect(() => {
    if (page > pageCount) setPage(pageCount)
  }, [page, pageCount, setPage])

  const view_ = (e: Employee) => navigate(`${ROUTES.employees}/${e.id}`)

  const exportCsv = () => {
    downloadCsv(`rostrix-employees-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Employee ID', 'Name', 'Email', 'Phone', 'Designation', 'Pod', 'Primary process', 'Brand assignments', 'Shift', 'Weekly off', 'Joining date', 'Status', 'Location'],
      ...results.map((e) => [
        e.id,
        e.name,
        e.email,
        e.phone,
        e.designation,
        findPod(e.podId)?.name,
        findProcess(e.processIds[0])?.name,
        e.assignments.map((a) => `${findBrand(a.brandId)?.name ?? a.brandId} (${a.processIds.map((p) => findProcess(p)?.shortName ?? p).join('+')})`).join('; '),
        SHIFTS[e.shift].label,
        formatWeeklyOff(e.weeklyOff),
        e.joiningDate,
        EMPLOYMENT_STATUS[e.status].label,
        e.location,
      ]),
    ])
    toast({ title: 'Directory exported', description: `${results.length} employees exported to CSV.`, tone: 'success' })
  }

  const resetData = async () => {
    await assignmentService.resetDemoWorkspace()
    setResetOpen(false)
    directory.clearFilters()
    toast({ title: 'Sample data restored', description: 'Employees, brands and processes were reset to the original demo data.', tone: 'success' })
  }

  return (
    <div className="page">
      <PageHeader
        title="Employee Management"
        description="Manage your workforce, assignments and availability."
        actions={
          <>
            <button type="button" className="btn btn-ghost h-10" onClick={() => setResetOpen(true)} title="Restore the original demo employees">
              <RotateCcw className="size-4" />
              <span className="hidden md:inline">Reset demo data</span>
            </button>
            <button type="button" className="btn btn-secondary h-10 rounded-xl shadow-card" onClick={exportCsv} disabled={results.length === 0}>
              <Download className="size-4" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button
              type="button"
              onClick={dialogs.openCreate}
              className="btn btn-primary h-10 rounded-xl bg-linear-to-r from-brand-600 to-violet-600 shadow-md shadow-brand-600/25 hover:from-brand-700 hover:to-violet-700"
            >
              <UserPlus className="size-4" />
              Add employee
            </button>
          </>
        }
      />

      <EmployeeStats employees={employees} activeStatus={filters.status} onSelect={(s: EmploymentStatus | '') => directory.setFilter('status', s)} />

      <section className="card overflow-hidden">
        <DirectoryToolbar
          filters={filters}
          sort={sort}
          view={view}
          activeFilterCount={directory.activeFilterCount}
          onFilter={directory.setFilter}
          onSort={directory.setSort}
          onView={(v) => {
            setView(v)
            setPage(1)
          }}
          onClear={directory.clearFilters}
        />

        {employees.length === 0 ? (
          <EmptyState
            icon={UsersRound}
            title="No employees yet"
            description="Add your first employee or restore the sample workforce."
            action={
              <button type="button" className="btn btn-primary" onClick={dialogs.openCreate}>
                <UserPlus className="size-4" /> Add employee
              </button>
            }
          />
        ) : results.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No employees match your filters"
            description="Try a different search term or remove some filters."
            action={
              <button type="button" className="btn btn-secondary" onClick={directory.clearFilters}>
                Clear all filters
              </button>
            }
          />
        ) : view === 'table' ? (
          <EmployeeTable employees={visible} onView={view_} onEdit={dialogs.openEdit} onDelete={dialogs.openDelete} />
        ) : (
          <EmployeeGrid employees={visible} onView={view_} onEdit={dialogs.openEdit} onDelete={dialogs.openDelete} />
        )}

        {results.length > 0 && (
          <div className="border-t border-border px-5 py-3.5">
            <Pagination page={currentPage} pageSize={pageSize} total={results.length} onChange={setPage} itemLabel="employees" />
          </div>
        )}
      </section>

      {dialogs.dialogs}

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Restore sample data?"
        description="All employee, brand and process changes saved in this browser will be replaced with the original demo data."
        icon={
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning/15 text-warning">
            <RotateCcw className="size-5" />
          </span>
        }
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setResetOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void resetData()}>
              Restore sample data
            </button>
          </>
        }
      >
        <p className="text-sm text-muted">
          You currently have <strong className="text-foreground">{employees.length}</strong> employees. After restoring you will have 34 sample
          employees across 4 pods and 12 D2C brands.
        </p>
      </Modal>
    </div>
  )
}
