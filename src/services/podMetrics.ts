/**
 * Derived pod statistics: headcount, lead health, coverage and availability.
 * Everything is computed from live employee / brand / coverage data; nothing
 * here is stored.
 */
import { COVERAGE_TARGET, COVERAGE_WINDOW_DAYS } from '@/lib/brands'
import type { Brand, Employee, Pod, RosterDayStatus } from '@/types/domain'
import { addDays, toIsoDate } from '@/utils/date'
import { findHoliday } from './catalogService'
import { averageCoverage, type BrandCoverage } from './coverageService'
import { podBrands, podLead, podMembers, podProcessIds } from './podAssignmentService'
import { getRosterDay, startOfToday } from './rosterService'

export interface PodOverview {
  pod: Pod
  lead: Employee | null
  members: Employee[]
  /** Status `active` and not on leave today. `active + onLeave + inactive = members`. */
  active: Employee[]
  /** Status `on_leave` or on approved leave today. */
  onLeave: Employee[]
  inactive: Employee[]
  brands: Brand[]
  processIds: string[]
  /** Members with at least one brand assignment. */
  assigned: Employee[]
  coverage: number | null
  trackedBrands: number
  /** Understaffed brand processes across the pod's brands. */
  understaffed: number
  issues: string[]
}

const todayStatus = (e: Employee, today: Date): RosterDayStatus => getRosterDay(e, today, today).status

export function getPodOverview(pod: Pod, employees: Employee[], brands: Brand[], coverageMap: Map<string, BrandCoverage>): PodOverview {
  const today = startOfToday()
  const members = podMembers(pod.id, employees)
  const lead = podLead(pod, employees)
  const ownBrands = podBrands(pod.id, brands)
  const coverages = ownBrands.map((b) => coverageMap.get(b.id)).filter((c): c is BrandCoverage => !!c && c.tracked)
  const onLeave = members.filter((e) => e.status === 'on_leave' || (e.status === 'active' && todayStatus(e, today) === 'leave'))
  const coverage = averageCoverage(coverages)
  const understaffed = coverages.reduce((n, c) => n + c.understaffed.length, 0)

  const issues: string[] = []
  if (!lead) issues.push(pod.leadId ? 'Lead is inactive or left the pod' : 'No pod lead assigned')
  if (coverage !== null && coverage < COVERAGE_TARGET) issues.push(`Coverage ${coverage}% is below the ${COVERAGE_TARGET}% target`)
  if (understaffed) issues.push(`${understaffed} understaffed brand process${understaffed === 1 ? '' : 'es'}`)
  if (pod.status === 'active' && members.filter((e) => e.status !== 'inactive').length === 0) issues.push('No active members')

  return {
    pod,
    lead,
    members,
    active: members.filter((e) => e.status === 'active' && !onLeave.includes(e)),
    onLeave,
    inactive: members.filter((e) => e.status === 'inactive'),
    brands: ownBrands,
    processIds: podProcessIds(pod, brands),
    assigned: members.filter((e) => e.assignments.length > 0),
    coverage,
    trackedBrands: coverages.length,
    understaffed,
    issues,
  }
}

export interface PodAvailabilityDay {
  date: string
  holiday?: string
  working: string[]
  weeklyOff: string[]
  leave: string[]
  /** Off for a public holiday. */
  holidayOff: string[]
  /** Seats required that day by the pod's tracked brands. */
  required: number
  /** Unfilled seats on the pod's brands (from the coverage forecast). */
  shortfall: number
}

/** Day-by-day availability of a pod's members over the coverage window. */
export function getPodAvailability(pod: Pod, employees: Employee[], brands: Brand[], coverageMap: Map<string, BrandCoverage>, days = COVERAGE_WINDOW_DAYS): PodAvailabilityDay[] {
  const today = startOfToday()
  const members = podMembers(pod.id, employees).filter((e) => e.status !== 'inactive')
  const coverages = podBrands(pod.id, brands)
    .map((b) => coverageMap.get(b.id))
    .filter((c): c is BrandCoverage => !!c && c.tracked)

  return Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i)
    const iso = toIsoDate(date)
    const day: PodAvailabilityDay = { date: iso, holiday: findHoliday(iso)?.name, working: [], weeklyOff: [], leave: [], holidayOff: [], required: 0, shortfall: 0 }
    for (const e of members) {
      const status = getRosterDay(e, date, today).status
      if (status === 'working') day.working.push(e.id)
      else if (status === 'weekly_off') day.weeklyOff.push(e.id)
      else if (status === 'leave') day.leave.push(e.id)
      else if (status === 'holiday') day.holidayOff.push(e.id)
    }
    for (const c of coverages) {
      const d = c.days.find((x) => x.date === iso)
      if (d) day.required += d.required
      day.shortfall += c.gaps.filter((g) => g.date === iso && g.processId !== null).reduce((s, g) => s + g.shortfall, 0)
    }
    return day
  })
}
