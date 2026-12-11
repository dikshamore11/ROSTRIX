import { Building2, CalendarDays, CalendarOff, Download, FileText, Printer, RotateCcw, Sparkles, UserCheck, Users, Workflow, type LucideIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { SectionCard } from '@/components/ui/SectionCard'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/toast-context'
import { ConfirmDialog, type ConfirmRequest } from '@/features/brands/components/ConfirmDialog'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { useLeaves, useLeaveTypes } from '@/hooks/useLeaves'
import { usePods } from '@/hooks/usePods'
import { useSettings } from '@/hooks/useSettings'
import { filterEmployees, presetRange } from '@/services/analyticsService'
import {
  buildReport,
  defaultReportParams,
  REPORT_TYPES,
  reportActivity,
  reportDefinition,
  reportFilename,
  reportHistoryService,
  reportParamsError,
  reportToCsv,
  type ReportData,
  type ReportHistoryEntry,
  type ReportParams,
  type ReportResult,
  type ReportType,
} from '@/services/reportService'
import { cn } from '@/utils/cn'
import { downloadCsv } from '@/utils/exportCsv'
import { ReportChart } from './components/ReportChart'
import { ReportHistory } from './components/ReportHistory'
import { ReportOverview } from './components/ReportOverview'
import { PrintTable, ReportTable } from './components/ReportTable'
import { useReportHistory } from './hooks/useReportHistory'
import { useReportView } from './hooks/useReportView'

const ICONS: Record<ReportType, LucideIcon> = {
  employees: Users,
  roster: CalendarDays,
  attendance: UserCheck,
  leave: CalendarOff,
  brand_staffing: Building2,
  process_staffing: Workflow,
}

const isType = (v: string | null): v is ReportType => REPORT_TYPES.some((t) => t.id === v)

export default function ReportsPage() {
  const toast = useToast()
  const settings = useSettings()
  const [search, setSearch] = useSearchParams()
  const initialType = search.get('type')
  const [params, setParams] = useState<ReportParams>(() => defaultReportParams(isType(initialType) ? initialType : 'employees'))
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)

  const employees = useEmployees()
  const brands = useBrands()
  const processes = useProcesses()
  const pods = usePods()
  const leaves = useLeaves()
  const leaveTypes = useLeaveTypes()

  const history = useReportHistory()
  const stats = useMemo(() => reportActivity(history), [history])

  const error = reportParamsError(params)
  const target = settings.roster.coverageTarget
  const data: ReportData = useMemo(() => ({ employees, brands, processes, pods, leaves, leaveTypes }), [employees, brands, processes, pods, leaves, leaveTypes])
  const result = useMemo(
    () => (error ? null : buildReport(params, data)),
    // `target` keeps staffing summaries in step with the coverage-target setting (read via a live binding).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params, error, data, target],
  )

  const def = reportDefinition(params.type)
  const set = (patch: Partial<ReportParams>) => setParams((p) => ({ ...p, ...patch }))
  const selectType = (type: ReportType) => {
    setParams((p) => ({ ...p, type, status: '' }))
    setSearch(type === 'employees' ? {} : { type }, { replace: true })
  }

  const brandOptions = brands.filter((b) => !params.podId || b.podId === params.podId)
  const brand = brands.find((b) => b.id === params.brandId)
  const processOptions = processes.filter((p) => !brand || brand.processes.some((r) => r.processId === p.id))
  const employeeOptions = useMemo(
    () => filterEmployees(employees, { podId: params.podId, brandId: params.brandId, processId: params.processId }).sort((a, b) => a.name.localeCompare(b.name)),
    [employees, params.podId, params.brandId, params.processId],
  )
  const filtersActive = Boolean(params.podId || params.brandId || params.processId || params.status || (def.employeeFilter && params.employeeId))

  /** Loads a saved report's filters into the builder. */
  const open = (h: ReportHistoryEntry, quiet = false) => {
    setParams({ ...defaultReportParams(), ...h.params })
    setSearch(h.params.type === 'employees' ? {} : { type: h.params.type }, { replace: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
    if (!quiet) toast({ title: 'Report reopened', description: `${h.title} · ${h.scope}`, tone: 'info' })
  }

  /** Rebuilds a saved report with today's data, or explains why it can't. */
  const rebuild = (h: ReportHistoryEntry) => {
    const p = { ...defaultReportParams(), ...h.params }
    const err = reportParamsError(p)
    if (err) {
      toast({ title: 'Report cannot be rebuilt', description: err, tone: 'error' })
      return null
    }
    return { p, res: buildReport(p, data) }
  }

  const regenerate = (h: ReportHistoryEntry) => {
    const built = rebuild(h)
    if (!built) return
    open(h, true)
    reportHistoryService.add(built.p, built.res, 'generated')
    toast({ title: 'Report regenerated', description: `${built.res.title} · ${built.res.rows.length} rows with current data`, tone: 'success' })
  }

  const downloadEntry = (h: ReportHistoryEntry) => {
    const built = rebuild(h)
    if (!built) return
    downloadCsv(reportFilename(built.p), reportToCsv(built.res, settings.organisation.name))
    reportHistoryService.add(built.p, built.res, 'csv')
    toast({ title: 'Report downloaded', description: `${built.res.rows.length} rows saved as CSV.`, tone: 'success' })
  }

  return (
    <div className="page">
      <PageHeader title="Reports" description="Build, preview, export and print workforce reports from live data. Every generated, downloaded and printed report is kept in the report history." />

      <ReportOverview stats={stats} recent={history.slice(0, 5)} onOpen={(h) => open(h)} />

      <div className="print:hidden">
        <h2 className="sr-only">Report type</h2>
        <div role="radiogroup" aria-label="Report type" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {REPORT_TYPES.map((t) => {
            const Icon = ICONS[t.id]
            const active = t.id === params.type
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => selectType(t.id)}
                className={cn(
                  'card card-interactive flex items-start gap-3 p-4 text-left',
                  active && 'border-brand-300 bg-linear-to-br from-brand-50 via-white to-violet-50 ring-2 ring-brand-200',
                )}
              >
                <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl ring-1', active ? 'bg-brand-600 text-white ring-brand-600' : 'bg-brand-50 text-brand-600 ring-brand-100')}>
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{t.label}</span>
                  <span className="mt-0.5 block text-xs text-muted">{t.description}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="space-y-4">
        <div className="min-w-0 space-y-4">
          <section className="card p-4 print:hidden" aria-label="Report filters">
            <div className="flex flex-wrap items-end gap-3">
              {def.period === 'range' && (
                <>
                  <label className="text-xs font-medium text-muted">
                    From
                    <input type="date" className={cn('input mt-1 w-40', error && 'input-invalid')} value={params.from} max={params.to || undefined} onChange={(e) => set({ from: e.target.value })} />
                  </label>
                  <label className="text-xs font-medium text-muted">
                    To
                    <input type="date" className={cn('input mt-1 w-40', error && 'input-invalid')} value={params.to} min={params.from || undefined} onChange={(e) => set({ to: e.target.value })} />
                  </label>
                  <div className="flex gap-1 pb-0.5">
                    {(['7d', '30d', '3m'] as const).map((p) => (
                      <button key={p} type="button" className="chip" onClick={() => set(presetRange(p))}>
                        {p === '3m' ? '3 months' : p.replace('d', ' days')}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {def.period === 'month' && (
                <label className="text-xs font-medium text-muted">
                  Month
                  <input type="month" className={cn('input mt-1 w-48', error && 'input-invalid')} value={params.month} onChange={(e) => set({ month: e.target.value })} />
                </label>
              )}
              <Select aria-label="Pod" wrapperClassName="w-full sm:w-44" value={params.podId} onChange={(e) => set({ podId: e.target.value, brandId: '', processId: '', employeeId: '' })}>
                <option value="">All pods</option>
                {pods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <Select aria-label="Brand" wrapperClassName="w-full sm:w-44" value={params.brandId} onChange={(e) => set({ brandId: e.target.value, processId: '' })}>
                <option value="">All brands</option>
                {brandOptions.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
              <Select aria-label="Process" wrapperClassName="w-full sm:w-44" value={params.processId} onChange={(e) => set({ processId: e.target.value })}>
                <option value="">All processes</option>
                {processOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              {def.employeeFilter && (
                <Select aria-label="Employee" wrapperClassName="w-full sm:w-48" value={params.employeeId} onChange={(e) => set({ employeeId: e.target.value })}>
                  <option value="">All employees</option>
                  {params.employeeId && !employeeOptions.some((e) => e.id === params.employeeId) && <option value={params.employeeId}>{employees.find((e) => e.id === params.employeeId)?.name ?? params.employeeId}</option>}
                  {employeeOptions.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </Select>
              )}
              {def.statuses && (
                <Select aria-label="Status" wrapperClassName="w-full sm:w-40" value={params.status} onChange={(e) => set({ status: e.target.value })}>
                  <option value="">All statuses</option>
                  {def.statuses.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              )}
              {filtersActive && (
                <button type="button" className="btn btn-ghost h-10 text-xs" onClick={() => set({ podId: '', brandId: '', processId: '', employeeId: '', status: '' })}>
                  <RotateCcw className="size-3.5" />
                  Clear filters
                </button>
              )}
            </div>
            {error && (
              <p role="alert" className="mt-3 text-xs font-medium text-danger">
                {error}
              </p>
            )}
          </section>

          {result ? (
            <ReportWorkspace key={params.type} result={result} params={params} organisation={settings.organisation.name} />
          ) : (
            <div className="card p-8 text-center text-sm text-muted">Fix the period above to preview this report.</div>
          )}
        </div>

        <ReportHistory
          history={history}
          onRegenerate={regenerate}
          onDownload={downloadEntry}
          onClear={() =>
            setConfirm({
              title: 'Clear report history?',
              description: 'This removes every entry from the report history in this browser. Exported files are not affected.',
              confirmLabel: 'Clear history',
              onConfirm: async () => {
                reportHistoryService.clear()
                toast({ title: 'Report history cleared', tone: 'success' })
              },
            })
          }
        />
      </div>

      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}

function ReportWorkspace({ result, params, organisation }: { result: ReportResult; params: ReportParams; organisation: string }) {
  const toast = useToast()
  const view = useReportView(result)
  // Exports and prints follow the preview: searched rows, in the chosen sort order.
  const searched = view.query.trim()
  const exportResult = { ...result, rows: view.rows, scope: searched ? `${result.scope} · search “${searched}”` : result.scope }

  const exportCsv = () => {
    downloadCsv(reportFilename(params), reportToCsv(exportResult, organisation))
    reportHistoryService.add(params, exportResult, 'csv')
    toast({ title: 'Report exported', description: `${exportResult.rows.length} rows saved as CSV.`, tone: 'success' })
  }

  const print = () => {
    reportHistoryService.add(params, exportResult, 'print')
    window.print()
  }

  const generate = () => {
    reportHistoryService.add(params, exportResult, 'generated')
    toast({ title: 'Report generated', description: `${exportResult.title} saved to history · ${exportResult.rows.length} rows.`, tone: 'success' })
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:hidden">
        {result.summary.map((s) => (
          <div key={s.label} className="card p-4">
            <p className="text-xs font-medium text-muted">{s.label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{s.value}</p>
            {s.hint && <p className="mt-0.5 text-[11px] text-muted">{s.hint}</p>}
          </div>
        ))}
      </div>

      <SectionCard
        className="print:hidden"
        title={result.title}
        description={`${result.scope} · ${result.rows.length} row${result.rows.length === 1 ? '' : 's'}`}
        action={
          <>
            <button type="button" className="btn btn-secondary h-9 rounded-xl" onClick={generate}>
              <Sparkles className="size-4" />
              <span className="hidden sm:inline">Generate report</span>
              <span className="sm:hidden">Generate</span>
            </button>
            <button type="button" className="btn btn-secondary h-9 rounded-xl" onClick={print} disabled={exportResult.rows.length === 0}>
              <Printer className="size-4" />
              <span className="hidden sm:inline">Print</span>
            </button>
            <button
              type="button"
              className="btn btn-primary h-9 rounded-xl bg-linear-to-r from-brand-600 to-violet-600 shadow-md shadow-brand-600/25"
              onClick={exportCsv}
              disabled={exportResult.rows.length === 0}
            >
              <Download className="size-4" />
              Export CSV
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <ReportChart chart={result.chart} />
          <ReportTable result={result} view={view} />
        </div>
      </SectionCard>

      {/* Print-only layout: letterhead, summary and the full (searched/sorted) table. */}
      <div className="hidden print:block">
        <header className="mb-4 flex items-end justify-between border-b-2 border-slate-800 pb-2">
          <div>
            <p className="text-xs tracking-wide text-slate-500 uppercase">{organisation}</p>
            <h1 className="flex items-center gap-2 text-xl font-semibold">
              <FileText className="size-5" />
              {exportResult.title}
            </h1>
            <p className="text-xs text-slate-600">{exportResult.scope}</p>
          </div>
          <p className="text-right text-[10px] text-slate-500">
            Generated {new Date().toLocaleString('en-IN')}
            <br />
            {exportResult.rows.length} rows · ROSTRIX
          </p>
        </header>
        <dl className="mb-4 grid grid-cols-4 gap-2">
          {exportResult.summary.map((s) => (
            <div key={s.label} className="rounded border border-slate-300 p-2">
              <dt className="text-[10px] text-slate-500">{s.label}</dt>
              <dd className="text-base font-semibold">{s.value}</dd>
            </div>
          ))}
        </dl>
        <PrintTable result={exportResult} rows={exportResult.rows} />
      </div>
    </>
  )
}
