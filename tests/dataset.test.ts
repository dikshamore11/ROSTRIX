/**
 * Assessment dataset audit: the demo seed a fresh install starts from must
 * contain a realistic, varied workforce (see the thresholds below). Runs
 * against the real seed builders and services, not hand-made fixtures.
 */
import { beforeAll, describe, expect, it } from 'vitest'

type Svc = Awaited<ReturnType<typeof load>>
async function load() {
  localStorage.clear()
  const [employees, brands, processes, pods, leaves, leaveTypes, catalog, roster] = await Promise.all([
    import('@/services/employeeService'),
    import('@/services/brandService'),
    import('@/services/processService'),
    import('@/services/podService'),
    import('@/services/leaveService'),
    import('@/services/leaveTypeService'),
    import('@/services/catalogService'),
    import('@/services/rosterPlanService'),
  ])
  return {
    employees: employees.employeeService.list(),
    brands: brands.brandService.list(),
    processes: processes.processService.list(),
    pods: pods.podService.list(),
    leaves: leaves.leaveService.list(),
    leaveTypes: leaves && leaveTypes.leaveTypeService.list(),
    holidays: catalog.getPublicHolidays(),
    plans: roster.rosterPlanService,
  }
}

let d: Svc
beforeAll(async () => {
  d = await load()
  const mapped = (brandId: string) => d.employees.filter((e) => e.status !== 'inactive' && e.assignments.some((a) => a.brandId === brandId)).length
  const sharedProcesses = d.processes.filter((p) => d.brands.filter((b) => b.processes.some((r) => r.processId === p.id)).length > 1)
  console.log(
    JSON.stringify(
      {
        employees: d.employees.length,
        byStatus: Object.fromEntries(['active', 'on_leave', 'inactive'].map((s) => [s, d.employees.filter((e) => e.status === s).length])),
        pods: d.pods.map((p) => `${p.name}: ${d.employees.filter((e) => e.podId === p.id).length} people, ${d.brands.filter((b) => b.podId === p.id).length} brands`),
        brands: d.brands.map((b) => `${b.name} (${b.status}) — ${mapped(b.id)} mapped, min/day ${b.minDailyCoverage}, ${b.schedule.days.length} days/wk, holidays ${b.schedule.holidayPolicy}`),
        sharedProcesses: sharedProcesses.map((p) => p.name),
        leaveTypes: d.leaveTypes.map((t) => t.code),
        leaves: d.leaves.length,
      },
      null,
      1,
    ),
  )
})

const mappedTo = (brandId: string) => d.employees.filter((e) => e.status !== 'inactive' && e.assignments.some((a) => a.brandId === brandId))

describe('assessment dataset', () => {
  it('has at least 30 realistic employees with unique ids, names and emails', () => {
    expect(d.employees.length).toBeGreaterThanOrEqual(30)
    expect(new Set(d.employees.map((e) => e.id)).size).toBe(d.employees.length)
    expect(new Set(d.employees.map((e) => e.email)).size).toBe(d.employees.length)
    for (const e of d.employees) {
      expect(e.name).toMatch(/^[A-Z][a-z]+ [A-Z]/)
      expect(e.email).toMatch(/@/)
      expect(e.weeklyOff.length).toBeGreaterThan(0)
    }
    // A realistic mix of statuses and shifts.
    expect(new Set(d.employees.map((e) => e.status)).size).toBeGreaterThanOrEqual(2)
    expect(new Set(d.employees.map((e) => e.shift)).size).toBeGreaterThanOrEqual(2)
  })

  it('has multiple pods, each with members, a lead and brands', () => {
    expect(d.pods.length).toBeGreaterThanOrEqual(3)
    for (const p of d.pods) {
      expect(d.employees.some((e) => e.podId === p.id)).toBe(true)
      expect(d.employees.find((e) => e.id === p.leadId)?.podId).toBe(p.id)
      expect(d.brands.some((b) => b.podId === p.id)).toBe(true)
    }
  })

  it('has multiple brands, including single-resource and multi-resource brands', () => {
    expect(d.brands.length).toBeGreaterThanOrEqual(8)
    const single = d.brands.filter((b) => b.status !== 'paused' && mappedTo(b.id).length === 1)
    const multi = d.brands.filter((b) => mappedTo(b.id).length >= 3)
    expect(single.length).toBeGreaterThanOrEqual(1)
    expect(multi.length).toBeGreaterThanOrEqual(3)
  })

  it('has processes shared across brands and pods', () => {
    const shared = d.processes.filter((p) => d.brands.filter((b) => b.processes.some((r) => r.processId === p.id)).length > 1)
    expect(shared.length).toBeGreaterThanOrEqual(3)
    const acrossPods = shared.filter((p) => new Set(d.brands.filter((b) => b.processes.some((r) => r.processId === p.id)).map((b) => b.podId)).size > 1)
    expect(acrossPods.length).toBeGreaterThanOrEqual(2)
    // Some employees handle more than one process.
    expect(d.employees.filter((e) => new Set(e.assignments.flatMap((a) => a.processIds)).size > 1).length).toBeGreaterThanOrEqual(5)
  })

  it('has varied operating calendars and minimum staffing rules', () => {
    expect(new Set(d.brands.map((b) => `${b.schedule.days.join()}|${b.schedule.holidayPolicy}`)).size).toBeGreaterThanOrEqual(3)
    expect(d.brands.some((b) => b.processes.some((r) => r.schedule))).toBe(true) // process-level calendar override
    expect(new Set(d.brands.flatMap((b) => b.processes.map((r) => r.minStaff))).size).toBeGreaterThanOrEqual(2)
    expect(d.brands.every((b) => b.minDailyCoverage >= 1 && b.processes.every((r) => r.minStaff >= 1))).toBe(true)
  })

  it('has public holidays, weekly offs on different days, planned leave and comp-offs', () => {
    expect(d.holidays.filter((h) => h.date.startsWith('2027-')).length).toBeGreaterThanOrEqual(3)
    expect(new Set(d.employees.flatMap((e) => e.weeklyOff)).size).toBeGreaterThanOrEqual(5)
    const today = '2026-12-15'
    expect(d.leaves.filter((l) => l.status === 'approved' && l.startDate > today).length).toBeGreaterThanOrEqual(3) // planned
    expect(new Set(d.leaves.map((l) => l.id)).size).toBe(d.leaves.length)
    expect(d.leaves.filter((l) => l.status === 'pending').length).toBeGreaterThanOrEqual(1)
    const compOff = d.leaveTypes.find((t) => t.id === 'comp_off')
    expect(compOff?.code).toBe('CO')
    expect(d.leaves.filter((l) => l.typeId === 'comp_off' && l.status === 'approved').length).toBeGreaterThanOrEqual(2)
  })
})
