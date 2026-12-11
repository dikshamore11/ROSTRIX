/**
 * Scenario builders and invariant checks shared by the test suites.
 *
 * `loadWorld` writes a scenario into (in-memory) localStorage under the real
 * store keys, then re-imports the services so every store starts from that
 * scenario — the same path the app takes after a browser refresh.
 */
import { vi } from 'vitest'
import type { Brand, BrandProcessRule, Employee, LeaveRequest, Pod, Process, RosterEntry, ShiftId, Weekday } from '@/types/domain'

export const T = '2026-12-01T00:00:00.000Z'
export const MONTH = '2027-01'
export const ALL_DAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
export const WEEKDAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri']

export const KEYS = {
  employees: 'rostrix:employees:v2',
  brands: 'rostrix:brands:v1',
  processes: 'rostrix:processes:v1',
  pods: 'rostrix:pods:v1',
  leaves: 'rostrix:leaves:v1',
  roster: 'rostrix:roster:v1',
  drafts: 'rostrix:roster-drafts:v1',
} as const

/* --------------------------------- Builders -------------------------------- */

export const proc = (id: string, extra: Partial<Process> = {}): Process => ({
  id,
  name: id.toUpperCase(),
  shortName: id.slice(0, 4).toUpperCase(),
  description: '',
  custom: true,
  color: '#6366f1',
  category: 'other',
  status: 'active',
  priority: 'medium',
  defaultMinStaff: 1,
  createdAt: T,
  updatedAt: T,
  ...extra,
})

export const pod = (id: string, processIds: string[] = []): Pod => ({
  id,
  code: id.toUpperCase(),
  name: `Pod ${id}`,
  description: '',
  leadId: null,
  color: '#0ea5e9',
  status: 'active',
  processIds,
  createdAt: T,
  updatedAt: T,
})

export type RuleSpec = [processId: string, minStaff: number, schedule?: BrandProcessRule['schedule']]

export const brand = (id: string, podId: string, rules: RuleSpec[], extra: Partial<Brand> = {}): Brand => ({
  id,
  name: `Brand ${id}`,
  description: '',
  industry: 'Retail',
  status: 'active',
  podId,
  color: '#7c3aed',
  schedule: { days: ALL_DAYS, holidayPolicy: 'open' },
  minDailyCoverage: 0,
  processes: rules.map(([processId, minStaff, schedule]) => ({ processId, minStaff, schedule: schedule ?? null })),
  createdAt: T,
  updatedAt: T,
  ...extra,
})

export const emp = (id: string, podId: string, assignments: Record<string, string[]>, extra: Partial<Employee> = {}): Employee => {
  const list = Object.entries(assignments).map(([brandId, processIds]) => ({ brandId, processIds }))
  return {
    id,
    name: `Person ${id}`,
    email: `${id.toLowerCase()}@example.test`,
    phone: '',
    designation: 'Associate',
    podId,
    podLeadId: null,
    joiningDate: '2024-01-01',
    status: 'active',
    processIds: [...new Set(list.flatMap((a) => a.processIds))],
    assignments: list,
    weeklyOff: [],
    shift: 'general',
    location: 'Remote',
    createdAt: T,
    updatedAt: T,
    ...extra,
  }
}

export const leave = (id: string, employeeId: string, startDate: string, endDate: string, status: LeaveRequest['status'] = 'approved'): LeaveRequest => ({
  id,
  employeeId,
  typeId: 'casual',
  startDate,
  endDate,
  days: 1,
  reason: 'Test',
  status,
  requestedAt: T,
})

export const shiftEntry = (employeeId: string, date: string, brandId: string, processId: string, extra: Partial<RosterEntry> = {}): RosterEntry => ({
  employeeId,
  date,
  kind: 'shift',
  brandId,
  processId,
  shift: 'general' as ShiftId,
  source: 'manual',
  updatedAt: T,
  ...extra,
})

/* ---------------------------------- Loading -------------------------------- */

export interface World {
  employees: Employee[]
  brands: Brand[]
  processes: Process[]
  pods?: Pod[]
  leaves?: LeaveRequest[]
  roster?: Record<string, { month: string; entries: RosterEntry[]; savedAt: string; savedBy: string; revision: number }>
  drafts?: unknown
}

/** Writes the world to storage and returns freshly imported services. */
export async function loadWorld(world: World) {
  localStorage.clear()
  localStorage.setItem(KEYS.employees, JSON.stringify(world.employees))
  localStorage.setItem(KEYS.brands, JSON.stringify(world.brands))
  localStorage.setItem(KEYS.processes, JSON.stringify(world.processes))
  localStorage.setItem(KEYS.pods, JSON.stringify(world.pods ?? []))
  localStorage.setItem(KEYS.leaves, JSON.stringify(world.leaves ?? []))
  localStorage.setItem(KEYS.roster, JSON.stringify(world.roster ?? {}))
  if (world.drafts !== undefined) localStorage.setItem(KEYS.drafts, typeof world.drafts === 'string' ? world.drafts : JSON.stringify(world.drafts))
  return importServices()
}

export async function importServices() {
  vi.resetModules()
  const [generator, plan, drafts, availability, validation, coverage, brandCoverage, insights, integrity, workforce, roster, store] = await Promise.all([
    import('@/services/rosterGenerator'),
    import('@/services/rosterPlanService'),
    import('@/services/rosterDraftService'),
    import('@/services/rosterAvailability'),
    import('@/services/rosterValidation'),
    import('@/services/rosterCoverage'),
    import('@/services/coverageService'),
    import('@/services/rosterInsights'),
    import('@/services/rosterIntegrity'),
    import('@/lib/workforce'),
    import('@/lib/roster'),
    import('@/services/persistentStore'),
  ])
  return { generator, plan, drafts, availability, validation, coverage, brandCoverage, insights, integrity, workforce, roster, store }
}

export type Services = Awaited<ReturnType<typeof importServices>>

/* ------------------------------ Invariant checks ---------------------------- */

/**
 * Hard rules every generated roster must satisfy. Returns human-readable
 * violations (empty = all rules hold).
 */
export function hardConstraintViolations(
  svc: Services,
  month: string,
  entries: RosterEntry[],
  world: Pick<World, 'employees' | 'brands'>,
  opts: { allowCrossPod: boolean },
): string[] {
  const violations: string[] = []
  const people = new Map(world.employees.map((e) => [e.id, e]))
  const ctx = { brands: new Map(world.brands.map((b) => [b.id, b])) }
  const seen = new Set<string>()
  const shiftsByEmployee = new Map<string, RosterEntry[]>()

  for (const e of entries) {
    const key = `${e.employeeId}|${e.date}`
    if (seen.has(key)) violations.push(`duplicate entry ${key}`)
    seen.add(key)
    if (!e.date.startsWith(`${month}-`)) violations.push(`entry outside month ${key}`)
    if (e.kind !== 'shift') continue
    const person = people.get(e.employeeId)
    if (!person) {
      violations.push(`unknown employee ${key}`)
      continue
    }
    const issues = svc.validation.validateEntry(e, person, svc.availability.getAvailability(person, e.date), ctx)
    for (const i of issues) if (i.level === 'error') violations.push(`${key} ${e.brandId}/${e.processId}: ${i.code}`)
    if (!opts.allowCrossPod && e.source === 'generated' && ctx.brands.get(e.brandId!)?.podId !== person.podId) violations.push(`${key}: cross-pod while disabled`)
    const list = shiftsByEmployee.get(e.employeeId) ?? []
    list.push(e)
    shiftsByEmployee.set(e.employeeId, list)
  }

  for (const [id, list] of shiftsByEmployee) {
    const person = people.get(id)!
    const byDate = new Map(list.map((e) => [e.date, e.shift ?? person.shift]))
    for (const [date, shift] of byDate) {
      const next = new Date(`${date}T00:00:00`)
      next.setDate(next.getDate() + 1)
      const nextIso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`
      const nextShift = byDate.get(nextIso)
      if (nextShift && svc.workforce.shiftsOverlapAcrossDays(shift, nextShift)) violations.push(`${id}: ${shift} on ${date} overlaps ${nextShift} on ${nextIso}`)
    }
  }
  return violations
}

/**
 * Independent upper bound: per day, the maximum number of minimum-staffing
 * positions that can be filled (bipartite matching via Kuhn's algorithm),
 * using only `validateEntry` + pod rule for eligibility.
 */
export function maxFillable(svc: Services, month: string, world: Pick<World, 'employees' | 'brands'>, opts: { allowCrossPod: boolean }): number {
  const ctx = { brands: new Map(world.brands.map((b) => [b.id, b])) }
  const demand = svc.generator.scopedDemand(month, world.brands, { podIds: [], brandIds: [], processIds: [] })
  const byDate = new Map<string, typeof demand>()
  for (const d of demand) byDate.set(d.date, [...(byDate.get(d.date) ?? []), d])
  let total = 0
  for (const [date, slots] of byDate) {
    const units = slots.flatMap((s) => Array.from({ length: s.required }, () => s))
    const eligible = world.employees.map((person) => {
      if (person.status === 'inactive') return []
      const availability = svc.availability.getAvailability(person, date)
      const okSlot = new Map<string, boolean>()
      return units.flatMap((u, i) => {
        const key = `${u.brandId}|${u.processId}`
        let ok = okSlot.get(key)
        if (ok === undefined) {
          const mapped = person.assignments.some((a) => a.brandId === u.brandId && a.processIds.includes(u.processId))
          const podOk = opts.allowCrossPod || ctx.brands.get(u.brandId)!.podId === person.podId
          const entry = { kind: 'shift' as const, brandId: u.brandId, processId: u.processId, date }
          ok = mapped && podOk && !svc.validation.validateEntry(entry, person, availability, ctx).some((x) => x.level === 'error')
          okSlot.set(key, ok)
        }
        return ok ? [i] : []
      })
    })
    const owner = new Array<number>(units.length).fill(-1)
    const tryAssign = (p: number, seen: boolean[]): boolean => {
      for (const u of eligible[p]) {
        if (seen[u]) continue
        seen[u] = true
        if (owner[u] === -1 || tryAssign(owner[u], seen)) {
          owner[u] = p
          return true
        }
      }
      return false
    }
    for (let p = 0; p < world.employees.length; p++) if (tryAssign(p, new Array(units.length).fill(false))) total++
  }
  return total
}

/** Small deterministic PRNG (mulberry32) for reproducible random scenarios. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
