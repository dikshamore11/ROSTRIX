/**
 * Assessment scenario on the REAL demo dataset (not fixtures):
 *   • generation respects operating calendars, public holidays, weekly offs,
 *     approved leave (incl. comp-offs) and minimum staffing;
 *   • a post-generation availability change (leave approved after the roster
 *     was published) is predicted before approval and identified as a
 *     coverage gap afterwards.
 * Today is 15 Dec 2026 (tests/setup.ts); the test month is January 2027.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { WEEKDAY_BY_JS_DAY } from '@/lib/workforce'
import type { RosterEntry } from '@/types/domain'
import { importServices, maxFillable } from './fixtures'

const MONTH = '2027-01'
type Ctx = Awaited<ReturnType<typeof load>>

async function load() {
  localStorage.clear()
  const [employees, brands, processes, pods, leaves, generator, plan, validation, availability, impact, model, catalog, opCal] = await Promise.all([
    import('@/services/employeeService'),
    import('@/services/brandService'),
    import('@/services/processService'),
    import('@/services/podService'),
    import('@/services/leaveService'),
    import('@/services/rosterGenerator'),
    import('@/services/rosterPlanService'),
    import('@/services/rosterValidation'),
    import('@/services/rosterAvailability'),
    import('@/services/leaveImpact'),
    import('@/features/roster/model'),
    import('@/services/catalogService'),
    import('@/services/operatingCalendar'),
  ])
  const data = () => ({
    employees: employees.employeeService.list(),
    brands: brands.brandService.list(),
    processes: processes.processService.list(),
    pods: podsList(),
  })
  const podsList = () => pods.podService.list()
  return { employees, brands, leaves, generator, plan, validation, availability, impact, model, catalog, opCal, data }
}

let c: Ctx
let entries: RosterEntry[]
let generated: ReturnType<Ctx['generator']['generateRoster']>
beforeAll(async () => {
  c = await load()
  const { employees, brands, processes } = c.data()
  generated = c.generator.generateRoster(c.generator.defaultGeneratorConfig(MONTH), { employees, brands, processes, published: [] })
  entries = generated.entries
})

const shifts = () => entries.filter((e) => e.kind === 'shift')

describe('generation on the real dataset respects every scheduling rule', () => {
  it('passes the full publish validation (mapping, leave, weekly off, calendars, overlaps, duplicates)', () => {
    const { employees, brands } = c.data()
    expect(c.validation.validateRoster(MONTH, entries, employees, { brands: new Map(brands.map((b) => [b.id, b])) })).toEqual([])
    expect(shifts().length).toBeGreaterThan(300)
  })

  it('never schedules a weekly off, approved leave or a comp-off', () => {
    const people = new Map(c.data().employees.map((e) => [e.id, e]))
    for (const e of shifts()) {
      const p = people.get(e.employeeId)!
      expect(p.weeklyOff).not.toContain(WEEKDAY_BY_JS_DAY[new Date(`${e.date}T00:00:00`).getDay()])
      expect(c.availability.getAvailability(p, e.date).status).not.toBe('leave')
    }
    const compOff = c.leaves.leaveService.list().find((l) => l.typeId === 'comp_off' && l.status === 'approved' && l.startDate.startsWith(MONTH))!
    expect(compOff).toBeDefined()
    expect(shifts().some((e) => e.employeeId === compOff.employeeId && e.date >= compOff.startDate && e.date <= compOff.endDate)).toBe(false)
  })

  it('follows brand / process operating calendars and holiday policies (Republic Day, 26 Jan)', () => {
    expect(c.catalog.findHoliday(`${MONTH}-26`)?.name).toBe('Republic Day')
    const brands = new Map(c.data().brands.map((b) => [b.id, b]))
    for (const e of shifts()) {
      const brand = brands.get(e.brandId!)!
      expect(brand.status).not.toBe('paused')
      const rule = brand.processes.find((r) => r.processId === e.processId)!
      const schedule = c.opCal.effectiveSchedule(brand, rule)
      expect(c.opCal.isOperatingDay(schedule, new Date(`${e.date}T00:00:00`))).toBe(true)
      if (e.date === `${MONTH}-26`) expect(schedule.holidayPolicy).toBe('open')
    }
    // Closed-on-holiday brands really are empty on the holiday, open ones are staffed.
    const onHoliday = shifts().filter((e) => e.date === `${MONTH}-26`)
    expect(onHoliday.length).toBeGreaterThan(0)
    expect(onHoliday.every((e) => c.opCal.effectiveSchedule(brands.get(e.brandId!)!, brands.get(e.brandId!)!.processes.find((r) => r.processId === e.processId)!).holidayPolicy === 'open')).toBe(true)
  })

  it('meets minimum staffing as far as the workforce allows, and reports every shortfall it cannot fill', async () => {
    const { employees, pods, brands } = c.data()
    const m = c.model.buildRosterModel(MONTH, employees, pods, brands, entries)
    expect(m.coverage.required).toBe(generated.stats.required)
    expect(m.coverage.filled).toBe(generated.stats.filled)
    // Independent upper bound (per-day bipartite matching of eligible people to minimum-staffing positions).
    const bound = maxFillable(await importServices(), MONTH, { employees, brands }, { allowCrossPod: true })
    console.log(`January 2027 on the demo dataset: filled ${m.coverage.filled}/${m.coverage.required} (${m.coverage.percent}%), matching bound ${bound}`)
    expect(m.coverage.filled).toBeGreaterThanOrEqual(Math.floor(bound * 0.98))
    // Shortages are explicit per brand-process-day, never hidden.
    const short = m.coverage.processes.flatMap((p) => [...p.days.values()].filter((d) => d.shortage > 0))
    expect(short.reduce((s, d) => s + d.shortage, 0)).toBe(m.coverage.shortage)
  })
})

describe('post-generation availability change', () => {
  it('approving leave after publishing is predicted, then flagged as a conflict and a coverage gap', () => {
    const saved = c.plan.rosterPlanService.saveMonth(MONTH, entries, { expectedRevision: null })
    expect(saved.revision).toBe(1)
    const { employees, pods, brands } = c.data()
    const before = c.model.buildRosterModel(MONTH, employees, pods, brands, saved.entries)

    // A brand-process-day staffed exactly at its minimum, mid-month on a weekday.
    const slot = before.coverage.processes
      .flatMap((p) => [...p.days.values()].map((d) => ({ p, d })))
      .find(({ d }) => d.date >= `${MONTH}-18` && d.required > 0 && d.assigned === d.required && !d.holiday)!
    expect(slot).toBeDefined()
    const victimId = slot.d.employeeIds[0]
    const victim = employees.find((e) => e.id === victimId)!

    // Leave requested through the real workflow.
    const req = c.leaves.leaveService.apply({ employeeId: victimId, typeId: 'casual', startDate: slot.d.date, endDate: slot.d.date, reason: 'Family emergency after the roster was published.' })
    const predicted = c.impact.getLeaveImpact(req, employees, brands)
    expect(predicted.some((i) => i.brand.id === slot.p.brand.id && i.processId === slot.p.processId && i.shortDays.some((d) => d.date === slot.d.date && d.causedByLeave))).toBe(true)

    c.leaves.leaveService.decide(req.id, 'approved')
    const after = c.model.buildRosterModel(MONTH, c.data().employees, pods, brands, c.plan.rosterPlanService.getMonth(MONTH)!.entries)

    // The rostered shift is now a conflict with the reason…
    const cell = after.rows.find((r) => r.employee.id === victimId)!.cellByDate.get(slot.d.date)!
    expect(cell.conflict).toBe(true)
    expect(cell.issues.find((i) => i.level === 'error')).toMatchObject({ code: 'leave', message: expect.stringContaining(victim.name) })
    // …it no longer counts as coverage, so the gap appears on that exact brand-process-day…
    const gap = after.coverage.processes.find((p) => p.key === slot.p.key)!.days.get(slot.d.date)!
    expect(gap.assigned).toBe(slot.d.assigned - 1)
    expect(gap.shortage).toBe(1)
    expect(after.kpis.openSlots).toBe(before.kpis.openSlots + 1)
    expect(after.kpis.conflicts).toBe(before.kpis.conflicts + 1)
    // …and publishing is blocked until it is resolved.
    expect(() => c.plan.rosterPlanService.saveMonth(MONTH, c.plan.rosterPlanService.getMonth(MONTH)!.entries)).toThrow(/approved leave/)
  })
})
