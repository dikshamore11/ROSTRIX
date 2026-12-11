/**
 * Scheduling constraints, rule by rule: availability precedence, manual-edit
 * validation, demand building, shift overlap and run ownership of stale
 * entries — plus regressions for bugs found during QA.
 *
 * Calendar (see setup.ts): today = 15 Dec 2026, test month = January 2027.
 * 1 Jan 2027 = Friday, 26 Jan 2027 (Republic Day) = Tuesday.
 */
import { describe, expect, it } from 'vitest'
import { MONTH, WEEKDAYS, brand, emp, hardConstraintViolations, leave, loadWorld, proc, shiftEntry, type Services, type World } from './fixtures'
import type { RosterEntry } from '@/types/domain'

const generate = (svc: Services, world: World, patch: Partial<ReturnType<Services['generator']['defaultGeneratorConfig']>> = {}, extra: { published?: RosterEntry[]; adjacent?: RosterEntry[] } = {}) =>
  svc.generator.generateRoster(
    { ...svc.generator.defaultGeneratorConfig(MONTH), ...patch },
    { employees: world.employees, brands: world.brands, processes: world.processes, published: extra.published ?? [], adjacent: extra.adjacent },
  )

const shiftOn = (entries: RosterEntry[], employeeId: string, date: string) => entries.find((e) => e.employeeId === employeeId && e.date === date && e.kind === 'shift')

/* ------------------------------ Availability ------------------------------ */

describe('availability precedence', () => {
  const world = (): World => ({
    processes: [proc('cs')],
    brands: [brand('X', 'p1', [['cs', 1]])],
    employees: [
      emp('NJ', 'p1', { X: ['cs'] }, { joiningDate: '2027-01-10', status: 'inactive' }),
      emp('IN', 'p1', { X: ['cs'] }, { status: 'inactive', weeklyOff: ['tue'] }),
      emp('LV', 'p1', { X: ['cs'] }, { weeklyOff: ['tue'] }),
      emp('EX', 'p1', { X: ['cs'] }, { status: 'on_leave' }),
      emp('WO', 'p1', { X: ['cs'] }, { weeklyOff: ['tue'] }),
    ],
    leaves: [leave('L1', 'LV', '2027-01-25', '2027-01-27')],
  })

  it('applies joining date → inactive → approved leave → weekly off → holiday', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const get = (id: string, iso: string) => svc.availability.getAvailability(w.employees.find((e) => e.id === id)!, iso)
    expect(get('NJ', '2027-01-05').status).toBe('not_joined') // before joining beats inactive
    expect(get('IN', '2027-01-26').status).toBe('inactive') // inactive beats weekly off and holiday
    expect(get('LV', '2027-01-26').status).toBe('leave') // leave beats weekly off and holiday
    expect(get('WO', '2027-01-26').status).toBe('weekly_off') // weekly off beats holiday
    expect(get('WO', '2027-01-26').holiday).toBeTruthy() // …but still carries the holiday name
    expect(get('EX', '2027-01-26').status).toBe('leave') // extended leave (status on_leave) for future dates
    expect(get('WO', '2027-01-27').status).toBe('available')
  })

  it('treats extended leave (status on_leave) as available for past dates only', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const ex = w.employees.find((e) => e.id === 'EX')!
    expect(svc.availability.getAvailability(ex, '2026-12-01').status).toBe('available')
    expect(svc.availability.getAvailability(ex, '2026-12-15').status).toBe('leave')
  })

  it('only available and public-holiday days are schedulable', async () => {
    const svc = await loadWorld(world())
    const ok = (status: Parameters<Services['availability']['isSchedulable']>[0]['status']) => svc.availability.isSchedulable({ status })
    expect(['available', 'holiday', 'weekly_off', 'leave', 'inactive', 'not_joined'].filter((s) => ok(s as never))).toEqual(['available', 'holiday'])
  })
})

/* ------------------------------- Validation -------------------------------- */

describe('manual-edit validation (validateEntry)', () => {
  const world = (): World => ({
    processes: [proc('cs'), proc('acc'), proc('old', { status: 'inactive' })],
    brands: [
      brand('X', 'p1', [
        ['cs', 1],
        ['acc', 1, { days: WEEKDAYS, holidayPolicy: 'closed' }],
        ['old', 1],
      ]),
      brand('Y', 'p2', [['cs', 1]]),
      brand('P', 'p1', [['cs', 1]], { status: 'paused' }),
    ],
    employees: [
      emp('A', 'p1', { X: ['cs', 'acc', 'old'], Y: ['cs'], P: ['cs'] }, { weeklyOff: ['sun'] }),
      emp('NJ', 'p1', { X: ['cs'] }, { joiningDate: '2027-01-20' }),
      emp('IN', 'p1', { X: ['cs'] }, { status: 'inactive' }),
    ],
    leaves: [leave('L1', 'A', '2027-01-12', '2027-01-12')],
  })

  const codes = async (employeeId: string, entry: Partial<RosterEntry> & { date: string }) => {
    const w = world()
    const svc = await loadWorld(w)
    const e = w.employees.find((x) => x.id === employeeId)
    const ctx = { brands: new Map(w.brands.map((b) => [b.id, b])) }
    const full = { kind: 'shift' as const, brandId: 'X', processId: 'cs', ...entry }
    const issues = svc.validation.validateEntry(full, e, e ? svc.availability.getAvailability(e, full.date) : { status: 'available' }, ctx)
    return issues.map((i) => `${i.level}:${i.code}`)
  }

  it('accepts a valid shift with no issues', async () => {
    expect(await codes('A', { date: '2027-01-05' })).toEqual([])
  })

  it.each([
    ['approved leave', 'A', { date: '2027-01-12' }, 'error:leave'],
    ['weekly off', 'A', { date: '2027-01-03' }, 'error:weekly_off'],
    ['before joining', 'NJ', { date: '2027-01-05' }, 'error:unavailable'],
    ['inactive employee', 'IN', { date: '2027-01-05' }, 'error:unavailable'],
    ['deleted employee', 'GONE', { date: '2027-01-05' }, 'error:employee_missing'],
    ['deleted brand', 'A', { date: '2027-01-05', brandId: 'ZZ' }, 'error:brand_missing'],
    ['no brand chosen', 'A', { date: '2027-01-05', brandId: undefined }, 'error:brand_missing'],
    ['paused brand', 'A', { date: '2027-01-05', brandId: 'P' }, 'error:brand_paused'],
    ['process not run by brand', 'A', { date: '2027-01-05', processId: 'ndr' }, 'error:process_missing'],
    ['inactive process', 'A', { date: '2027-01-05', processId: 'old' }, 'error:process_inactive'],
    ['unmapped employee', 'NJ', { date: '2027-01-21', processId: 'acc' }, 'error:not_mapped'],
    ['non-operating weekday', 'A', { date: '2027-01-09', processId: 'acc' }, 'error:not_operating'],
    ['holiday on a closed process', 'A', { date: '2027-01-26', processId: 'acc' }, 'error:holiday_closed'],
    ['holiday duty on an open process', 'A', { date: '2027-01-26' }, 'warning:holiday_duty'],
    ['cross-pod support', 'A', { date: '2027-01-05', brandId: 'Y' }, 'warning:cross_pod'],
  ] as const)('%s → %s', async (_label, employeeId, entry, expected) => {
    expect(await codes(employeeId, entry as never)).toContain(expected)
  })

  it('warns (never errors) when an off/holiday is marked on a day that is already unavailable', async () => {
    expect(await codes('A', { date: '2027-01-03', kind: 'weekly_off' })).toEqual(['warning:redundant_off'])
    expect(await codes('A', { date: '2027-01-05', kind: 'weekly_off' })).toEqual([])
  })
})

/* --------------------------------- Demand ---------------------------------- */

describe('demand building', () => {
  it('uses process calendars over the brand calendar, skips zero minimums, paused brands and inactive processes', async () => {
    const w: World = {
      processes: [proc('cs'), proc('acc'), proc('zero'), proc('off', { status: 'inactive' })],
      brands: [
        brand(
          'X',
          'p1',
          [
            ['cs', 2],
            ['acc', 1, { days: ['sat', 'sun'], holidayPolicy: 'open' }],
            ['zero', 0],
            ['off', 1],
          ],
          { schedule: { days: WEEKDAYS, holidayPolicy: 'closed' } },
        ),
        brand('P', 'p1', [['cs', 1]], { status: 'paused' }),
      ],
      employees: [],
    }
    const svc = await loadWorld(w)
    const demand = svc.generator.scopedDemand(MONTH, w.brands, { podIds: [], brandIds: [], processIds: [] })
    const cs = demand.filter((d) => d.processId === 'cs')
    const acc = demand.filter((d) => d.processId === 'acc')
    // Jan 2027: 21 weekdays, minus Republic Day (brand calendar closes on holidays) = 20.
    expect(cs).toHaveLength(20)
    expect(cs.every((d) => d.brandId === 'X' && d.required === 2)).toBe(true)
    expect(cs.some((d) => d.date === '2027-01-26')).toBe(false)
    expect(acc).toHaveLength(10) // 5 Saturdays + 5 Sundays
    expect(demand.some((d) => d.processId === 'zero' || d.processId === 'off' || d.brandId === 'P')).toBe(false)
  })
})

/* ------------------------------ Shift overlap ------------------------------ */

describe('shift overlap across consecutive days', () => {
  it('only a night shift runs into the next morning', async () => {
    const svc = await loadWorld({ processes: [], brands: [], employees: [] })
    const ids = ['morning', 'general', 'evening', 'night'] as const
    const overlapping = ids.flatMap((a) => ids.filter((b) => svc.workforce.shiftsOverlapAcrossDays(a, b)).map((b) => `${a}→${b}`))
    // Night ends 07:00: overlaps a 06:00 morning start only.
    expect(overlapping).toEqual(['night→morning'])
  })

  it('a manual night shift blocks a generated morning shift the next day (and the day before is unaffected)', async () => {
    const w: World = { processes: [proc('cs')], brands: [brand('X', 'p1', [['cs', 1]])], employees: [emp('M', 'p1', { X: ['cs'] }, { shift: 'morning' })] }
    const svc = await loadWorld(w)
    const manual = shiftEntry('M', '2027-01-10', 'X', 'cs', { shift: 'night' })
    const r = generate(svc, w, {}, { published: [manual] })
    expect(shiftOn(r.entries, 'M', '2027-01-11')).toBeUndefined()
    expect(shiftOn(r.entries, 'M', '2027-01-09')).toBeDefined() // morning then night: no overlap
    expect(hardConstraintViolations(svc, MONTH, r.entries, w, { allowCrossPod: true })).toEqual([])
  })
})

/* ------------------------- Regression: month boundary ---------------------- */

describe('regression — overlap across the month boundary', () => {
  const world = (): World => ({ processes: [proc('cs')], brands: [brand('X', 'p1', [['cs', 1]])], employees: [emp('M', 'p1', { X: ['cs'] }, { shift: 'morning' })] })

  it('a night shift on the last day of the previous month blocks a morning shift on the 1st', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const nightBefore = shiftEntry('M', '2026-12-31', 'X', 'cs', { shift: 'night' })
    expect(shiftOn(generate(svc, w).entries, 'M', '2027-01-01')).toBeDefined() // baseline: free without the neighbour
    const r = generate(svc, w, {}, { adjacent: [nightBefore] })
    expect(shiftOn(r.entries, 'M', '2027-01-01')).toBeUndefined()
    expect(shiftOn(r.entries, 'M', '2027-01-02')).toBeDefined()
  })

  it('a morning shift on the 1st of the next month blocks a night shift on the last day', async () => {
    const w = world()
    w.employees[0].shift = 'night'
    const svc = await loadWorld(w)
    const morningAfter = shiftEntry('M', '2027-02-01', 'X', 'cs', { shift: 'morning' })
    const r = generate(svc, w, {}, { adjacent: [morningAfter] })
    expect(shiftOn(r.entries, 'M', '2027-01-31')).toBeUndefined()
    expect(shiftOn(r.entries, 'M', '2027-01-30')).toBeDefined()
  })

  it('ignores neighbouring-month entries that are offs or fall inside the month', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const off: RosterEntry = { employeeId: 'M', date: '2026-12-31', kind: 'weekly_off', source: 'manual', updatedAt: '2026-12-01T00:00:00.000Z' }
    const r = generate(svc, w, {}, { adjacent: [off] })
    expect(shiftOn(r.entries, 'M', '2027-01-01')).toBeDefined()
    expect(r.entries.every((e) => e.date.startsWith(`${MONTH}-`))).toBe(true) // neighbours never leak into the output
  })

  it('draft analysis reports a boundary overlap as a blocking conflict', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const entries = [shiftEntry('M', '2027-01-01', 'X', 'cs', { shift: 'morning' })]
    const cfg = svc.generator.defaultGeneratorConfig(MONTH)
    const data = { employees: w.employees, brands: w.brands, processes: w.processes, leaves: [], published: [] }
    const clean = svc.insights.analyseRosterDraft(cfg, entries, data)
    expect(clean.metrics.conflicts).toBe(0)
    const flagged = svc.insights.analyseRosterDraft(cfg, entries, { ...data, adjacent: [shiftEntry('M', '2026-12-31', 'X', 'cs', { shift: 'night' })] })
    expect(flagged.metrics.conflicts).toBe(1)
    expect(svc.insights.hasBlockingIssues(flagged)).toBe(true)
    expect(flagged.insights.find((i) => i.category === 'conflict')?.items?.[0].detail).toMatch(/overlaps/)
  })
})

/* --------------------- Regression: stale paused/deleted brands -------------------- */

describe('regression — stale shifts on paused or deleted brands', () => {
  const world = (): World => ({
    processes: [proc('cs')],
    brands: [brand('X', 'p1', [['cs', 1]]), brand('P', 'p1', [['cs', 1]], { status: 'paused' }), brand('Q', 'p2', [['cs', 1]], { status: 'paused' })],
    employees: [emp('Z1', 'p1', { X: ['cs'], P: ['cs'] }), emp('Z2', 'p1', { X: ['cs'] }), emp('Z3', 'p2', { Q: ['cs'] })],
  })
  const stale = [
    shiftEntry('Z1', '2027-01-05', 'P', 'cs', { source: 'seed' }), // paused brand, pod p1
    shiftEntry('Z2', '2027-01-06', 'GONE', 'cs', { source: 'seed' }), // deleted brand
    shiftEntry('Z3', '2027-01-07', 'Q', 'cs', { source: 'manual' }), // paused brand, pod p2
  ]

  it('a full run removes them with a reason, frees the day and leaves a publishable draft', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const r = generate(svc, w, {}, { published: stale })
    expect(r.entries.some((e) => ['P', 'Q', 'GONE'].includes(e.brandId ?? ''))).toBe(false)
    expect(r.stats.removed.map((x) => x.code).sort()).toEqual(['brand_missing', 'brand_paused', 'brand_paused'])
    expect(shiftOn(r.entries, 'Z1', '2027-01-05')?.brandId).toBe('X') // the freed day is used for live demand
    const analysis = svc.insights.analyseRosterDraft(svc.generator.defaultGeneratorConfig(MONTH), r.entries, {
      employees: w.employees,
      brands: w.brands,
      processes: w.processes,
      leaves: [],
      published: stale,
    })
    expect(analysis.metrics.conflicts).toBe(0)
    expect(svc.insights.hasBlockingIssues(analysis)).toBe(false)
  })

  it('a pod-scoped run removes every invalid entry, flags out-of-scope ones and does not re-staff them', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const r = generate(svc, w, { podIds: ['p1'] }, { published: stale })
    for (const e of stale) expect(r.entries).not.toContainEqual(e)
    const byEmployee = Object.fromEntries(r.stats.removed.map((x) => [x.employeeId, x]))
    expect(byEmployee.Z1).toMatchObject({ code: 'brand_paused', outOfScope: false }) // p1: owned by the run
    expect(byEmployee.Z2).toMatchObject({ code: 'brand_missing', outOfScope: true }) // pod unknown
    expect(byEmployee.Z3).toMatchObject({ code: 'brand_paused', outOfScope: true }) // p2: outside the scope
    expect(r.stats.removed.every((x) => x.reason.length > 0)).toBe(true)
    expect(r.entries.filter((e) => e.employeeId === 'Z3')).toEqual([]) // other pod is never re-staffed by this run
  })

  it('ownsShift follows the scope filters and ignores paused status', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const [X, P, Q] = w.brands
    const all = { podIds: [], brandIds: [], processIds: [] }
    expect(svc.generator.ownsShift(all, X, 'cs')).toBe(true)
    expect(svc.generator.ownsShift(all, P, 'cs')).toBe(true)
    expect(svc.generator.ownsShift(all, undefined, 'cs')).toBe(true)
    expect(svc.generator.ownsShift(all, X, undefined)).toBe(false)
    expect(svc.generator.ownsShift({ ...all, podIds: ['p1'] }, Q, 'cs')).toBe(false)
    expect(svc.generator.ownsShift({ ...all, brandIds: ['X'] }, undefined, 'cs')).toBe(false)
    expect(svc.generator.ownsShift({ ...all, processIds: ['acc'] }, X, 'cs')).toBe(false)
  })
})

/* ----------------------------- Brand minimum ------------------------------- */

describe('brand minimum daily coverage', () => {
  it('never uses unavailable or unmapped people to reach the brand minimum', async () => {
    const w: World = {
      processes: [proc('cs')],
      brands: [brand('X', 'p1', [['cs', 1]], { minDailyCoverage: 4 })],
      employees: [
        emp('A', 'p1', { X: ['cs'] }),
        emp('B', 'p1', { X: ['cs'] }, { weeklyOff: ['mon'] }),
        emp('C', 'p1', { X: ['cs'] }, { status: 'inactive' }),
        emp('D', 'p1', {}),
      ],
      leaves: [leave('L1', 'A', '2027-01-04', '2027-01-04')],
    }
    const svc = await loadWorld(w)
    const r = generate(svc, w)
    // Monday 4 Jan: A on leave, B weekly off, C inactive, D unmapped → nobody can work.
    expect(r.entries.filter((e) => e.date === '2027-01-04' && e.kind === 'shift')).toEqual([])
    expect(r.unfilled.find((u) => u.date === '2027-01-04')?.shortfall).toBe(1)
    // Tuesday 5 Jan: only A and B are eligible — the minimum of 4 can't be met, but both work.
    expect(r.entries.filter((e) => e.date === '2027-01-05' && e.kind === 'shift').map((e) => e.employeeId).sort()).toEqual(['A', 'B'])
    expect(hardConstraintViolations(svc, MONTH, r.entries, w, { allowCrossPod: true })).toEqual([])
  })
})
