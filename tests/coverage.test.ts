/**
 * Coverage calculations: process-level (rosterCoverage, used by the roster
 * and generator) and brand-level (coverageService, used by dashboards,
 * brand pages and the forecast).
 */
import { describe, expect, it } from 'vitest'
import { MONTH, WEEKDAYS, brand, emp, leave, loadWorld, proc, shiftEntry, T, type World } from './fixtures'

const dates = (month: string, days: number) => Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)

describe('process-level roster coverage', () => {
  const world: World = {
    processes: [proc('cs'), proc('acc')],
    brands: [
      brand('A', 'p1', [
        ['cs', 2],
        ['acc', 1, { days: WEEKDAYS, holidayPolicy: 'closed' }],
      ]),
    ],
    employees: ['E1', 'E2', 'E3'].map((id) => emp(id, 'p1', { A: ['cs', 'acc'] })),
  }

  it('counts min(assigned, required) per slot, with shortage and surplus', async () => {
    const svc = await loadWorld(world)
    const days = dates(MONTH, 31)
    const holidays = svc.generator.monthHolidays(days)
    const shifts = [
      // 4 Jan (Mon): cs 3 people (1 surplus), acc 0 (1 short)
      shiftEntry('E1', '2027-01-04', 'A', 'cs'),
      shiftEntry('E2', '2027-01-04', 'A', 'cs'),
      shiftEntry('E3', '2027-01-04', 'A', 'cs'),
      // 5 Jan: cs 1 (1 short), acc 1
      shiftEntry('E1', '2027-01-05', 'A', 'cs'),
      shiftEntry('E2', '2027-01-05', 'A', 'acc'),
    ]
    const cov = svc.coverage.getRosterCoverage(days, world.brands, shifts, holidays)
    const cs = cov.processes.find((p) => p.processId === 'cs')!
    const acc = cov.processes.find((p) => p.processId === 'acc')!

    expect(cs.operatingDays).toBe(31)
    expect(cs.required).toBe(62)
    expect(cs.filled).toBe(2 + 1)
    expect(cs.surplus).toBe(1)
    expect(cs.days.get('2027-01-04')).toMatchObject({ required: 2, assigned: 3, shortage: 0, surplus: 1 })
    expect(cs.days.get('2027-01-05')).toMatchObject({ required: 2, assigned: 1, shortage: 1, surplus: 0 })

    // acc: weekdays only, closed on Republic Day (Tue 26 Jan) → 21 − 1 = 20 days
    expect(acc.operatingDays).toBe(20)
    expect(acc.days.has('2027-01-26')).toBe(false)
    expect(acc.days.has('2027-01-02')).toBe(false) // Saturday
    expect(acc.filled).toBe(1)

    expect(cov.required).toBe(62 + 20)
    expect(cov.filled).toBe(4)
    expect(cov.shortage).toBe(cov.required - cov.filled)
    expect(cov.percent).toBe(Math.round((4 / 82) * 1000) / 10)
    expect(cov.byDate.get('2027-01-04')).toMatchObject({ required: 3, filled: 2, shortage: 1, surplus: 1 })
  })

  it('agrees with the generator statistics for a generated roster', async () => {
    const svc = await loadWorld(world)
    const result = svc.generator.generateRoster(svc.generator.defaultGeneratorConfig(MONTH), { ...world, published: [] })
    const days = dates(MONTH, 31)
    const cov = svc.coverage.getRosterCoverage(
      days,
      world.brands,
      result.entries.filter((e) => e.kind === 'shift'),
      svc.generator.monthHolidays(days),
    )
    expect(cov.required).toBe(result.stats.required)
    expect(cov.filled).toBe(result.stats.filled)
    expect(cov.shortage).toBe(result.stats.shortfall)
  })
})

describe('brand-level coverage (forecast and saved roster)', () => {
  const world = (): World => ({
    processes: [proc('cs'), proc('acc'), proc('ret', { status: 'inactive' })],
    brands: [
      brand(
        'A',
        'p1',
        [
          ['cs', 1],
          ['acc', 1],
          ['ret', 2],
        ],
        { minDailyCoverage: 2 },
      ),
      brand('B', 'p1', [['cs', 1]]),
    ],
    employees: [emp('Y1', 'p1', { A: ['cs', 'acc'] }), emp('Y2', 'p1', { A: ['cs'], B: ['cs'] }), emp('Y3', 'p1', { A: ['cs'] }, { status: 'inactive' })],
    leaves: [leave('L1', 'Y1', '2027-02-03', '2027-02-03')],
  })

  it('forecast (no saved roster): everyone mapped and working counts', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const cov = svc.brandCoverage.getBrandCoverage(w.brands[0], w.employees, 7, new Date(2027, 1, 1)) // 1–7 Feb 2027
    const day1 = cov.days[0]
    expect(day1.processes.find((p) => p.processId === 'cs')!.availableIds.sort()).toEqual(['Y1', 'Y2'])
    expect(day1.processes.find((p) => p.processId === 'acc')!.availableIds).toEqual(['Y1'])
    expect(day1.processes.find((p) => p.processId === 'ret')!.operating).toBe(false) // inactive process
    expect(day1.required).toBe(2)
    expect(day1.onDuty).toBe(2)
    expect(day1.belowMinimum).toBe(false)
    // Approved leave on 3 Feb removes Y1 from both processes.
    const day3 = cov.days[2]
    expect(day3.processes.find((p) => p.processId === 'acc')!.available).toBe(0)
    expect(day3.belowMinimum).toBe(true)
    expect(cov.gaps.some((g) => g.date === '2027-02-03' && g.processId === 'acc')).toBe(true)
    expect(cov.gaps.some((g) => g.date === '2027-02-03' && g.processId === null)).toBe(true)
    expect(cov.assignedCount).toBe(2) // inactive Y3 excluded
  })

  it('saved roster: a person counts only for the brand process they are rostered on (regression)', async () => {
    const w = world()
    const entries = dates(MONTH, 31).flatMap((d) => [shiftEntry('Y1', d, 'A', 'cs'), shiftEntry('Y2', d, 'B', 'cs')])
    const svc = await loadWorld({ ...w, roster: { [MONTH]: { month: MONTH, entries, savedAt: T, savedBy: 'test', revision: 1 } } })
    const cov = svc.brandCoverage.getBrandCoverage(w.brands[0], w.employees, 7, new Date(2027, 0, 4))
    for (const day of cov.days) {
      expect(day.processes.find((p) => p.processId === 'cs')!.availableIds).toEqual(['Y1'])
      expect(day.processes.find((p) => p.processId === 'acc')!.availableIds).toEqual([]) // Y1 is on cs, not acc
      expect(day.onDuty).toBe(1) // Y2 works for brand B
      expect(day.belowMinimum).toBe(true)
      expect(day.filled).toBe(1)
      expect(day.percent).toBe(50)
    }
    const b = svc.brandCoverage.getBrandCoverage(w.brands[1], w.employees, 7, new Date(2027, 0, 4))
    expect(b.days.every((d) => d.processes[0].availableIds.join() === 'Y2')).toBe(true)
    expect(b.percent).toBe(100)
  })

  it('paused brands are not tracked', async () => {
    const w = world()
    const paused = { ...w.brands[0], status: 'paused' as const }
    const svc = await loadWorld({ ...w, brands: [paused, w.brands[1]] })
    const cov = svc.brandCoverage.getBrandCoverage(paused, w.employees, 7, new Date(2027, 1, 1))
    expect(cov.tracked).toBe(false)
    expect(cov.days.every((d) => d.required === 0 && !d.belowMinimum)).toBe(true)
  })
})
