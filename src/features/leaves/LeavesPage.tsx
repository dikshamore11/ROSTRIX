import { CalendarDays, CalendarOff, CalendarPlus, Download, ListChecks, SearchX, Tags, UsersRound } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Pagination } from '@/components/ui/Pagination'
import { Tabs, type TabItem } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/toast-context'
import { useEmployees } from '@/hooks/useEmployees'
import { useLeaves, useLeaveTypes } from '@/hooks/useLeaves'
import { usePods } from '@/hooks/usePods'
import { LEAVE_STATUS } from '@/lib/leaves'
import { downloadCsv } from '@/utils/exportCsv'
import { LeaveCalendar } from './components/LeaveCalendar'
import { LeaveStats } from './components/LeaveStats'
import { LeaveTable } from './components/LeaveTable'
import { LeaveToolbar } from './components/LeaveToolbar'
import { LeaveTypesPanel } from './components/LeaveTypesPanel'
import { TeamAvailability } from './components/TeamAvailability'
import { useLeaveDialogs } from './hooks/useLeaveDialogs'
import { useLeaveDirectoryState, type LeaveTab } from './hooks/useLeaveDirectoryState'
import { buildLeaveRows, filterLeaveRows, getLeaveKpis, PHASE_LABEL, sortLeaveRows } from './model'

const PAGE_SIZE = 10

export default function LeavesPage() {
  const toast = useToast()
  const leaves = useLeaves()
  const types = useLeaveTypes()
  const employees = useEmployees()
  const pods = usePods()
  const directory = useLeaveDirectoryState()
  const { filters, sort, tab, page } = directory
  const dialogs = useLeaveDialogs()

  const rows = useMemo(() => buildLeaveRows(leaves, employees, pods, types), [leaves, employees, pods, types])
  const kpis = useMemo(() => getLeaveKpis(leaves), [leaves])
  const results = useMemo(() => sortLeaveRows(filterLeaveRows(rows, filters), sort), [rows, filters, sort])
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE))
  const current = Math.min(page, pageCount)
  const visible = results.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  // Deep links: /leaves?apply=EMP-1001 opens the apply drawer for that employee.
  const applyFor = directory.params.get('apply')
  const { update } = directory
  const { openApply } = dialogs
  useEffect(() => {
    if (applyFor === null) return
    openApply(applyFor ? { employeeId: applyFor } : undefined)
    update({ apply: '' })
  }, [applyFor, openApply, update])

  const tabs: TabItem<LeaveTab>[] = [
    { id: 'requests', label: 'Requests', icon: ListChecks, count: leaves.length },
    { id: 'calendar', label: 'Leave calendar', icon: CalendarDays },
    { id: 'availability', label: 'Team availability', icon: UsersRound },
    { id: 'types', label: 'Leave types', icon: Tags, count: types.length },
  ]

  const exportCsv = () => {
    downloadCsv(`rostrix-leaves-${new Date().toISOString().slice(0, 10)}.csv`, [
      [
        'Request ID',
        'Employee',
        'Employee ID',
        'Pod',
        'Leave type',
        'Start',
        'End',
        'Working days',
        'Reason',
        'Notes',
        'Requested at',
        'Status',
        'Phase',
        'Decided by',
        'Decided at',
        'Decision comment',
      ],
      ...results.map(({ leave: l, employee, pod, type, phase }) => [
        l.id,
        employee?.name ?? 'Deleted',
        l.employeeId,
        pod?.name,
        type?.name ?? l.typeId,
        l.startDate,
        l.endDate,
        l.days,
        l.reason,
        l.notes,
        l.requestedAt,
        LEAVE_STATUS[l.status].label,
        PHASE_LABEL[phase],
        l.decidedBy,
        l.decidedAt,
        l.decisionComment,
      ]),
    ])
    toast({ title: 'Leave requests exported', description: `${results.length} request${results.length === 1 ? '' : 's'} exported to CSV.`, tone: 'success' })
  }

  return (
    <div className="page">
      <PageHeader
        title="Leave Management"
        description="Review and approve leave, plan around absences and keep rosters accurate — only approved leave affects availability."
        actions={
          <>
            <button type="button" className="btn btn-secondary h-10 rounded-xl shadow-card" onClick={exportCsv} disabled={results.length === 0}>
              <Download className="size-4" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button
              type="button"
              onClick={() => dialogs.openApply()}
              className="btn btn-primary h-10 rounded-xl bg-linear-to-r from-brand-600 to-violet-600 shadow-md shadow-brand-600/25 hover:from-brand-700 hover:to-violet-700"
            >
              <CalendarPlus className="size-4" />
              Apply for leave
            </button>
          </>
        }
      />

      <LeaveStats
        kpis={kpis}
        status={filters.status}
        period={filters.period}
        onStatus={(s) => directory.update({ status: s, period: '', page: '', tab: '' })}
        onPeriod={(p, s = '') => directory.update({ period: p, status: s, page: '', tab: '' })}
      />

      <div>
        <Tabs tabs={tabs} value={tab} onChange={directory.setTab} label="Leave management sections" idPrefix="leaves" />
        <div id={`leaves-panel-${tab}`} role="tabpanel" aria-labelledby={`leaves-tab-${tab}`} className="pt-6">
          {tab === 'requests' && (
            <section className="card overflow-hidden">
              <LeaveToolbar
                filters={filters}
                sort={sort}
                activeFilterCount={directory.activeFilterCount}
                onFilter={directory.setFilter}
                onSort={directory.setSort}
                onClear={directory.clearFilters}
              />
              {leaves.length === 0 ? (
                <EmptyState
                  icon={CalendarOff}
                  title="No leave requests yet"
                  description="Requests appear here once someone applies for leave."
                  action={
                    <button type="button" className="btn btn-primary" onClick={() => dialogs.openApply()}>
                      <CalendarPlus className="size-4" /> Apply for leave
                    </button>
                  }
                />
              ) : results.length === 0 ? (
                <EmptyState
                  icon={SearchX}
                  title="No requests match your filters"
                  description="Try a different search term or remove some filters."
                  action={
                    <button type="button" className="btn btn-secondary" onClick={directory.clearFilters}>
                      Clear all filters
                    </button>
                  }
                />
              ) : (
                <>
                  <LeaveTable
                    rows={visible}
                    sort={sort}
                    onSort={directory.setSort}
                    onView={dialogs.openView}
                    onDecide={dialogs.openDecision}
                    onEdit={dialogs.openEdit}
                    onDelete={dialogs.openDelete}
                  />
                  <div className="border-t border-border px-5 py-3.5">
                    <Pagination page={current} pageSize={PAGE_SIZE} total={results.length} onChange={directory.setPage} itemLabel="requests" />
                  </div>
                </>
              )}
            </section>
          )}
          {tab === 'calendar' && <LeaveCalendar rows={rows} onView={dialogs.openView} />}
          {tab === 'availability' && <TeamAvailability rows={rows} onView={dialogs.openView} />}
          {tab === 'types' && <LeaveTypesPanel />}
        </div>
      </div>

      {dialogs.dialogs}
    </div>
  )
}
