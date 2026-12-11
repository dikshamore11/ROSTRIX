import { ArrowLeft, CalendarDays, Gauge, ListChecks, Printer, Send, SearchX, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useBlocker, useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { FilterChips } from '@/components/ui/FilterChips'
import { Tabs, type TabItem } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/toast-context'
import { ConfirmDialog, type ConfirmRequest } from '@/features/brands/components/ConfirmDialog'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { useLeaves, useLeaveTypes } from '@/hooks/useLeaves'
import { useIsMobile } from '@/hooks/useMediaQuery'
import { usePods } from '@/hooks/usePods'
import { useSettings } from '@/hooks/useSettings'
import { useRosterDrafts, useRosterPlans } from '@/hooks/useRoster'
import { ROUTES } from '@/lib/navigation'
import { currentMonthKey, MONTH_KEY_RE, monthDates, shiftMonthKey } from '@/lib/roster'
import { DraftConflictError, rosterDraftService } from '@/services/rosterDraftService'
import { defaultGeneratorConfig, generateRoster, GeneratorError, preflight, scopeEmployees, type GeneratorConfig } from '@/services/rosterGenerator'
import { analyseRosterDraft } from '@/services/rosterInsights'
import type { RosterViolation } from '@/services/rosterValidation'
import { rosterPlanService } from '@/services/rosterPlanService'
import type { Brand, Pod, Process, RosterEntry } from '@/types/domain'
import { formatMonthKey } from '@/utils/date'
import { AssignmentModal, type AssignmentTarget } from '../components/AssignmentModal'
import { BlockingIssuesList } from '../components/ConflictsBanner'
import { CoveragePanel } from '../components/CoveragePanel'
import { DailySummaryModal } from '../components/DailySummaryModal'
import { ExportMenu } from '../components/ExportMenu'
import { RosterGrid } from '../components/RosterGrid'
import { RosterLegend } from '../components/RosterLegend'
import { RosterMobileView } from '../components/RosterMobileView'
import { RosterPrintView } from '../components/RosterPrintView'
import { RosterToolbar } from '../components/RosterToolbar'
import { StaleEditsBanner } from '../components/StaleEditsBanner'
import { UnsavedBar, UnsavedChangesDialog } from '../components/UnsavedChanges'
import { exportRosterWorkbook } from '../exportWorkbook'
import { useEntryEdits, type RosterChange } from '../hooks/useEntryEdits'
import { buildRosterModel, EMPTY_ROSTER_FILTERS, filterRosterRows, type RosterFilters } from '../model'
import { DraftStatusBar } from './components/DraftStatusBar'
import { GenerationSummary } from './components/GenerationSummary'
import { GeneratorSettings } from './components/GeneratorSettings'
import { HowItWorks } from './components/HowItWorks'
import { InsightsPanel } from './components/InsightsPanel'

type GeneratorTab = 'preview' | 'coverage' | 'issues'

const EMPTY: RosterEntry[] = []

/** Drops scope ids that no longer exist or no longer fit the selected pods / brands. */
function normaliseScope(config: GeneratorConfig, pods: Pod[], brands: Brand[], processes: Process[]): GeneratorConfig {
  const podIds = config.podIds.filter((id) => pods.some((p) => p.id === id && p.status === 'active'))
  const brandIds = config.brandIds.filter((id) => brands.some((b) => b.id === id && b.status !== 'paused' && (podIds.length === 0 || podIds.includes(b.podId))))
  const scoped = brands.filter(
    (b) => b.status !== 'paused' && (podIds.length === 0 || podIds.includes(b.podId)) && (brandIds.length === 0 || brandIds.includes(b.id)),
  )
  const processIds = config.processIds.filter(
    (id) => processes.some((p) => p.id === id && p.status === 'active') && scoped.some((b) => b.processes.some((r) => r.processId === id)),
  )
  return { ...config, podIds, brandIds, processIds }
}

function scopeSummary(config: GeneratorConfig, pods: Pod[], brands: Brand[], processes: Process[]): string {
  const names = (ids: string[], list: Array<{ id: string; name: string }>) => ids.map((id) => list.find((x) => x.id === id)?.name ?? id).join(', ')
  const parts = [
    config.podIds.length ? `Pods: ${names(config.podIds, pods)}` : 'All pods',
    config.brandIds.length ? `Brands: ${names(config.brandIds, brands)}` : 'all brands',
    config.processIds.length ? `Processes: ${names(config.processIds, processes)}` : 'all processes',
  ]
  return parts.join(' · ')
}

export default function RosterGeneratorPage() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const monthParam = params.get('month') ?? ''
  const month = MONTH_KEY_RE.test(monthParam) ? monthParam : currentMonthKey()
  const monthLabel = formatMonthKey(month)

  const employees = useEmployees()
  const brands = useBrands()
  const processes = useProcesses()
  const pods = usePods()
  const leaves = useLeaves()
  const leaveTypes = useLeaveTypes()
  const plans = useRosterPlans()
  const drafts = useRosterDrafts()
  const draft = drafts[month]
  const published = plans[month]
  // Published shifts on the day before the 1st and the day after the last day (overlap checks across months).
  const prevPlan = plans[shiftMonthKey(month, -1)]
  const nextPlan = plans[shiftMonthKey(month, 1)]
  const adjacent = useMemo(() => {
    const before = monthDates(shiftMonthKey(month, -1)).at(-1)
    const after = monthDates(shiftMonthKey(month, 1))[0]
    return [...(prevPlan?.entries ?? EMPTY).filter((e) => e.date === before), ...(nextPlan?.entries ?? EMPTY).filter((e) => e.date === after)]
  }, [month, prevPlan, nextPlan])
  const isMobile = useIsMobile()
  const { roster: rosterSettings } = useSettings()
  const generatorDefaults = useMemo(
    () => ({ keepManual: rosterSettings.keepManual, allowCrossPod: rosterSettings.allowCrossPod, useSpareCapacity: rosterSettings.useSpareCapacity }),
    [rosterSettings.keepManual, rosterSettings.allowCrossPod, rosterSettings.useSpareCapacity],
  )

  /* ------------------------------- Settings ------------------------------- */
  const [configs, setConfigs] = useState<Record<string, GeneratorConfig>>({})
  const config = useMemo(
    () => normaliseScope(configs[month] ?? draft?.config ?? { ...defaultGeneratorConfig(month), ...generatorDefaults }, pods, brands, processes),
    [configs, month, draft?.config, pods, brands, processes, generatorDefaults],
  )
  const updateConfig = (patch: Partial<GeneratorConfig>) =>
    setConfigs((prev) => ({ ...prev, [month]: normaliseScope({ ...config, ...patch }, pods, brands, processes) }))
  const check = useMemo(
    () => preflight(config, { employees, brands, processes }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- approved leave and process status feed availability/demand via services
    [config, employees, brands, leaves, processes],
  )

  /* ------------------------------ Draft edits ----------------------------- */
  // Edits belong to the month; the draft's updatedAt marks the version they
  // started from, so a regenerate/save in another tab is detected (`stale`)
  // instead of silently dropping or overwriting work.
  const edits = useEntryEdits(month, draft?.entries ?? EMPTY, draft?.updatedAt ?? null)
  const model = useMemo(
    () => buildRosterModel(month, employees, pods, brands, edits.entries, adjacent),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leave records and process status feed availability/validation via services
    [month, employees, pods, brands, edits.entries, adjacent, leaves, processes],
  )
  const analysis = useMemo(
    () =>
      draft
        ? analyseRosterDraft(draft.config, edits.entries, { employees, brands, processes, leaves, published: published?.entries ?? EMPTY, stats: draft.stats, adjacent })
        : null,
    [draft, edits.entries, employees, brands, processes, leaves, published, adjacent],
  )

  const [tab, setTab] = useState<GeneratorTab>('preview')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<AssignmentTarget | null>(null)
  const [summaryDate, setSummaryDate] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [pendingMonth, setPendingMonth] = useState<string | null>(null)
  const [filters, setFilters] = useState<RosterFilters>(EMPTY_ROSTER_FILTERS)
  const [rowScope, setRowScope] = useState<'scope' | 'all'>('scope')
  const [settingsOpen, setSettingsOpen] = useState<boolean | null>(null)
  const settingsCollapsed = Boolean(draft) && settingsOpen !== true

  const blocker = useBlocker(({ currentLocation, nextLocation }) => edits.dirty && currentLocation.pathname !== nextLocation.pathname)

  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b])), [brands])
  const leaveTypeMap = useMemo(() => new Map(leaveTypes.map((t) => [t.id, t])), [leaveTypes])
  const scopeIds = useMemo(
    () => new Set(scopeEmployees(employees, brands, draft?.config ?? config).map((e) => e.id)),
    [employees, brands, draft?.config, config],
  )
  const rows = useMemo(() => {
    const base = rowScope === 'scope' ? model.rows.filter((r) => scopeIds.has(r.employee.id)) : model.rows
    return filterRosterRows(base, filters, brandMap)
  }, [model.rows, rowScope, scopeIds, filters, brandMap])
  const activeFilterCount = Object.values(filters).filter(Boolean).length
  const scopeLabel = scopeSummary(draft?.config ?? config, pods, brands, processes)
  const statusText = !draft
    ? ''
    : draft.status === 'published' && !edits.dirty
      ? `Published revision ${draft.publishedRevision}`
      : 'Generated draft — not published'

  /* -------------------------------- Actions ------------------------------- */
  const setMonth = (next: string) => {
    if (next === month) return
    if (edits.dirty) setPendingMonth(next)
    else setParams({ month: next }, { flushSync: true })
  }

  const runGenerate = () => {
    setBusy(true)
    // Yield a frame so the busy state paints before the (synchronous) solve.
    window.setTimeout(() => {
      try {
        const result = generateRoster(config, {
          employees,
          brands,
          processes,
          published: published?.entries ?? EMPTY,
          previousDraft: draft ? edits.entries : undefined,
          adjacent,
        })
        rosterDraftService.saveGenerated({ month, config, entries: result.entries, stats: result.stats, basedOnRevision: published?.revision ?? null })
        edits.discard()
        setConfigs((prev) => ({ ...prev, [month]: config }))
        setTab('preview')
        const coverage = result.stats.required ? Math.round((result.stats.filled / result.stats.required) * 1000) / 10 : 100
        if (result.stats.filled === 0 && result.stats.required > 0) {
          toast({
            title: 'No positions could be filled',
            description: `${check.warnings[0] ?? 'Nobody eligible is available on the operating days.'} See the Issues tab for each unfilled slot and why.`,
            tone: 'error',
          })
          setTab('issues')
          return
        }
        toast({
          title: `${monthLabel} roster generated`,
          description: `${result.stats.generated} assignments · ${coverage}% coverage${result.stats.shortfall ? ` · ${result.stats.shortfall} positions can’t be filled` : ''} · ${result.stats.durationMs} ms. Saved as a draft — review and publish.`,
          tone: result.stats.shortfall ? 'warning' : 'success',
        })
      } catch (err) {
        toast({
          title: 'Roster not generated',
          description: err instanceof GeneratorError || err instanceof Error ? err.message : 'Unexpected error.',
          tone: 'error',
        })
      } finally {
        setBusy(false)
      }
    }, 30)
  }

  const generate = () => {
    if (draft && (draft.status === 'draft' || edits.dirty)) {
      const manual = draft.editCount + edits.changeCount
      setConfirm({
        title: 'Regenerate roster?',
        description: `Replaces the current ${monthLabel} draft with a fresh roster.`,
        tone: 'primary',
        icon: (
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
            <RefreshCw className="size-5" />
          </span>
        ),
        body: (
          <div className="space-y-2 text-sm text-muted">
            <p>The published roster is not affected — only the draft is replaced.</p>
            {manual > 0 && (
              <p>
                {config.keepManual
                  ? `Your ${manual} manual edit${manual === 1 ? ' is' : 's are'} kept as fixed assignments (Keep manual assignments is on).`
                  : `Your ${manual} manual edit${manual === 1 ? '' : 's'} will be replaced (Keep manual assignments is off).`}
              </p>
            )}
          </div>
        ),
        confirmLabel: 'Regenerate',
        onConfirm: async () => runGenerate(),
      })
    } else runGenerate()
  }

  /** Saves the draft edits unless the draft changed elsewhere — then asks first. Returns whether it saved. */
  const saveDraft = (): boolean => {
    const announce = () => toast({ title: 'Draft saved', description: `${monthLabel} draft saved with your edits. It is not published yet.`, tone: 'success' })
    try {
      rosterDraftService.saveEdits(month, edits.entries, edits.changeCount, typeof edits.base === 'string' ? edits.base : undefined)
      edits.discard()
      announce()
      return true
    } catch (err) {
      if (err instanceof DraftConflictError && rosterDraftService.get(month)) {
        setConfirm({
          title: 'Overwrite the newer draft?',
          description: err.message,
          body: (
            <p className="text-sm text-muted">
              Saving replaces that draft’s roster with your version. To keep the other changes instead, cancel and choose <strong>Load latest version</strong>.
            </p>
          ),
          confirmLabel: 'Overwrite with my version',
          onConfirm: async () => {
            rosterDraftService.saveEdits(month, edits.entries, edits.changeCount)
            edits.discard()
            announce()
          },
        })
      } else {
        toast({ title: 'Draft not saved', description: err instanceof Error ? err.message : 'Unexpected error.', tone: 'error' })
      }
      return false
    }
  }

  /** Clears every entry that breaks a rule (the analysis re-validates the result). */
  const removeViolations = (violations: RosterViolation[]) => {
    const keys = new Set(violations.map((v) => `${v.entry.employeeId}|${v.entry.date}`))
    applyChanges(
      [...keys].map((k) => {
        const [employeeId, date] = k.split('|')
        return { employeeId, date, entry: null }
      }),
      `${keys.size} invalid entr${keys.size === 1 ? 'y' : 'ies'} removed.`,
    )
  }

  const publish = () => {
    if (!draft || !analysis) return
    // Validate the complete roster first — only genuine errors block publishing.
    const { violations } = analysis
    if (violations.length) {
      setConfirm({
        title: `Can’t publish ${monthLabel} yet`,
        description: `${violations.length} entr${violations.length === 1 ? 'y breaks' : 'ies break'} a roster rule.`,
        body: (
          <BlockingIssuesList
            violations={violations}
            onOpen={(employeeId, date) => {
              setConfirm(null)
              setEdit({ employeeId, date })
            }}
          />
        ),
        confirmLabel: `Remove ${violations.length} invalid entr${violations.length === 1 ? 'y' : 'ies'}`,
        onConfirm: async () => removeViolations(violations),
      })
      return
    }
    const { metrics } = analysis
    setConfirm({
      title: `Publish ${monthLabel} roster?`,
      description: published
        ? `Replaces published revision ${published.revision} with revision ${published.revision + 1}.`
        : 'Creates the first published roster for this month.',
      tone: 'primary',
      icon: (
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand-500 to-violet-600 text-white">
          <Send className="size-5" />
        </span>
      ),
      body: (
        <div className="space-y-3 text-sm">
          <dl className="grid grid-cols-3 gap-2 rounded-xl bg-surface-muted/60 p-3 text-center">
            <div>
              <dt className="text-xs text-muted">Coverage</dt>
              <dd className="font-semibold">{metrics.coverage ?? 100}%</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Assignments</dt>
              <dd className="font-semibold">{metrics.assignments}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Conflicts</dt>
              <dd className={metrics.conflicts ? 'font-semibold text-danger' : 'font-semibold'}>{metrics.conflicts}</dd>
            </div>
          </dl>
          <p className="text-muted">
            Employee profiles, pod availability, dashboards and coverage update immediately. You can keep editing in Monthly Roster afterwards.
          </p>
          {metrics.overall.required !== metrics.required && (
            <p className="text-muted">
              Whole-month coverage across all brands: <span className="font-semibold text-foreground">{metrics.overall.coverage ?? 100}%</span> (
              {metrics.overall.filled}/{metrics.overall.required} positions).
            </p>
          )}
          {edits.stale && <p className="font-medium text-amber-700">This draft was changed in another tab; publishing uses the version shown here.</p>}
          {draft.basedOnRevision !== (published?.revision ?? null) && (
            <p className="font-medium text-amber-700">The published roster changed after this draft was generated; those changes will be replaced.</p>
          )}
        </div>
      ),
      confirmLabel: 'Publish roster',
      onConfirm: async () => {
        // The dialog showed `published` — refuse if another tab published since.
        const saved = rosterPlanService.saveMonth(month, edits.entries, { expectedRevision: published?.revision ?? null })
        rosterDraftService.markPublished(month, edits.entries, saved.revision)
        edits.discard()
        toast({
          title: `${monthLabel} roster published`,
          description: `Revision ${saved.revision} · ${saved.entries.filter((e) => e.kind === 'shift').length} shifts are live in Monthly Roster.`,
          tone: 'success',
        })
      },
    })
  }

  const discardDraft = () =>
    setConfirm({
      title: 'Discard generated draft?',
      description: `Deletes the ${monthLabel} draft${edits.dirty ? ' and your unsaved edits' : ''}.`,
      body: <p className="text-sm text-muted">The published roster stays exactly as it is. You can generate a new draft at any time.</p>,
      confirmLabel: 'Discard draft',
      onConfirm: async () => {
        rosterDraftService.discard(month)
        edits.discard()
        toast({ title: 'Draft discarded', description: `${monthLabel} is back to the published roster only.`, tone: 'info' })
      },
    })

  const applyChanges = (changes: RosterChange[], summary: string) => {
    edits.apply(changes)
    toast({ title: 'Draft updated', description: `${summary} Save the draft or publish to keep it.`, tone: 'info' })
  }

  const exportExcel = async () => {
    try {
      await exportRosterWorkbook({
        model,
        rows,
        monthLabel,
        brands: brandMap,
        processes,
        pods,
        leaveTypes: leaveTypeMap,
        status: statusText,
        filterSummary: scopeLabel,
      })
      toast({ title: 'Excel roster exported', description: `${rows.length} employees × ${model.days.length} days from the generated draft.`, tone: 'success' })
    } catch (err) {
      toast({ title: 'Export failed', description: err instanceof Error ? err.message : 'The workbook could not be created.', tone: 'error' })
    }
  }

  /* --------------------------------- View --------------------------------- */
  const focusDate = filters.date || model.days.find((d) => d.isToday)?.iso || model.days[0].iso
  const tabs: TabItem<GeneratorTab>[] = [
    { id: 'preview', label: 'Roster preview', icon: CalendarDays },
    { id: 'coverage', label: 'Coverage', icon: Gauge, count: analysis?.metrics.understaffedProcesses || undefined },
    { id: 'issues', label: 'Issues & recommendations', icon: ListChecks, count: analysis?.insights.length || undefined },
  ]
  const coverageModel = analysis ? { ...model, coverage: analysis.coverage } : model

  return (
    <div className="page print:gap-0 print:p-0">
      {draft && (
        <RosterPrintView
          model={model}
          rows={rows}
          monthLabel={monthLabel}
          brands={brandMap}
          processes={processes}
          leaveTypes={leaveTypeMap}
          status={statusText}
          filterSummary={scopeLabel}
        />
      )}

      <div className="contents print:hidden">
        <PageHeader
          title="Roster Generator"
          description="Build an optimised monthly roster from employee mappings, availability, approved leave and staffing rules — then review, edit and publish it."
          actions={
            <>
              <Link to={`${ROUTES.roster}?month=${month}`} className="btn btn-secondary h-10 rounded-xl shadow-card">
                <ArrowLeft className="size-4" />
                <span className="hidden sm:inline">Monthly Roster</span>
              </Link>
              <ExportMenu onExcel={exportExcel} disabled={!draft} />
              <button type="button" className="btn btn-secondary h-10 rounded-xl shadow-card" onClick={() => window.print()} disabled={!draft}>
                <Printer className="size-4" />
                <span className="hidden sm:inline">Print</span>
              </button>
            </>
          }
        />

        <GeneratorSettings
          config={config}
          onChange={updateConfig}
          onMonth={setMonth}
          pods={pods}
          brands={brands}
          processes={processes}
          preflight={check}
          hasDraft={Boolean(draft)}
          busy={busy}
          onGenerate={generate}
          collapsed={settingsCollapsed}
          onToggle={draft ? () => setSettingsOpen(settingsCollapsed) : undefined}
          scopeLabel={scopeSummary(config, pods, brands, processes)}
        />

        {edits.stale && (
          <StaleEditsBanner
            subject={`${monthLabel} draft`}
            onReload={() => {
              edits.discard()
              toast({ title: 'Latest draft loaded', description: `Showing the ${monthLabel} draft as saved in the other tab.`, tone: 'info' })
            }}
          />
        )}

        {!draft || !analysis ? (
          <HowItWorks />
        ) : (
          <>
            <DraftStatusBar
              draft={draft}
              publishedRevision={published?.revision ?? null}
              changeCount={edits.changeCount}
              scopeLabel={scopeLabel}
              onSave={saveDraft}
              onPublish={publish}
              onDiscard={discardDraft}
            />
            <GenerationSummary draft={draft} analysis={analysis} unsavedChanges={edits.changeCount} />

            <div>
              <Tabs tabs={tabs} value={tab} onChange={setTab} label="Generated roster views" idPrefix="generator" />
              <div id={`generator-panel-${tab}`} role="tabpanel" aria-labelledby={`generator-tab-${tab}`} className="pt-6">
                {tab === 'issues' ? (
                  <InsightsPanel insights={analysis.insights} onDay={setSummaryDate} onEdit={(employeeId, date) => setEdit({ employeeId, date })} />
                ) : tab === 'coverage' ? (
                  <section className="card p-4">
                    <CoveragePanel model={coverageModel} pods={pods} brandFilter="" processFilter="" podFilter="" onDay={setSummaryDate} />
                  </section>
                ) : (
                  <section className="card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                      <FilterChips
                        label="Employees shown"
                        value={rowScope}
                        onChange={setRowScope}
                        size={isMobile ? 'lg' : 'md'}
                        options={[
                          { value: 'scope', label: 'In scope', count: scopeIds.size },
                          { value: 'all', label: 'All employees', count: model.rows.length },
                        ]}
                      />
                      <p className="text-xs text-muted">Tap or click any cell to edit it before publishing.</p>
                    </div>
                    <RosterToolbar
                      filters={filters}
                      days={model.days}
                      pods={pods}
                      brands={brands}
                      processes={processes}
                      employees={employees}
                      activeFilterCount={activeFilterCount}
                      resultCount={rows.length}
                      onFilter={(key, value) => setFilters((f) => ({ ...f, [key]: value }))}
                      onClear={() => setFilters(EMPTY_ROSTER_FILTERS)}
                    />
                    {!isMobile && <RosterLegend className="border-b border-border px-4 py-3" />}
                    {rows.length === 0 ? (
                      <EmptyState
                        icon={SearchX}
                        title="No employees match"
                        description="Clear the filters or show all employees."
                        action={
                          <button type="button" className="btn btn-secondary" onClick={() => setFilters(EMPTY_ROSTER_FILTERS)}>
                            Clear filters
                          </button>
                        }
                      />
                    ) : isMobile ? (
                      <RosterMobileView
                        key={`${month}-${filters.date}`}
                        model={model}
                        rows={rows}
                        brands={brandMap}
                        leaveTypes={leaveTypeMap}
                        initialDate={focusDate}
                        onEdit={(employeeId, date) => setEdit({ employeeId, date })}
                        onDay={setSummaryDate}
                      />
                    ) : (
                      <RosterGrid
                        days={model.days}
                        rows={rows}
                        brands={brandMap}
                        leaveTypes={leaveTypeMap}
                        highlightDate={filters.date}
                        onEdit={(employeeId, date) => setEdit({ employeeId, date })}
                        onDay={setSummaryDate}
                      />
                    )}
                  </section>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <UnsavedBar count={edits.changeCount} onSave={saveDraft} onReset={edits.discard} />

      <AssignmentModal
        target={edit}
        rows={model.rows}
        days={model.days}
        brands={brands}
        entries={edits.entries}
        adjacent={adjacent}
        coverage={model.coverage}
        onApply={applyChanges}
        onClose={() => setEdit(null)}
      />
      <DailySummaryModal
        date={summaryDate}
        model={model}
        onDate={setSummaryDate}
        onEdit={(employeeId, date) => {
          setSummaryDate(null)
          setEdit({ employeeId, date })
        }}
        onClose={() => setSummaryDate(null)}
      />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      <UnsavedChangesDialog
        open={pendingMonth !== null || blocker.state === 'blocked'}
        count={edits.changeCount}
        destination={pendingMonth ? formatMonthKey(pendingMonth) : 'another page'}
        onStay={() => {
          setPendingMonth(null)
          if (blocker.state === 'blocked') blocker.reset()
        }}
        onDiscard={() => {
          edits.discard()
          if (pendingMonth) setParams({ month: pendingMonth }, { flushSync: true })
          setPendingMonth(null)
          if (blocker.state === 'blocked') blocker.proceed()
        }}
        onSave={() => {
          if (!saveDraft()) {
            setPendingMonth(null)
            if (blocker.state === 'blocked') blocker.reset()
            return
          }
          if (pendingMonth) setParams({ month: pendingMonth }, { flushSync: true })
          setPendingMonth(null)
          if (blocker.state === 'blocked') blocker.proceed()
        }}
      />
    </div>
  )
}
