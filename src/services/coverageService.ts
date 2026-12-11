/**
 * Brand coverage forecasting.
 *
 * For each operating day in the forecast window, an assigned employee counts
 * as available for a brand process when their roster day shows them working
 * (not on leave, weekly off or — unless the process runs on holidays — a
 * public holiday) AND:
 *   • the month has a saved roster → they are rostered on THIS brand process
 *     that day (one person can only fill one slot, matching roster coverage);
 *   • no saved roster yet → they are mapped to the process (a forecast:
 *     people shared across brands count towards each brand).
 */
import { COVERAGE_TARGET, COVERAGE_WINDOW_DAYS } from '@/lib/brands'
import { processesFor } from '@/lib/assignments'
import type { Brand, BrandProcessRule, Employee, OperatingSchedule } from '@/types/domain'
import { addDays, toIsoDate } from '@/utils/date'
import { findHoliday, findProcess } from './catalogService'
import { effectiveSchedule, isOperatingDay } from './operatingCalendar'
import { rosterPlanService } from './rosterPlanService'
import { getRosterDay, startOfToday } from './rosterService'

export type ProcessHealth = 'healthy' | 'at_risk' | 'understaffed' | 'unstaffed'

export interface ProcessDay {
  processId: string
  operating: boolean
  required: number
  available: number
  availableIds: string[]
}

export interface CoverageDay {
  date: string
  holiday?: string
  /** True if any process operates this day. */
  operating: boolean
  required: number
  /** Σ min(available, required) across processes. */
  filled: number
  percent: number | null
  /** Distinct employees available for at least one operating process. */
  onDuty: number
  belowMinimum: boolean
  processes: ProcessDay[]
}

export interface ProcessCoverage {
  processId: string
  rule: BrandProcessRule
  schedule: OperatingSchedule
  inherited: boolean
  /** Inactive processes keep links/assignments but have no staffing requirement. */
  inactive: boolean
  minStaff: number
  /** Assigned employees who aren't inactive. */
  assigned: Employee[]
  /** Headcount needed to cover every operating day given 6-day working weeks. */
  recommended: number
  operatingDays: number
  gapDays: number
  percent: number | null
  health: ProcessHealth
}

export interface CoverageGap {
  date: string
  holiday?: string
  /** `null` = brand-level minimum daily coverage breached. */
  processId: string | null
  required: number
  available: number
  shortfall: number
}

export interface BrandCoverage {
  brandId: string
  /** Paused brands have no staffing requirement. */
  tracked: boolean
  percent: number | null
  onTarget: boolean
  days: CoverageDay[]
  processes: ProcessCoverage[]
  gaps: CoverageGap[]
  assignedCount: number
  understaffed: ProcessCoverage[]
  trackedProcesses: number
}

export { effectiveSchedule, isOperatingDay }

/** Headcount to staff `minStaff` every operating day when each person works ≤ 6 days a week. */
export const recommendedHeadcount = (minStaff: number, operatingDaysPerWeek: number) =>
  Math.max(minStaff, Math.ceil((minStaff * operatingDaysPerWeek) / 6))

const pct = (filled: number, required: number) => (required > 0 ? Math.round((filled / required) * 1000) / 10 : null)

export function getBrandCoverage(brand: Brand, employees: Employee[], days = COVERAGE_WINDOW_DAYS, from = startOfToday()): BrandCoverage {
  const tracked = brand.status !== 'paused'
  const staff = employees.filter((e) => e.status !== 'inactive' && processesFor(e, brand.id).length > 0)
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i))

  const working = new Map<string, boolean>()
  const isWorking = (e: Employee, date: Date, holidayDuty: boolean) => {
    const key = `${e.id}|${date.getTime()}|${holidayDuty}`
    let v = working.get(key)
    if (v === undefined) {
      v = getRosterDay(e, date, from, { holidayDuty }).status === 'working'
      working.set(key, v)
    }
    return v
  }

  /** Available for this brand process on `date` (see the module comment). */
  const isAvailableFor = (e: Employee, date: Date, holidayDuty: boolean, processId: string) => {
    if (!isWorking(e, date, holidayDuty)) return false
    const iso = toIsoDate(date)
    if (!rosterPlanService.getMonth(iso.slice(0, 7))) return true
    const entry = rosterPlanService.getEntry(e.id, iso)
    return entry?.kind === 'shift' && entry.brandId === brand.id && entry.processId === processId
  }

  const rules = brand.processes.map((rule) => ({
    rule,
    inactive: findProcess(rule.processId)?.status === 'inactive',
    schedule: effectiveSchedule(brand, rule),
    assigned: staff.filter((e) => processesFor(e, brand.id).includes(rule.processId)),
  }))

  const coverageDays: CoverageDay[] = dates.map((date) => {
    const holiday = findHoliday(toIsoDate(date))?.name
    const onDuty = new Set<string>()
    const processes: ProcessDay[] = rules.map(({ rule, schedule, assigned, inactive }) => {
      const operating = tracked && !inactive && isOperatingDay(schedule, date)
      const availableIds = operating ? assigned.filter((e) => isAvailableFor(e, date, schedule.holidayPolicy === 'open', rule.processId)).map((e) => e.id) : []
      availableIds.forEach((id) => onDuty.add(id))
      return { processId: rule.processId, operating, required: operating ? rule.minStaff : 0, available: availableIds.length, availableIds }
    })
    const operating = processes.some((p) => p.operating)
    const required = processes.reduce((s, p) => s + p.required, 0)
    const filled = processes.reduce((s, p) => s + Math.min(p.available, p.required), 0)
    return {
      date: toIsoDate(date),
      holiday,
      operating,
      required,
      filled,
      percent: pct(filled, required),
      onDuty: onDuty.size,
      belowMinimum: operating && onDuty.size < brand.minDailyCoverage,
      processes,
    }
  })

  const gaps: CoverageGap[] = []
  for (const day of coverageDays) {
    for (const p of day.processes) {
      if (p.operating && p.available < p.required) {
        gaps.push({ date: day.date, holiday: day.holiday, processId: p.processId, required: p.required, available: p.available, shortfall: p.required - p.available })
      }
    }
    if (day.belowMinimum) {
      gaps.push({ date: day.date, holiday: day.holiday, processId: null, required: brand.minDailyCoverage, available: day.onDuty, shortfall: brand.minDailyCoverage - day.onDuty })
    }
  }

  const processes: ProcessCoverage[] = rules.map(({ rule, schedule, assigned, inactive }, i) => {
    const perDay = coverageDays.map((d) => d.processes[i]).filter((p) => p.operating)
    const required = perDay.reduce((s, p) => s + p.required, 0)
    const filled = perDay.reduce((s, p) => s + Math.min(p.available, p.required), 0)
    const gapDays = perDay.filter((p) => p.available < p.required).length
    const recommended = recommendedHeadcount(rule.minStaff, schedule.days.length)
    const health: ProcessHealth =
      assigned.length === 0 ? 'unstaffed' : assigned.length < recommended ? 'understaffed' : gapDays > 0 ? 'at_risk' : 'healthy'
    return {
      processId: rule.processId,
      rule,
      schedule,
      inherited: rule.schedule === null,
      inactive,
      minStaff: rule.minStaff,
      assigned,
      recommended,
      operatingDays: perDay.length,
      gapDays,
      percent: tracked && !inactive ? pct(filled, required) : null,
      health: tracked && !inactive ? health : 'healthy',
    }
  })

  const required = coverageDays.reduce((s, d) => s + d.required, 0)
  const filled = coverageDays.reduce((s, d) => s + d.filled, 0)
  const percent = tracked ? pct(filled, required) : null

  return {
    brandId: brand.id,
    tracked,
    percent,
    onTarget: percent === null || percent >= COVERAGE_TARGET,
    days: coverageDays,
    processes,
    gaps,
    assignedCount: staff.length,
    understaffed: tracked ? processes.filter((p) => p.health !== 'healthy') : [],
    trackedProcesses: tracked ? processes.filter((p) => !p.inactive).length : 0,
  }
}

/** Coverage for many brands, keyed by brand ID. */
export function getCoverageMap(brands: Brand[], employees: Employee[]): Map<string, BrandCoverage> {
  return new Map(brands.map((b) => [b.id, getBrandCoverage(b, employees)]))
}

/** Mean coverage across tracked brands (null if none). */
export function averageCoverage(coverages: Iterable<BrandCoverage>): number | null {
  const values = [...coverages].map((c) => c.percent).filter((p): p is number => p !== null)
  return values.length ? Math.round(values.reduce((s, v) => s + v, 0) / values.length) : null
}

export const PROCESS_HEALTH: Record<ProcessHealth, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral'; description: string }> = {
  healthy: { label: 'Healthy', tone: 'success', description: 'Every operating day meets the minimum.' },
  at_risk: { label: 'At risk', tone: 'warning', description: 'Enough headcount, but leave or weekly offs leave some days short.' },
  understaffed: { label: 'Understaffed', tone: 'danger', description: 'Fewer people assigned than needed to cover every operating day.' },
  unstaffed: { label: 'Unstaffed', tone: 'danger', description: 'Nobody is assigned to this process.' },
}

/* ------------------------- Process-level coverage ------------------------- */

export type ProcessStatusLevel = 'healthy' | 'at_risk' | 'understaffed' | 'unstaffed' | 'unlinked' | 'inactive'

export const PROCESS_COVERAGE_STATUS: Record<ProcessStatusLevel, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' | 'info'; description: string }> = {
  healthy: { label: 'Fully staffed', tone: 'success', description: 'Every brand meets its minimum on every operating day.' },
  at_risk: { label: 'At risk', tone: 'warning', description: 'Headcount is enough but leave or weekly offs leave some days short.' },
  understaffed: { label: 'Understaffed', tone: 'danger', description: 'At least one brand has fewer people than it needs.' },
  unstaffed: { label: 'No employees', tone: 'danger', description: 'Linked to brands, but nobody is assigned.' },
  unlinked: { label: 'No brands', tone: 'info', description: 'Not run for any brand yet.' },
  inactive: { label: 'Inactive', tone: 'neutral', description: 'No staffing requirement while inactive.' },
}

/** One brand running a process, with that brand's coverage for it. */
export interface ProcessBrandCoverage {
  brand: Brand
  brandCoverage: BrandCoverage
  /** Index of this process inside `brandCoverage.processes` / each day's `processes`. */
  index: number
  coverage: ProcessCoverage
  /** False for paused brands or an inactive process. */
  tracked: boolean
}

export interface ProcessOverview {
  processId: string
  links: ProcessBrandCoverage[]
  /** Σ minimum staff per day across tracked brand links. */
  requiredPerDay: number
  /** Unique non-inactive employees assigned on any brand. */
  assigned: Employee[]
  percent: number | null
  attentionLinks: ProcessBrandCoverage[]
  unstaffedLinks: ProcessBrandCoverage[]
  status: ProcessStatusLevel
}

export function getProcessOverview(
  processId: string,
  active: boolean,
  brands: Brand[],
  employees: Employee[],
  coverageMap: Map<string, BrandCoverage> = getCoverageMap(brands, employees),
): ProcessOverview {
  const links: ProcessBrandCoverage[] = brands.flatMap((brand) => {
    const brandCoverage = coverageMap.get(brand.id) ?? getBrandCoverage(brand, employees)
    const index = brandCoverage.processes.findIndex((p) => p.processId === processId)
    if (index === -1) return []
    return [{ brand, brandCoverage, index, coverage: brandCoverage.processes[index], tracked: active && brandCoverage.tracked }]
  })
  const tracked = links.filter((l) => l.tracked)
  const assigned = [...new Map(links.flatMap((l) => l.coverage.assigned).map((e) => [e.id, e])).values()]

  let required = 0
  let filled = 0
  for (const l of tracked) {
    for (const day of l.brandCoverage.days) {
      const p = day.processes[l.index]
      required += p.required
      filled += Math.min(p.available, p.required)
    }
  }

  const attentionLinks = tracked.filter((l) => l.coverage.health !== 'healthy')
  const unstaffedLinks = tracked.filter((l) => l.coverage.assigned.length === 0)
  const status: ProcessStatusLevel = !active
    ? 'inactive'
    : links.length === 0
      ? 'unlinked'
      : tracked.length > 0 && assigned.length === 0
        ? 'unstaffed'
        : attentionLinks.some((l) => l.coverage.health === 'understaffed' || l.coverage.health === 'unstaffed')
          ? 'understaffed'
          : attentionLinks.length
            ? 'at_risk'
            : 'healthy'

  return {
    processId,
    links,
    requiredPerDay: tracked.reduce((s, l) => s + l.coverage.minStaff, 0),
    assigned,
    percent: pct(filled, required),
    attentionLinks,
    unstaffedLinks,
    status,
  }
}
