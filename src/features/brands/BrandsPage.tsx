import { Building, Download, Plus, RotateCcw, SearchX } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/toast-context'
import { useBrands } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import { processesFor } from '@/lib/assignments'
import { BRAND_STATUS, describeSchedule, HOLIDAY_POLICY } from '@/lib/brands'
import { ROUTES } from '@/lib/navigation'
import { assignmentService } from '@/services/assignmentService'
import { findPod, findProcess } from '@/services/catalogService'
import { getBrandCoverage } from '@/services/coverageService'
import type { Brand } from '@/types/domain'
import { downloadCsv } from '@/utils/exportCsv'
import { BrandGrid } from './components/BrandGrid'
import { BrandStats } from './components/BrandStats'
import { BrandTable } from './components/BrandTable'
import { BrandToolbar } from './components/BrandToolbar'
import { filterBrands, sortBrands, type BrandRow, type BrandViewMode } from './directory'
import { useBrandDialogs } from './hooks/useBrandDialogs'
import { useBrandDirectoryState } from './hooks/useBrandDirectoryState'
import { useLeaves } from '@/hooks/useLeaves'
import { useRosterPlans } from '@/hooks/useRoster'

const PAGE_SIZE: Record<BrandViewMode, number> = { table: 10, grid: 9 }

export default function BrandsPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const brands = useBrands()
  const employees = useEmployees()
  // Approved leave changes availability; re-derive when leave records change.
  const leaveRecords = useLeaves()
  const rosterPlans = useRosterPlans()
  const directory = useBrandDirectoryState()
  const { filters, sort, page, setPage } = directory
  const [view, setView] = useLocalStorage<BrandViewMode>('rostrix:brands:view', 'table')
  const [resetOpen, setResetOpen] = useState(false)

  const dialogs = useBrandDialogs({
    onSaved: (brand, mode) => mode === 'create' && navigate(`${ROUTES.brands}/${brand.id}?tab=employees`),
  })

  // One coverage computation per brand, shared by stats, table and grid.
  const rows: BrandRow[] = useMemo(
    () =>
      brands.map((brand) => ({
        brand,
        coverage: getBrandCoverage(brand, employees),
        staff: employees.filter((e) => e.status !== 'inactive' && processesFor(e, brand.id).length > 0),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leave records and saved rosters feed availability via rosterService
    [brands, employees, leaveRecords, rosterPlans],
  )

  const results = useMemo(() => sortBrands(filterBrands(rows, filters), sort), [rows, filters, sort])
  const pageSize = PAGE_SIZE[view]
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visible = results.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  useEffect(() => {
    if (page > pageCount) setPage(pageCount)
  }, [page, pageCount, setPage])

  const open = (b: Brand) => navigate(`${ROUTES.brands}/${b.id}`)

  const exportCsv = () => {
    downloadCsv(`rostrix-brands-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Brand ID', 'Brand', 'Industry', 'Status', 'Pod', 'Operating calendar', 'Holiday policy', 'Min daily coverage', 'Processes (min staff)', 'Assigned employees', 'Coverage, next 14 days (%)', 'Understaffed processes'],
      ...results.map(({ brand, coverage, staff }) => [
        brand.id,
        brand.name,
        brand.industry,
        BRAND_STATUS[brand.status].label,
        findPod(brand.podId)?.name,
        describeSchedule(brand.schedule),
        HOLIDAY_POLICY[brand.schedule.holidayPolicy].label,
        brand.minDailyCoverage,
        brand.processes.map((r) => `${findProcess(r.processId)?.shortName ?? r.processId} (${r.minStaff})`).join('; '),
        staff.length,
        coverage.percent ?? 'Not tracked',
        coverage.understaffed.map((p) => findProcess(p.processId)?.shortName).join('; '),
      ]),
    ])
    toast({ title: 'Brands exported', description: `${results.length} brands exported to CSV.`, tone: 'success' })
  }

  const resetData = async () => {
    await assignmentService.resetDemoWorkspace()
    setResetOpen(false)
    directory.clearFilters()
    toast({ title: 'Sample data restored', description: 'Brands, processes and employees were reset to the demo data.', tone: 'success' })
  }

  return (
    <div className="page">
      <PageHeader
        title="Brand Management"
        description="Manage D2C brands, their processes, operating rules and staffing coverage."
        actions={
          <>
            <button type="button" className="btn btn-ghost h-10" onClick={() => setResetOpen(true)} title="Restore the original demo brands">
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
              <Plus className="size-4" />
              Add brand
            </button>
          </>
        }
      />

      <BrandStats rows={rows} attentionActive={filters.attention === '1'} onToggleAttention={() => directory.setFilter('attention', filters.attention ? '' : '1')} />

      <section className="card overflow-hidden">
        <BrandToolbar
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

        {brands.length === 0 ? (
          <EmptyState
            icon={Building}
            title="No brands yet"
            description="Add your first brand or restore the sample brands."
            action={
              <button type="button" className="btn btn-primary" onClick={dialogs.openCreate}>
                <Plus className="size-4" /> Add brand
              </button>
            }
          />
        ) : results.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No brands match your filters"
            description="Try a different search term or remove some filters."
            action={
              <button type="button" className="btn btn-secondary" onClick={directory.clearFilters}>
                Clear all filters
              </button>
            }
          />
        ) : view === 'table' ? (
          <BrandTable rows={visible} onView={open} onEdit={dialogs.openEdit} onDelete={dialogs.openDelete} />
        ) : (
          <BrandGrid rows={visible} onView={open} onEdit={dialogs.openEdit} onDelete={dialogs.openDelete} />
        )}

        {results.length > 0 && (
          <div className="border-t border-border px-5 py-3.5">
            <Pagination page={currentPage} pageSize={pageSize} total={results.length} onChange={setPage} itemLabel="brands" />
          </div>
        )}
      </section>

      {dialogs.dialogs}

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Restore sample data?"
        description="Brands, processes and employee assignments reference each other, so all three are restored together."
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
          You currently have <strong className="text-foreground">{brands.length}</strong> brands and <strong className="text-foreground">{employees.length}</strong> employees.
          After restoring you will have 12 sample D2C brands, 5 processes and 34 employees.
        </p>
      </Modal>
    </div>
  )
}
