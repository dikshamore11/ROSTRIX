/**
 * Roster coverage — required vs assigned for every brand-process-day of a
 * month, computed from roster entries (not the profile-based forecast).
 * Only valid shifts count: a shift that conflicts with leave, a weekly off or
 * the operating calendar is not real coverage.
 */
import { COVERAGE_TARGET } from '@/lib/brands'
import type { Brand, RosterEntry } from '@/types/domain'
import { buildDemand } from './rosterEngine'

export interface SlotCoverage {
  date: string
  required: number
  assigned: number
  employeeIds: string[]
  shortage: number
  surplus: number
  holiday: boolean
}

export interface ProcessRosterCoverage {
  key: string
  brand: Brand
  processId: string
  minStaff: number
  /** Operating days only, keyed by date. */
  days: Map<string, SlotCoverage>
  operatingDays: number
  required: number
  /** Σ min(assigned, required). */
  filled: number
  assigned: number
  shortage: number
  surplus: number
  understaffedDays: number
  percent: number | null
}

export interface DayCoverageTotals {
  required: number
  filled: number
  assigned: number
  shortage: number
  surplus: number
  percent: number | null
}

export interface RosterCoverage {
  processes: ProcessRosterCoverage[]
  byDate: Map<string, DayCoverageTotals>
  required: number
  filled: number
  shortage: number
  surplus: number
  understaffedSlots: number
  percent: number | null
  onTarget: boolean
}

export const coveragePercent = (filled: number, required: number) => (required > 0 ? Math.round((filled / required) * 1000) / 10 : null)

export function getRosterCoverage(dates: string[], brands: Brand[], validShifts: RosterEntry[], holidays: Set<string>): RosterCoverage {
  const assignedBySlot = new Map<string, string[]>()
  for (const e of validShifts) {
    if (e.kind !== 'shift' || !e.brandId || !e.processId) continue
    const key = `${e.brandId}|${e.processId}|${e.date}`
    const list = assignedBySlot.get(key)
    if (list) list.push(e.employeeId)
    else assignedBySlot.set(key, [e.employeeId])
  }

  const byKey = new Map<string, ProcessRosterCoverage>()
  const brandById = new Map(brands.map((b) => [b.id, b]))
  // Keep every tracked brand process, even one with no operating day this month.
  for (const brand of brands) {
    if (brand.status === 'paused') continue
    for (const rule of brand.processes) {
      const key = `${brand.id}|${rule.processId}`
      byKey.set(key, {
        key,
        brand,
        processId: rule.processId,
        minStaff: rule.minStaff,
        days: new Map(),
        operatingDays: 0,
        required: 0,
        filled: 0,
        assigned: 0,
        shortage: 0,
        surplus: 0,
        understaffedDays: 0,
        percent: null,
      })
    }
  }

  const byDate = new Map<string, DayCoverageTotals>(dates.map((d) => [d, { required: 0, filled: 0, assigned: 0, shortage: 0, surplus: 0, percent: null }]))

  for (const slot of buildDemand(dates, brands, holidays)) {
    const row = byKey.get(`${slot.brandId}|${slot.processId}`)
    if (!row || !brandById.has(slot.brandId)) continue
    const employeeIds = assignedBySlot.get(`${slot.brandId}|${slot.processId}|${slot.date}`) ?? []
    const assigned = employeeIds.length
    const filled = Math.min(assigned, slot.required)
    const cell: SlotCoverage = {
      date: slot.date,
      required: slot.required,
      assigned,
      employeeIds,
      shortage: slot.required - filled,
      surplus: Math.max(0, assigned - slot.required),
      holiday: slot.holiday,
    }
    row.days.set(slot.date, cell)
    row.operatingDays++
    row.required += cell.required
    row.filled += filled
    row.assigned += assigned
    row.shortage += cell.shortage
    row.surplus += cell.surplus
    if (cell.shortage > 0) row.understaffedDays++

    const day = byDate.get(slot.date)
    if (day) {
      day.required += cell.required
      day.filled += filled
      day.assigned += assigned
      day.shortage += cell.shortage
      day.surplus += cell.surplus
    }
  }

  const processes = [...byKey.values()].filter((p) => p.processId)
  for (const p of processes) p.percent = coveragePercent(p.filled, p.required)
  for (const d of byDate.values()) d.percent = coveragePercent(d.filled, d.required)

  const required = processes.reduce((s, p) => s + p.required, 0)
  const filled = processes.reduce((s, p) => s + p.filled, 0)
  const percent = coveragePercent(filled, required)
  return {
    processes,
    byDate,
    required,
    filled,
    shortage: required - filled,
    surplus: processes.reduce((s, p) => s + p.surplus, 0),
    understaffedSlots: processes.reduce((s, p) => s + p.understaffedDays, 0),
    percent,
    onTarget: percent === null || percent >= COVERAGE_TARGET,
  }
}
