/**
 * Scheduling engine scenarios: hard constraints, coverage optimality,
 * determinism, locks, scopes, buffers, brand minimums and pre-flight.
 */
import { describe, expect, it } from 'vitest'
import {
  ALL_DAYS,
  MONTH,
  WEEKDAYS,
  brand,
  emp,
  hardConstraintViolations,
  leave,
  loadWorld,
  maxFillable,
  pod,
  proc,
  rng,
  shiftEntry,
  type Services,
  type World,
} from './fixtures'
import type { RosterEntry } from '@/types/domain'

/* ------------------------------ Main scenario ------------------------------ */

/**
 * Two pods, three brands (one paused), four processes (one inactive),
 * weekday-only and holiday-closed processes, multi-brand and cross-pod
 * employees, weekly offs, a late joiner, an inactive employee, approved and
 * pending leave, and a night-shift worker.
 */
function mainWorld(): World {
  const processes = [proc('cs', { priority: 'critical' }), proc('acc', { priority: 'high' }), proc('ndr'), proc('ret', { status: 'inactive' })]
  const brands = [
    brand('A', 'p1', [
      ['cs', 2],
      ['acc', 1, { days: WEEKDAYS, holidayPolicy: 'open' }],
      ['ret', 1],
    ]),
    brand('B', 'p2', [
      ['cs', 1],
      ['ndr', 1, { days: WEEKDAYS, holidayPolicy: 'closed' }],
    ]),
    brand('C', 'p1', [['cs', 2]], { status: 'paused' }),
  ]
  const employees = [
    emp('E01', 'p1', { A: ['cs', 'acc'] }, { weeklyOff: ['sun'] }),
    emp('E02', 'p1', { A: ['cs'] }, { weeklyOff: ['sat'], shift: 'morning' }),
    emp('E03', 'p1', { A: ['cs'], B: ['cs'] }, { weeklyOff: ['wed'] }),
    emp('E04', 'p2', { B: ['cs', 'ndr'] }, { weeklyOff: ['sun'] }),
    emp('E05', 'p2', { B: ['ndr'], A: ['acc'] }, { weeklyOff: ['sat', 'sun'] }),
    emp('E06', 'p1', { A: ['cs'] }, { joiningDate: '2027-01-15' }),
    emp('E07', 'p1', { A: ['cs'] }, { status: 'inactive' }),
    emp('E08', 'p2', { B: ['cs'] }, { weeklyOff: ['mon'] }),
    emp('E09', 'p1', { C: ['cs'] }),
    emp('E10', 'p2', { B: ['cs'] }, { shift: 'night', weeklyOff: ['fri'] }),
  ]
  const leaves = [leave('L1', 'E08', '2027-01-04', '2027-01-08', 'approved'), leave('L2', 'E08', '2027-01-11', '2027-01-12', 'pending'), leave('L3', 'E01', '2027-01-18', '2027-01-19', 'rejected')]
  return { employees, brands, processes, pods: [pod('p1'), pod('p2')], leaves }
}

const config = (svc: Services, patch: Partial<ReturnType<Services['generator']['defaultGeneratorConfig']>> = {}) => ({
  ...svc.generator.defaultGeneratorConfig(MONTH),
  ...patch,
})

const generate = (svc: Services, world: World, cfg = config(svc), published: RosterEntry[] = [], previousDraft?: RosterEntry[]) =>
  svc.generator.generateRoster(cfg, { employees: world.employees, brands: world.brands, processes: world.processes, published, previousDraft })

const shiftsOf = (entries: RosterEntry[], employeeId: string) => entries.filter((e) => e.employeeId === employeeId && e.kind === 'shift')

describe('generator — main multi-brand scenario', () => {
  it.each([true, false])('never violates a hard constraint (cross-pod %s)', async (allowCrossPod) => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const result = generate(svc, world, config(svc, { allowCrossPod }))
    expect(hardConstraintViolations(svc, MONTH, result.entries, world, { allowCrossPod })).toEqual([])
    expect(result.entries.length).toBeGreaterThan(0)
  })

  it.each([true, false])('fills the maximum possible number of positions (cross-pod %s)', async (allowCrossPod) => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const result = generate(svc, world, config(svc, { allowCrossPod }))
    const best = maxFillable(svc, MONTH, world, { allowCrossPod })
    expect(result.stats.filled).toBe(best)
    expect(result.stats.shortfall).toBe(result.stats.required - result.stats.filled)
    expect(result.unfilled.reduce((s, u) => s + u.shortfall, 0)).toBe(result.stats.shortfall)
  })

  it('reports insufficient staffing honestly', async () => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const result = generate(svc, world, config(svc, { allowCrossPod: false }))
    expect(result.stats.shortfall).toBeGreaterThan(0)
    expect(result.stats.status).toBe('best_feasible')
  })

  it('respects approved leave but not pending or rejected leave', async () => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const e08 = world.employees.find((e) => e.id === 'E08')!
    const e01 = world.employees.find((e) => e.id === 'E01')!
    expect(svc.availability.getAvailability(e08, '2027-01-05').status).toBe('leave')
    expect(svc.availability.getAvailability(e08, '2027-01-12').status).toBe('available') // pending (11th is a Monday = weekly off)
    expect(svc.availability.getAvailability(e01, '2027-01-18').status).toBe('available') // rejected
    const result = generate(svc, world)
    const dates = shiftsOf(result.entries, 'E08').map((e) => e.date)
    for (const d of ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']) expect(dates).not.toContain(d)
  })

  it('schedules someone whose only conflict is a pending leave request', async () => {
    const world: World = {
      processes: [proc('cs')],
      brands: [brand('X', 'p1', [['cs', 1]])],
      employees: [emp('Z1', 'p1', { X: ['cs'] })],
      leaves: [leave('P1', 'Z1', '2027-01-11', '2027-01-12', 'pending'), leave('A1', 'Z1', '2027-01-04', '2027-01-05', 'approved')],
    }
    const svc = await loadWorld(world)
    const dates = shiftsOf(generate(svc, world).entries, 'Z1').map((e) => e.date)
    expect(dates).toContain('2027-01-11')
    expect(dates).toContain('2027-01-12')
    expect(dates).not.toContain('2027-01-04')
    expect(dates).not.toContain('2027-01-05')
  })

  it('keeps weekly offs, joining dates and inactive status', async () => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const result = generate(svc, world)
    const weekday = (iso: string) => ALL_DAYS[(new Date(`${iso}T00:00:00`).getDay() + 6) % 7]
    expect(shiftsOf(result.entries, 'E01').every((e) => weekday(e.date) !== 'sun')).toBe(true)
    expect(shiftsOf(result.entries, 'E05').every((e) => !['sat', 'sun'].includes(weekday(e.date)))).toBe(true)
    expect(shiftsOf(result.entries, 'E06').every((e) => e.date >= '2027-01-15')).toBe(true)
    expect(shiftsOf(result.entries, 'E06').length).toBeGreaterThan(0)
    expect(shiftsOf(result.entries, 'E07')).toEqual([])
  })

  it('never staffs paused brands, inactive processes, closed holidays or non-operating days', async () => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const result = generate(svc, world)
    const shifts = result.entries.filter((e) => e.kind === 'shift')
    expect(shifts.filter((e) => e.brandId === 'C')).toEqual([])
    expect(shifts.filter((e) => e.processId === 'ret')).toEqual([])
    expect(shifts.filter((e) => e.brandId === 'B' && e.processId === 'ndr' && e.date === '2027-01-26')).toEqual([]) // Republic Day, closed
    const weekend = (iso: string) => [0, 6].includes(new Date(`${iso}T00:00:00`).getDay())
    expect(shifts.filter((e) => e.processId === 'acc' && weekend(e.date))).toEqual([])
    expect(shifts.filter((e) => e.processId === 'ndr' && weekend(e.date))).toEqual([])
    expect(shiftsOf(result.entries, 'E09')).toEqual([]) // only mapped to the paused brand
  })

  it('allows holiday duty on processes open on public holidays', async () => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const result = generate(svc, world)
    const onHoliday = result.entries.filter((e) => e.kind === 'shift' && e.date === '2027-01-26' && e.processId === 'cs')
    expect(onHoliday.length).toBeGreaterThan(0)
  })

  it('does not use cross-pod staff when cross-pod support is off', async () => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const result = generate(svc, world, config(svc, { allowCrossPod: false }))
    expect(shiftsOf(result.entries, 'E03').filter((e) => e.brandId === 'B')).toEqual([])
    expect(shiftsOf(result.entries, 'E05').filter((e) => e.brandId === 'A')).toEqual([])
  })

  it('gives multi-brand employees at most one assignment per day', async () => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const result = generate(svc, world)
    const keys = result.entries.map((e) => `${e.employeeId}|${e.date}`)
    expect(new Set(keys).size).toBe(keys.length)
    const e03Brands = new Set(shiftsOf(result.entries, 'E03').map((e) => e.brandId))
    expect(e03Brands.size).toBeGreaterThanOrEqual(1)
  })

  it('is deterministic for identical input', async () => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const a = generate(svc, world)
    const b = generate(svc, world)
    expect(b.entries).toEqual(a.entries)
    expect({ ...b.stats, durationMs: 0 }).toEqual({ ...a.stats, durationMs: 0 })
  })
})

/* -------------------------- Locks, scope and overlap ------------------------ */

describe('generator — locked entries and scope', () => {
  it('keeps manual assignments and avoids shift overlap with them', async () => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    // E02 works mornings (06:00). A manual night shift (22:00–07:00) on the 5th
    // must block a morning shift on the 6th.
    const manual = shiftEntry('E02', '2027-01-05', 'A', 'cs', { shift: 'night' })
    const result = generate(svc, world, config(svc), [manual])
    expect(result.entries).toContainEqual(manual)
    expect(shiftsOf(result.entries, 'E02').find((e) => e.date === '2027-01-06')).toBeUndefined()
    expect(hardConstraintViolations(svc, MONTH, result.entries, world, { allowCrossPod: true })).toEqual([])
  })

  it('drops locked entries that break a hard rule and explains why', async () => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const onLeave = shiftEntry('E08', '2027-01-05', 'B', 'cs') // approved leave
    const notMapped = shiftEntry('E09', '2027-01-07', 'A', 'cs') // not assigned to A
    const result = generate(svc, world, config(svc), [onLeave, notMapped])
    expect(result.entries).not.toContainEqual(onLeave)
    expect(result.entries).not.toContainEqual(notMapped)
    expect(result.stats.removed.map((r) => r.code).sort()).toEqual(['leave', 'not_mapped'])
    expect(result.stats.removed.every((r) => r.reason.length > 0)).toBe(true)
  })

  it('replaces manual entries when Keep manual is off', async () => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const manual = shiftEntry('E01', '2027-01-05', 'A', 'acc', { note: 'manual' })
    const result = generate(svc, world, config(svc, { keepManual: false }), [manual])
    const e = result.entries.find((x) => x.employeeId === 'E01' && x.date === '2027-01-05')
    expect(e?.source ?? 'none').not.toBe('manual')
  })

  it('leaves out-of-scope entries untouched in a scoped run', async () => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const full = generate(svc, world)
    const publishedA = full.entries.filter((e) => e.brandId === 'A').map((e) => ({ ...e, source: 'seed' as const }))
    const scoped = generate(svc, world, config(svc, { brandIds: ['B'] }), publishedA)
    for (const e of publishedA) expect(scoped.entries).toContainEqual(e)
    expect(scoped.entries.filter((e) => e.source === 'generated').every((e) => e.brandId === 'B')).toBe(true)
    expect(hardConstraintViolations(svc, MONTH, scoped.entries, world, { allowCrossPod: true })).toEqual([])
  })

  it('keeps manual edits from the previous draft when regenerating', async () => {
    const world = mainWorld()
    const svc = await loadWorld(world)
    const first = generate(svc, world)
    const edited = first.entries.filter((e) => !(e.employeeId === 'E03' && e.date === '2027-01-07'))
    const manual = shiftEntry('E03', '2027-01-07', 'B', 'cs')
    const again = generate(svc, world, config(svc), [], [...edited, manual])
    expect(again.entries).toContainEqual(manual)
  })
})

/* ------------------------- Brand minimum & buffer ------------------------- */

describe('generator — brand minimum and spare capacity', () => {
  const world = (): World => ({
    processes: [proc('cs'), proc('acc')],
    brands: [
      brand(
        'M',
        'p1',
        [
          ['cs', 1],
          ['acc', 1],
        ],
        { minDailyCoverage: 4 },
      ),
    ],
    employees: Array.from({ length: 7 }, (_, i) => emp(`M${i}`, 'p1', { M: i % 2 ? ['cs'] : ['cs', 'acc'] }, { weeklyOff: [ALL_DAYS[i]] })),
  })

  it('adds people until the brand minimum daily coverage is met', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const result = generate(svc, w)
    const byDate = new Map<string, Set<string>>()
    for (const e of result.entries) if (e.kind === 'shift') byDate.set(e.date, (byDate.get(e.date) ?? new Set()).add(e.employeeId))
    // 6 of 7 people available every day → 4 on duty is always achievable.
    expect([...byDate.values()].every((s) => s.size >= 4)).toBe(true)
    expect(byDate.size).toBe(31)
    expect(result.stats.brandMinimumAssignments).toBe(31 * 2)
    expect(hardConstraintViolations(svc, MONTH, result.entries, w, { allowCrossPod: true })).toEqual([])
  })

  it('uses every remaining free person as buffer only when asked', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const without = generate(svc, w)
    const withBuffer = generate(svc, w, config(svc, { useSpareCapacity: true }))
    expect(without.stats.bufferAssignments).toBe(0)
    expect(withBuffer.stats.bufferAssignments).toBe(31 * 2) // 6 available − 4 already on duty
    expect(withBuffer.stats.filled).toBe(without.stats.filled)
    expect(hardConstraintViolations(svc, MONTH, withBuffer.entries, w, { allowCrossPod: true })).toEqual([])
  })
})

/* ------------------------------- Pre-flight -------------------------------- */

describe('preflight — explanations when scheduling is impossible', () => {
  it('errors when there are no brands, only paused brands, or nobody mapped', async () => {
    const base = mainWorld()
    let svc = await loadWorld({ ...base, brands: [] })
    expect(svc.generator.preflight(config(svc), { employees: base.employees, brands: [] }).errors[0]).toMatch(/No brands exist/)

    const paused = base.brands.map((b) => ({ ...b, status: 'paused' as const }))
    svc = await loadWorld({ ...base, brands: paused })
    expect(svc.generator.preflight(config(svc), { employees: base.employees, brands: paused }).errors[0]).toMatch(/paused/)

    svc = await loadWorld({ ...base, employees: [] })
    expect(svc.generator.preflight(config(svc), { employees: [], brands: base.brands }).errors[0]).toMatch(/No active employee is mapped/)
    expect(() => generate(svc, { ...base, employees: [] })).toThrow(svc.generator.GeneratorError)
  })

  it('errors when every eligible person is unavailable all month', async () => {
    const w: World = {
      processes: [proc('cs')],
      brands: [brand('X', 'p1', [['cs', 1]])],
      employees: [emp('Z1', 'p1', { X: ['cs'] })],
      leaves: [leave('A1', 'Z1', '2026-12-20', '2027-02-10', 'approved')],
    }
    const svc = await loadWorld(w)
    const check = svc.generator.preflight(config(svc), w)
    expect(check.errors[0]).toMatch(/unavailable for the whole month/)
  })

  it('names processes nobody can staff and those that need cross-pod support', async () => {
    const w: World = {
      processes: [proc('cs'), proc('acc'), proc('ndr')],
      brands: [
        brand('X', 'p1', [
          ['cs', 1],
          ['acc', 1],
          ['ndr', 1],
        ]),
      ],
      employees: [emp('Z1', 'p1', { X: ['cs'] }), emp('Z2', 'p2', { X: ['acc'] })],
    }
    const svc = await loadWorld(w)
    const off = svc.generator.preflight(config(svc, { allowCrossPod: false }), w)
    expect(off.unstaffable).toEqual([
      { brandId: 'X', processId: 'acc', reason: 'other_pods_only' },
      { brandId: 'X', processId: 'ndr', reason: 'nobody_mapped' },
    ])
    expect(off.warnings.some((m) => m.includes('Brand X · NDR') && m.includes('Nobody active is mapped'))).toBe(true)
    expect(off.warnings.some((m) => m.includes('Brand X · ACC') && m.includes('cross-pod'))).toBe(true)
    const on = svc.generator.preflight(config(svc, { allowCrossPod: true }), w)
    expect(on.unstaffable).toEqual([{ brandId: 'X', processId: 'ndr', reason: 'nobody_mapped' }])
  })

  it('counts days where the minimum headcount exceeds available people', async () => {
    const w: World = {
      processes: [proc('cs')],
      brands: [brand('X', 'p1', [['cs', 3]])],
      employees: [emp('Z1', 'p1', { X: ['cs'] }), emp('Z2', 'p1', { X: ['cs'] }, { weeklyOff: ['sun'] }), emp('Z3', 'p1', { X: ['cs'] }, { weeklyOff: ['sun'] })],
    }
    const svc = await loadWorld(w)
    const check = svc.generator.preflight(config(svc), w)
    expect(check.shortDays.length).toBe(5) // Sundays in January 2027
    expect(check.shortDays[0]).toEqual({ date: '2027-01-03', required: 3, available: 1 })
    expect(check.warnings.some((m) => m.startsWith('On 5 days'))).toBe(true)
    const result = generate(svc, w)
    expect(result.stats.shortfall).toBe(5 * 2)
  })
})

/* ------------------------ Randomised optimality check ----------------------- */

function randomWorld(seed: number): World {
  const r = rng(seed)
  const pick = <T>(list: T[]) => list[Math.floor(r() * list.length)]
  const processes = ['p-a', 'p-b', 'p-c', 'p-d'].map((id, i) => proc(id, { priority: (['critical', 'high', 'medium', 'low'] as const)[i] }))
  const pods = ['q1', 'q2', 'q3']
  const brands = Array.from({ length: 3 + Math.floor(r() * 4) }, (_, i) =>
    brand(
      `R${i}`,
      pick(pods),
      processes
        .filter(() => r() < 0.6)
        .map((p) => [p.id, 1 + Math.floor(r() * 3), r() < 0.3 ? { days: WEEKDAYS, holidayPolicy: r() < 0.5 ? 'open' : 'closed' } : undefined] as [string, number, never]),
      { schedule: { days: r() < 0.3 ? WEEKDAYS : ALL_DAYS, holidayPolicy: r() < 0.5 ? 'open' : 'closed' } },
    ),
  )
  const employees = Array.from({ length: 6 + Math.floor(r() * 14) }, (_, i) => {
    const mapped: Record<string, string[]> = {}
    for (const b of brands) {
      if (r() < 0.45) {
        const ps = b.processes.map((p) => p.processId).filter(() => r() < 0.7)
        if (ps.length) mapped[b.id] = ps
      }
    }
    return emp(`X${String(i).padStart(2, '0')}`, pick(pods), mapped, {
      weeklyOff: ALL_DAYS.filter(() => r() < 0.2),
      joiningDate: r() < 0.1 ? '2027-01-12' : '2024-01-01',
      status: r() < 0.05 ? 'inactive' : 'active',
    })
  })
  const leaves = employees.filter(() => r() < 0.3).map((e, i) => leave(`RL${i}`, e.id, `2027-01-${String(1 + Math.floor(r() * 20)).padStart(2, '0')}`, `2027-01-${String(21 + Math.floor(r() * 8)).padStart(2, '0')}`, r() < 0.7 ? 'approved' : 'pending'))
  return { processes, brands, employees, leaves }
}

describe('generator — randomised scenarios vs. independent maximum matching', () => {
  const seeds = Array.from({ length: 30 }, (_, i) => 1000 + i * 7)
  it.each(seeds)('seed %i: feasible and maximal', async (seed) => {
    const world = randomWorld(seed)
    const svc = await loadWorld(world)
    for (const allowCrossPod of [true, false]) {
      const check = svc.generator.preflight(config(svc, { allowCrossPod }), world)
      if (check.errors.length) continue
      const result = generate(svc, world, config(svc, { allowCrossPod }))
      expect(hardConstraintViolations(svc, MONTH, result.entries, world, { allowCrossPod })).toEqual([])
      expect(result.stats.filled).toBe(maxFillable(svc, MONTH, world, { allowCrossPod }))
      expect(result.stats.status).toBe(result.stats.shortfall === 0 ? 'optimal' : 'best_feasible')
    }
  })
})

/* --------------------------------- Scale ---------------------------------- */

describe('generator — large dataset', () => {
  it('schedules 500 employees across 60 brands quickly and correctly', async () => {
    const r = rng(42)
    const processes = Array.from({ length: 8 }, (_, i) => proc(`lp${i}`))
    const pods = Array.from({ length: 10 }, (_, i) => `lpod${i}`)
    const brands = Array.from({ length: 60 }, (_, i) =>
      brand(
        `LB${i}`,
        pods[i % pods.length],
        processes.filter(() => r() < 0.4).map((p) => [p.id, 1 + Math.floor(r() * 3)] as [string, number]),
        { minDailyCoverage: r() < 0.3 ? 4 : 0 },
      ),
    )
    const employees = Array.from({ length: 500 }, (_, i) => {
      const podId = pods[i % pods.length]
      const own = brands.filter((b) => b.podId === podId)
      const mapped: Record<string, string[]> = {}
      for (const b of [own[i % own.length], own[(i + 1) % own.length], r() < 0.2 ? brands[Math.floor(r() * brands.length)] : undefined]) {
        if (!b || !b.processes.length) continue
        mapped[b.id] = b.processes.map((p) => p.processId).filter((_, k) => k === 0 || r() < 0.5)
      }
      return emp(`LE${String(i).padStart(3, '0')}`, podId, mapped, { weeklyOff: [ALL_DAYS[i % 7]] })
    })
    const leaves = employees.filter((_, i) => i % 9 === 0).map((e, i) => leave(`LL${i}`, e.id, '2027-01-10', '2027-01-14'))
    const world: World = { processes, brands, employees, leaves }
    const svc = await loadWorld(world)

    const started = performance.now()
    const result = generate(svc, world, config(svc, { useSpareCapacity: true }))
    const elapsed = performance.now() - started
    console.info(`large dataset: ${result.stats.required} positions, ${result.stats.generated} assignments, ${result.stats.augmentations} augmentations, ${elapsed.toFixed(0)} ms`)

    expect(hardConstraintViolations(svc, MONTH, result.entries, world, { allowCrossPod: true })).toEqual([])
    expect(result.stats.filled).toBe(maxFillable(svc, MONTH, world, { allowCrossPod: true }))
    expect(elapsed).toBeLessThan(5000)
  })
})
