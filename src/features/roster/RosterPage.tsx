import { Building2, CalendarDays, Gauge, Layers, Printer, Save, SearchX, Sparkles, UsersRound, Workflow } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useBlocker } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Tabs, type TabItem } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/toast-context'
import { ConfirmDialog, type ConfirmRequest } from '@/features/brands/components/ConfirmDialog'
import { useBrands, useProcesses } from '@/hooks/useBrands'
import { useEmployees } from '@/hooks/useEmployees'
import { useLeaves, useLeaveTypes } from '@/hooks/useLeaves'
import { usePods } from '@/hooks/usePods'
import { useIsMobile } from '@/hooks/useMediaQuery'
import { useRosterDrafts, useRosterPlans } from '@/hooks/useRoster'
import { rosterGeneratorPath } from '@/lib/navigation'
import { brandCode, monthDates, shiftMonthKey } from '@/lib/roster'
import { validateRoster } from '@/services/rosterValidation'
import { formatWeeklyOff } from '@/lib/workforce'
import { copyFromMonth, RosterConflictError } from '@/services/rosterPlanService'
import { downloadCsv } from '@/utils/exportCsv'
import { formatMonthKey } from '@/utils/date'
import { AssignmentModal, type AssignmentTarget } from './components/AssignmentModal'
import { exportRosterWorkbook } from './exportWorkbook'
import { BlockingIssuesList, ConflictsBanner } from './components/ConflictsBanner'
import { CopyMonthDialog } from './components/CopyMonthDialog'
import { CoveragePanel } from './components/CoveragePanel'
import { DailySummaryModal } from './components/DailySummaryModal'
import { ExportMenu } from './components/ExportMenu'
import { GeneratedDraftBanner } from './components/GeneratedDraftBanner'
import { MonthNavigator } from './components/MonthNavigator'
import { RosterGrid } from './components/RosterGrid'
import { RosterLegend } from './components/RosterLegend'
import { RosterMobileView } from './components/RosterMobileView'
import { RosterPrintView } from './components/RosterPrintView'
import { RosterStats, type RosterKpiAction } from './components/RosterStats'
import { RosterTable } from './components/RosterTable'
import { RosterToolbar } from './components/RosterToolbar'
import { StaleEditsBanner } from './components/StaleEditsBanner'
import { UnsavedBar, UnsavedChangesDialog } from './components/UnsavedChanges'
import { useRosterDraft, type RosterChange } from './hooks/useRosterDraft'
import { useRosterState, type RosterView } from './hooks/useRosterState'
import { buildRosterModel, cellCode, filterRosterRows, groupRosterRows, type GroupBy } from './model'

const GROUP_BY: Partial<Record<RosterView, GroupBy>> = { brands: 'brand', pods: 'pod', processes: 'process' }

export default function RosterPage() {
  const toast = useToast()
  const employees = useEmployees()
  const brands = useBrands()
  const processes = useProcesses()
  const pods = usePods()
  const leaves = useLeaves()
  const leaveTypes = useLeaveTypes()
  const plans = useRosterPlans()
  const drafts = useRosterDrafts()
  const state = useRosterState()
  const { month, view, filters } = state
  const draft = useRosterDraft(month)

  /** Published shifts on the last day of the previous month and the first of the next (overlap checks across the boundary). */
  const adjacent = useMemo(() => {
    const before = monthDates(shiftMonthKey(month, -1)).at(-1)
    const after = monthDates(shiftMonthKey(month, 1))[0]
    return [
      ...(plans[shiftMonthKey(month, -1)]?.entries ?? []).filter((e) => e.date === before),
      ...(plans[shiftMonthKey(month, 1)]?.entries ?? []).filter((e) => e.date === after),
    ]
  }, [plans, month])
  const model = useMemo(
    () => buildRosterModel(month, employees, pods, brands, draft.entries, adjacent),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leave records and process status feed availability/validation via services
    [month, employees, pods, brands, draft.entries, adjacent, leaves, processes],
  )
  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b])), [brands])
  const leaveTypeMap = useMemo(() => new Map(leaveTypes.map((t) => [t.id, t])), [leaveTypes])
  const rows = useMemo(() => filterRosterRows(model.rows, filters, brandMap), [model.rows, filters, brandMap])
  const groupBy = GROUP_BY[view]
  const groups = useMemo(() => {
    if (!groupBy) return undefined
    return groupRosterRows(rows, groupBy, model, {
      brands: brands.filter((b) => !filters.brand || b.id === filters.brand),
      pods: pods.filter((p) => !filters.pod || p.id === filters.pod),
      processes: processes.filter((p) => !filters.process || p.id === filters.process),
    })
  }, [groupBy, rows, model, brands, pods, processes, filters.brand, filters.pod, filters.process])

  const isMobile = useIsMobile()
  const focusDate = filters.date || model.days.find((d) => d.isToday)?.iso || model.days[0].iso
  const [edit, setEdit] = useState<AssignmentTarget | null>(null)
  const [summaryDate, setSummaryDate] = useState<string | null>(null)
  const [copyOpen, setCopyOpen] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [pendingMonth, setPendingMonth] = useState<string | null>(null)

  // Leaving the page with unsaved changes asks first.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => draft.dirty && currentLocation.pathname !== nextLocation.pathname)

  const monthLabel = formatMonthKey(month)
  const prevMonth = shiftMonthKey(month, -1)

  const applyChanges = (changes: RosterChange[], summary: string) => {
    draft.apply(changes)
    toast({ title: 'Roster updated', description: `${summary} Save the roster to publish.`, tone: 'info' })
  }

  const announceSaved = (saved: { revision: number; entries: { kind: string }[] }) =>
    toast({
      title: `${monthLabel} roster saved`,
      description: `Revision ${saved.revision} · ${saved.entries.filter((e) => e.kind === 'shift').length} shifts. Profiles, availability and coverage are updated.`,
      tone: 'success',
    })

  /** Saving publishes a revision, so the complete roster is validated first: only genuine errors block it. */
  const blockingViolations = () => validateRoster(month, draft.entries, employees, { brands: brandMap }, { adjacent })

  /** Saves unless the month was saved elsewhere meanwhile — then asks before overwriting. Returns whether it saved. */
  const save = (): boolean => {
    const violations = blockingViolations()
    if (violations.length) {
      const keys = [...new Set(violations.map((v) => `${v.entry.employeeId}|${v.entry.date}`))]
      setConfirm({
        title: `Can’t save ${monthLabel} yet`,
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
        confirmLabel: `Remove ${keys.length} invalid entr${keys.length === 1 ? 'y' : 'ies'}`,
        onConfirm: async () => {
          draft.apply(
            keys.map((k) => {
              const [employeeId, date] = k.split('|')
              return { employeeId, date, entry: null }
            }),
          )
          toast({ title: 'Invalid entries removed', description: `${keys.length} entries cleared. Review and save the roster.`, tone: 'info' })
        },
      })
      return false
    }
    try {
      announceSaved(draft.save())
      return true
    } catch (err) {
      if (!(err instanceof RosterConflictError)) {
        toast({ title: 'Roster not saved', description: err instanceof Error ? err.message : 'Unexpected error.', tone: 'error' })
        return false
      }
      setConfirm({
        title: 'Overwrite the newer roster?',
        description: err.message,
        body: (
          <p className="text-sm text-muted">
            Saving replaces that version with yours ({draft.changeCount} change{draft.changeCount === 1 ? '' : 's'} on top of the version you started from). To
            keep the other changes instead, cancel and choose <strong>Load latest version</strong>.
          </p>
        ),
        confirmLabel: 'Overwrite with my version',
        onConfirm: async () => announceSaved(draft.save(true)),
      })
      return false
    }
  }

  const requestReset = () =>
    setConfirm({
      title: 'Reset roster changes?',
      description: `Discards ${draft.changeCount} unsaved change${draft.changeCount === 1 ? '' : 's'} to the ${monthLabel} roster.`,
      body: (
        <p className="text-sm text-muted">
          The roster goes back to the last saved version{draft.record ? ` (revision ${draft.record.revision})` : ''}. This can’t be undone.
        </p>
      ),
      confirmLabel: 'Reset changes',
      onConfirm: async () => {
        draft.discard()
        toast({ title: 'Changes discarded', description: `${monthLabel} is back to the last saved roster.`, tone: 'info' })
      },
    })

  const requestMonth = (next: string) => {
    if (next === month) return
    if (draft.dirty) setPendingMonth(next)
    else state.setMonth(next)
  }

  const copyPrevious = (mode: 'replace' | 'fill') => {
    const source = plans[prevMonth]?.entries ?? []
    const result = copyFromMonth(month, source, draft.entries, employees, brands, mode)
    draft.replaceAll(result.entries)
    toast({
      title: `Copied ${formatMonthKey(prevMonth)} roster`,
      description: `${result.copied} entries copied${result.skipped ? `, ${result.skipped} skipped (leave, weekly off, holiday or closed brand)` : ''}${result.kept ? `, ${result.kept} existing kept` : ''}. Review and save.`,
      tone: result.copied ? 'success' : 'warning',
    })
  }

  const removeConflicts = () =>
    setConfirm({
      title: 'Remove conflicting entries?',
      description: `${model.conflicts.length} entr${model.conflicts.length === 1 ? 'y breaks' : 'ies break'} roster rules.`,
      body: <p className="text-sm text-muted">The days become unassigned (or stay unavailable). The change is added to your draft — save to publish.</p>,
      confirmLabel: 'Remove entries',
      onConfirm: async () => {
        draft.apply(model.conflicts.map(({ row, cell }) => ({ employeeId: row.employee.id, date: cell.iso, entry: null })))
        toast({ title: 'Conflicts removed', description: `${model.conflicts.length} entries cleared. Save the roster to publish.`, tone: 'info' })
      },
    })

  const onKpi = (action: RosterKpiAction) => {
    const status = { scheduled: 'assigned', off: 'off', leave: 'leave', unassigned: 'unassigned', conflict: 'conflict' } as const
    if (action === 'all') state.update({ status: '', q: '', pod: '', brand: '', process: '', date: '', view: '' })
    else if (action === 'coverage') state.setView('coverage')
    else if (action === 'holidays') {
      const first = model.days.find((d) => d.holiday)
      if (first) setSummaryDate(first.iso)
      else toast({ title: 'No public holidays', description: `${monthLabel} has no public holidays.`, tone: 'info' })
    } else {
      const next = status[action]
      state.update({ status: filters.status === next ? '' : next, view: view === 'coverage' ? '' : view })
    }
  }
  const activeKpi: RosterKpiAction | null =
    view === 'coverage'
      ? 'coverage'
      : filters.status === 'assigned'
        ? 'scheduled'
        : filters.status === 'off' || filters.status === 'leave' || filters.status === 'unassigned' || filters.status === 'conflict'
          ? ({ off: 'off', leave: 'leave', unassigned: 'unassigned', conflict: 'conflict' } as const)[filters.status]
          : state.activeFilterCount === 0
            ? 'all'
            : null

  /* ------------------------------- Exports ------------------------------- */
  const statusText = draft.dirty ? 'Includes unsaved changes' : draft.record ? `Saved revision ${draft.record.revision}` : 'Not saved yet'
  const activeFilters = [
    filters.q && `Search “${filters.q}”`,
    filters.pod && `Pod ${pods.find((p) => p.id === filters.pod)?.name ?? filters.pod}`,
    filters.brand && (brandMap.get(filters.brand)?.name ?? filters.brand),
    filters.process && (processes.find((p) => p.id === filters.process)?.name ?? filters.process),
    filters.date && `Date ${filters.date}`,
    filters.status && `Status ${filters.status}`,
  ].filter(Boolean)
  const filterSummary = activeFilters.length ? `Filtered: ${activeFilters.join(', ')}` : ''

  const processCode = (id: string) => processes.find((p) => p.id === id)?.shortName ?? id
  const exportRoster = () => {
    const code = (id: string) => (brandMap.get(id) ? brandCode(brandMap.get(id)!.name) : id)
    const leaveCode = (id?: string) => (id ? (leaveTypeMap.get(id)?.code ?? 'LV') : 'EXT')
    downloadCsv(`rostrix-roster-${month}.csv`, [
      [
        `ROSTRIX monthly roster — ${monthLabel}`,
        `Exported ${new Date().toLocaleString('en-IN')}`,
        draft.dirty ? 'Includes unsaved changes' : `Saved revision ${draft.record?.revision ?? '—'}`,
      ],
      [],
      [
        'Employee',
        'Employee ID',
        'Pod',
        'Designation',
        'Brands',
        'Processes',
        'Weekly off',
        ...model.days.map((d) => `${String(d.day).padStart(2, '0')} ${d.weekday}${d.holiday ? ' (PH)' : ''}`),
        'Shifts',
        'Unassigned',
        'Weekly offs',
        'Leave days',
        'Holidays',
        'Conflicts',
      ],
      ...rows.map((r) => [
        r.employee.name,
        r.employee.id,
        r.pod?.name,
        r.employee.designation,
        r.brandIds.map((id) => brandMap.get(id)?.name ?? id).join('; '),
        r.processIds.map((id) => processes.find((p) => p.id === id)?.name ?? id).join('; '),
        formatWeeklyOff(r.employee.weeklyOff),
        ...r.cells.map((c) => cellCode(c, code, processCode, leaveCode)),
        r.counts.shifts,
        r.counts.unassigned,
        r.counts.weeklyOffs + r.counts.markedOff,
        r.counts.leave,
        r.counts.holidays,
        r.counts.conflicts,
      ]),
      [],
      [
        'Legend',
        'BRAND-PROCESS = assigned shift (e.g. LUM-CS)',
        'WO = weekly off',
        'L-xx = approved leave',
        'PH = public holiday',
        'H = rostered holiday',
        '! = conflict',
        'blank = unassigned',
      ],
    ])
    toast({ title: 'Roster exported', description: `${rows.length} employees × ${model.days.length} days exported to CSV.`, tone: 'success' })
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
        filterSummary,
      })
      toast({
        title: 'Excel roster exported',
        description: `${rows.length} employees × ${model.days.length} days, plus coverage and daily summary sheets.`,
        tone: 'success',
      })
    } catch (err) {
      toast({ title: 'Export failed', description: err instanceof Error ? err.message : 'The workbook could not be created.', tone: 'error' })
    }
  }

  const exportCoverage = () => {
    downloadCsv(`rostrix-coverage-${month}.csv`, [
      [
        'Brand',
        'Brand ID',
        'Process',
        'Min staff / day',
        'Operating days',
        'Required',
        'Assigned',
        'Shortage',
        'Surplus',
        'Coverage %',
        ...model.days.map((d) => `${String(d.day).padStart(2, '0')} ${d.weekday}`),
      ],
      ...model.coverage.processes.map((p) => [
        p.brand.name,
        p.brand.id,
        processes.find((x) => x.id === p.processId)?.name ?? p.processId,
        p.minStaff,
        p.operatingDays,
        p.required,
        p.assigned,
        p.shortage,
        p.surplus,
        p.percent,
        ...model.days.map((d) => {
          const s = p.days.get(d.iso)
          return s ? `${s.assigned}/${s.required}` : ''
        }),
      ]),
    ])
    toast({ title: 'Coverage exported', description: `${model.coverage.processes.length} brand processes exported to CSV.`, tone: 'success' })
  }

  /* --------------------------------- View -------------------------------- */
  const tabs: TabItem<RosterView>[] = [
    { id: 'calendar', label: 'Monthly calendar', icon: CalendarDays },
    { id: 'employees', label: 'Employee-wise', icon: UsersRound },
    { id: 'brands', label: 'Brand-wise', icon: Building2 },
    { id: 'pods', label: 'Pod-wise', icon: Layers },
    { id: 'processes', label: 'Process-wise', icon: Workflow },
    { id: 'coverage', label: 'Coverage', icon: Gauge, count: model.coverage.processes.filter((p) => p.shortage > 0).length || undefined },
  ]

  const empty = (
    <EmptyState
      icon={SearchX}
      title="No employees match your filters"
      description="Try a different search term, date or status."
      action={
        <button type="button" className="btn btn-secondary" onClick={state.clearFilters}>
          Clear all filters
        </button>
      }
    />
  )

  return (
    <div className="page print:gap-0 print:p-0">
      <RosterPrintView
        model={model}
        rows={rows}
        monthLabel={monthLabel}
        brands={brandMap}
        processes={processes}
        leaveTypes={leaveTypeMap}
        status={statusText}
        filterSummary={filterSummary}
      />

      <div className="contents print:hidden">
        <PageHeader
          title="Monthly Roster"
          description="Plan who works where every day — availability, approved leave, holidays and brand calendars are checked automatically."
          actions={
            <>
              <Link
                to={rosterGeneratorPath(month)}
                className="btn h-11 w-full rounded-xl border border-brand-200 bg-brand-50 text-brand-700 shadow-card hover:border-brand-300 hover:bg-brand-100 sm:h-10 sm:w-auto"
              >
                <Sparkles className="size-4" />
                Generate Intelligent Roster
              </Link>
              <ExportMenu onExcel={exportExcel} onRoster={exportRoster} onCoverage={exportCoverage} />
              <button type="button" className="btn btn-secondary h-10 rounded-xl shadow-card" onClick={() => window.print()}>
                <Printer className="size-4" />
                <span className="hidden sm:inline">Print</span>
              </button>
              <button
                type="button"
                onClick={save}
                disabled={!draft.dirty && Boolean(draft.record)}
                title={!draft.dirty && draft.record ? 'No unsaved changes' : 'Save this month’s roster'}
                className="btn btn-primary h-10 rounded-xl bg-linear-to-r from-brand-600 to-violet-600 shadow-md shadow-brand-600/25 hover:from-brand-700 hover:to-violet-700"
              >
                <Save className="size-4" />
                Save roster
              </button>
            </>
          }
        />

        {draft.stale && (
          <StaleEditsBanner
            subject={`${monthLabel} roster`}
            onReload={() => {
              draft.discard()
              toast({ title: 'Latest roster loaded', description: `Showing the ${monthLabel} roster as saved in the other tab.`, tone: 'info' })
            }}
          />
        )}

        <GeneratedDraftBanner draft={drafts[month]} />

        <RosterStats kpis={model.kpis} active={activeKpi} onSelect={onKpi} />

        <ConflictsBanner conflicts={model.conflicts} onReview={(employeeId, date) => setEdit({ employeeId, date })} onRemoveAll={removeConflicts} />

        <div>
          <div className="print:hidden">
            <Tabs tabs={tabs} value={view} onChange={state.setView} label="Roster views" idPrefix="roster" />
          </div>
          <div id={`roster-panel-${view}`} role="tabpanel" aria-labelledby={`roster-tab-${view}`} className="pt-6 print:pt-2">
            <section className="card overflow-hidden print:overflow-visible print:border-0 print:shadow-none">
              <MonthNavigator
                month={month}
                record={draft.record}
                changeCount={draft.changeCount}
                onMonth={requestMonth}
                onDailySummary={() => setSummaryDate(focusDate)}
                onCopy={() => setCopyOpen(true)}
                onReset={requestReset}
              />
              <RosterToolbar
                filters={filters}
                days={model.days}
                pods={pods}
                brands={brands}
                processes={processes}
                employees={employees}
                activeFilterCount={state.activeFilterCount}
                resultCount={rows.length}
                onFilter={state.setFilter}
                onClear={state.clearFilters}
              />
              {view !== 'coverage' && view !== 'employees' && !isMobile && <RosterLegend className="border-b border-border px-4 py-3 print:hidden" />}

              {view === 'coverage' ? (
                <div className="p-4">
                  <CoveragePanel
                    model={model}
                    pods={pods}
                    brandFilter={filters.brand}
                    processFilter={filters.process}
                    podFilter={filters.pod}
                    onDay={setSummaryDate}
                  />
                </div>
              ) : rows.length === 0 ? (
                empty
              ) : view === 'employees' ? (
                <RosterTable
                  rows={rows}
                  brands={brandMap}
                  date={filters.date}
                  onEdit={(employeeId, date) => setEdit({ employeeId, date })}
                  onOpenCalendar={(id) => state.update({ q: id, view: '' })}
                />
              ) : groups && groups.length === 0 ? (
                empty
              ) : isMobile ? (
                <RosterMobileView
                  key={`${month}-${filters.date}`}
                  model={model}
                  rows={rows}
                  groups={groups}
                  brands={brandMap}
                  leaveTypes={leaveTypeMap}
                  initialDate={focusDate}
                  onEdit={(employeeId, date) => setEdit({ employeeId, date })}
                  onDay={setSummaryDate}
                />
              ) : (
                <RosterGrid
                  days={model.days}
                  rows={groups ? undefined : rows}
                  groups={groups}
                  brands={brandMap}
                  leaveTypes={leaveTypeMap}
                  highlightDate={filters.date}
                  onEdit={(employeeId, date) => setEdit({ employeeId, date })}
                  onDay={setSummaryDate}
                />
              )}
            </section>
          </div>
        </div>
      </div>

      <UnsavedBar count={draft.changeCount} onSave={save} onReset={requestReset} />

      <AssignmentModal
        target={edit}
        rows={model.rows}
        days={model.days}
        brands={brands}
        entries={draft.entries}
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
      <CopyMonthDialog
        key={`${month}-${copyOpen}`}
        open={copyOpen}
        month={month}
        sourceMonth={prevMonth}
        source={plans[prevMonth]}
        currentCount={draft.entries.length}
        onCopy={copyPrevious}
        onClose={() => setCopyOpen(false)}
      />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      <UnsavedChangesDialog
        open={pendingMonth !== null || blocker.state === 'blocked'}
        count={draft.changeCount}
        destination={pendingMonth ? formatMonthKey(pendingMonth) : 'another page'}
        onStay={() => {
          setPendingMonth(null)
          if (blocker.state === 'blocked') blocker.reset()
        }}
        onDiscard={() => {
          draft.discard()
          if (pendingMonth) state.setMonth(pendingMonth)
          setPendingMonth(null)
          if (blocker.state === 'blocked') blocker.proceed()
        }}
        onSave={() => {
          if (!save()) {
            setPendingMonth(null)
            if (blocker.state === 'blocked') blocker.reset()
            return
          }
          if (pendingMonth) state.setMonth(pendingMonth)
          setPendingMonth(null)
          if (blocker.state === 'blocked') blocker.proceed()
        }}
      />
    </div>
  )
}
