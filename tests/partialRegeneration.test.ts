/**
 * Partial (scoped) regeneration and whole-roster validation:
 *   • valid entries outside the scope are preserved untouched;
 *   • entries that break a global rule are removed — in or out of scope — with a reason;
 *   • kept shifts never overlap each other or the adjacent months;
 *   • coverage is reported for the scope and for the whole month;
 *   • publishing is blocked only by genuine validation errors.
 *
 * Calendar (see setup.ts): today = 15 Dec 2026, month = January 2027
 * (1 Jan = Friday; Mon 4, Tue 5, Wed 6, Thu 7 Jan).
 */
import { describe, expect, it } from 'vitest'
import { MONTH, brand, emp, hardConstraintViolations, leave, loadWorld, pod, proc, shiftEntry, type Services, type World } from './fixtures'
import type { RosterEntry } from '@/types/domain'

const world = (): World => ({
  processes: [proc('cs'), proc('acc')],
  pods: [pod('p1'), pod('p2')],
  brands: [
    brand('A', 'p1', [
      ['cs', 1],
      ['acc', 1],
    ]),
    brand('B', 'p2', [['cs', 2]]),
  ],
  employees: [
    emp('A1', 'p1', { A: ['cs', 'acc'] }),
    emp('A2', 'p1', { A: ['cs', 'acc'] }, { weeklyOff: ['sun'] }),
    emp('B1', 'p2', { B: ['cs'] }, { shift: 'morning' }),
    emp('B2', 'p2', { B: ['cs'] }),
    emp('B3', 'p2', { B: ['cs'] }, { weeklyOff: ['sat'] }),
    emp('X1', 'p1', { A: ['cs'], B: ['cs'] }), // works for both pods
  ],
  leaves: [leave('L1', 'B2', '2027-01-06', '2027-01-07')],
})

type Cfg = Partial<ReturnType<Services['generator']['defaultGeneratorConfig']>>
const run = (svc: Services, w: World, cfg: Cfg, published: RosterEntry[], extra: { previousDraft?: RosterEntry[]; adjacent?: RosterEntry[] } = {}) =>
  svc.generator.generateRoster({ ...svc.generator.defaultGeneratorConfig(MONTH), ...cfg }, { ...w, published, ...extra })

const analyse = (svc: Services, w: World, cfg: Cfg, entries: RosterEntry[], adjacent?: RosterEntry[]) =>
  svc.insights.analyseRosterDraft({ ...svc.generator.defaultGeneratorConfig(MONTH), ...cfg }, entries, {
    employees: w.employees,
    brands: w.brands,
    processes: w.processes,
    leaves: w.leaves ?? [],
    published: [],
    adjacent,
  })

const at = (entries: RosterEntry[], employeeId: string, date: string) => entries.find((e) => e.employeeId === employeeId && e.date === date)
const asSeed = (entries: RosterEntry[]) => entries.map((e) => ({ ...e, source: 'seed' as const }))

describe('partial regeneration — out-of-scope entries', () => {
  it('preserves every valid assignment outside the scope exactly as it was', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const full = asSeed(run(svc, w, {}, []).entries)
    const scoped = run(svc, w, { podIds: ['p1'] }, full)
    const outside = full.filter((e) => e.brandId === 'B')
    expect(outside.length).toBeGreaterThan(0)
    for (const e of outside) expect(scoped.entries).toContainEqual(e)
    expect(scoped.stats.removed).toEqual([]) // nothing valid is ever dropped
    // In-scope slots are regenerated; nothing generated lands outside the scope.
    expect(scoped.entries.filter((e) => e.source === 'generated').every((e) => e.brandId === 'A')).toBe(true)
    expect(hardConstraintViolations(svc, MONTH, scoped.entries, w, { allowCrossPod: true })).toEqual([])
  })

  it('never double-books someone who already works out of scope that day', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const busy = shiftEntry('X1', '2027-01-05', 'B', 'cs', { source: 'seed' })
    const r = run(svc, w, { podIds: ['p1'] }, [busy])
    expect(r.entries.filter((e) => e.employeeId === 'X1' && e.date === '2027-01-05')).toEqual([busy])
  })

  it('removes out-of-scope entries that break a global rule, with a reason, and flags them', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const onLeave = shiftEntry('B2', '2027-01-06', 'B', 'cs', { source: 'seed' }) // approved leave
    const weeklyOff = shiftEntry('B3', '2027-01-02', 'B', 'cs', { source: 'manual' }) // Saturday off
    const valid = shiftEntry('B2', '2027-01-05', 'B', 'cs', { source: 'seed' })
    const r = run(svc, w, { podIds: ['p1'] }, [onLeave, weeklyOff, valid])
    expect(r.entries).not.toContainEqual(onLeave)
    expect(r.entries).not.toContainEqual(weeklyOff)
    expect(r.entries).toContainEqual(valid)
    expect(r.stats.removed.map((x) => [x.employeeId, x.code, x.outOfScope])).toEqual([
      ['B2', 'leave', true],
      ['B3', 'weekly_off', true],
    ])
    expect(r.stats.removed.every((x) => x.reason.length > 10)).toBe(true)
    // The analysis explains them (not silent) and nothing blocks publishing.
    const a = analyse(svc, w, { podIds: ['p1'] }, r.entries)
    expect(a.violations).toEqual([])
    expect(svc.insights.hasBlockingIssues(a)).toBe(false)
  })

  it('removed entries are explained in the analysis insights', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const weeklyOff = shiftEntry('B3', '2027-01-02', 'B', 'cs', { source: 'manual' })
    const r = run(svc, w, { podIds: ['p1'] }, [weeklyOff])
    const a = svc.insights.analyseRosterDraft({ ...svc.generator.defaultGeneratorConfig(MONTH), podIds: ['p1'] }, r.entries, {
      ...w,
      leaves: w.leaves ?? [],
      published: [weeklyOff],
      stats: r.stats,
    })
    const removed = a.insights.find((i) => i.id === 'removed')
    expect(removed?.items[0].detail).toMatch(/^Outside scope · .*weekly off/)
    expect(svc.insights.hasBlockingIssues(a)).toBe(false) // informational only
  })
})

describe('partial regeneration — overlapping kept shifts', () => {
  it('resolves overlaps between kept out-of-scope shifts, keeping the manual one', async () => {
    const w = world()
    const svc = await loadWorld(w)
    // B1 normally works mornings. Seeded night on the 4th overlaps a manual morning on the 5th.
    const night = shiftEntry('B1', '2027-01-04', 'B', 'cs', { source: 'seed', shift: 'night' })
    const morning = shiftEntry('B1', '2027-01-05', 'B', 'cs', { source: 'manual', shift: 'morning' })
    const r = run(svc, w, { podIds: ['p1'] }, [night, morning])
    expect(r.entries).toContainEqual(morning)
    expect(r.entries).not.toContainEqual(night)
    expect(r.stats.removed).toMatchObject([{ employeeId: 'B1', date: '2027-01-04', code: 'overlap', outOfScope: true }])
    expect(r.stats.removed[0].reason).toMatch(/night shift .* overlaps the morning shift/)
  })

  it('keeps the earlier shift when neither is manual', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const night = shiftEntry('B1', '2027-01-04', 'B', 'cs', { source: 'seed', shift: 'night' })
    const morning = shiftEntry('B1', '2027-01-05', 'B', 'cs', { source: 'seed', shift: 'morning' })
    const r = run(svc, w, { podIds: ['p1'] }, [night, morning])
    expect(r.entries).toContainEqual(night)
    expect(at(r.entries, 'B1', '2027-01-05')).toBeUndefined()
  })

  it('removes a kept shift on the 1st that overlaps the previous month', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const first = shiftEntry('B1', '2027-01-01', 'B', 'cs', { source: 'manual', shift: 'morning' })
    const prevNight = shiftEntry('B1', '2026-12-31', 'B', 'cs', { shift: 'night' })
    const r = run(svc, w, { podIds: ['p1'] }, [first], { adjacent: [prevNight] })
    expect(r.entries).not.toContainEqual(first)
    expect(r.stats.removed[0]).toMatchObject({ code: 'overlap', date: '2027-01-01' })
  })

  it('a full regeneration over a messy roster leaves no duplicates, overlaps or rule breaks', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const messy = [
      shiftEntry('B1', '2027-01-04', 'B', 'cs', { source: 'manual', shift: 'night' }),
      shiftEntry('B1', '2027-01-05', 'B', 'cs', { source: 'manual', shift: 'morning' }),
      shiftEntry('B2', '2027-01-07', 'B', 'cs', { source: 'manual' }), // leave
      shiftEntry('A2', '2027-01-03', 'A', 'cs', { source: 'seed' }), // weekly off
      shiftEntry('GHOST', '2027-01-05', 'A', 'cs', { source: 'seed' }), // deleted employee
      shiftEntry('A1', '2027-01-08', 'B', 'cs', { source: 'manual' }), // not mapped
    ]
    const r = run(svc, w, {}, messy)
    expect(hardConstraintViolations(svc, MONTH, r.entries, w, { allowCrossPod: true })).toEqual([])
    expect(r.stats.removed.map((x) => x.code).sort()).toEqual(['employee_missing', 'leave', 'not_mapped', 'overlap', 'weekly_off'])
    expect(svc.validation.validateRoster(MONTH, r.entries, w.employees, { brands: new Map(w.brands.map((b) => [b.id, b])) })).toEqual([])
  })
})

describe('coverage after partial regeneration', () => {
  it('reports scope coverage and whole-month coverage from the full roster', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const full = asSeed(run(svc, w, {}, []).entries)
    const scoped = run(svc, w, { podIds: ['p1'] }, full)
    const a = analyse(svc, w, { podIds: ['p1'] }, scoped.entries)
    const fullA = analyse(svc, w, {}, scoped.entries)
    // Scope = brand A only (2 slots/day × 31 days); whole month adds brand B (2/day).
    expect(a.metrics.required).toBe(62)
    expect(a.metrics.overall.required).toBe(124)
    expect(a.metrics.overall).toEqual({ required: fullA.metrics.required, filled: fullA.metrics.filled, coverage: fullA.metrics.coverage, shortage: fullA.metrics.shortage })
    // Independent count for the whole month.
    let filled = 0
    for (const d of Array.from({ length: 31 }, (_, i) => `${MONTH}-${String(i + 1).padStart(2, '0')}`)) {
      const n = (b: string, p: string) => scoped.entries.filter((e) => e.kind === 'shift' && e.date === d && e.brandId === b && e.processId === p).length
      filled += Math.min(1, n('A', 'cs')) + Math.min(1, n('A', 'acc')) + Math.min(2, n('B', 'cs'))
    }
    expect(a.metrics.overall.filled).toBe(filled)
  })
})

describe('validateRoster — the publishing gate', () => {
  const ctxOf = (w: World) => ({ brands: new Map(w.brands.map((b) => [b.id, b])) })

  it('accepts a clean generated roster', async () => {
    const w = world()
    const svc = await loadWorld(w)
    expect(svc.validation.validateRoster(MONTH, run(svc, w, {}, []).entries, w.employees, ctxOf(w))).toEqual([])
  })

  it('reports duplicates, overlaps, rule breaks and deleted employees — with messages', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const entries = [
      shiftEntry('A1', '2027-01-05', 'A', 'cs'),
      shiftEntry('A1', '2027-01-05', 'A', 'acc'), // duplicate day
      shiftEntry('B1', '2027-01-04', 'B', 'cs', { shift: 'night' }),
      shiftEntry('B1', '2027-01-05', 'B', 'cs', { shift: 'morning' }), // overlap
      shiftEntry('B2', '2027-01-06', 'B', 'cs'), // approved leave
      shiftEntry('GHOST', '2027-01-06', 'B', 'cs'),
      shiftEntry('A1', '2027-02-01', 'A', 'cs'), // other month: ignored
    ]
    const v = svc.validation.validateRoster(MONTH, entries, w.employees, ctxOf(w))
    expect(v.map((x) => `${x.entry.employeeId}:${x.code}`).sort()).toEqual(['A1:duplicate', 'B1:overlap', 'B2:leave', 'GHOST:employee_missing'])
    expect(v.every((x) => x.message.length > 10)).toBe(true)
  })

  it('warnings (holiday duty, cross-pod support) never block', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const entries = [shiftEntry('X1', '2027-01-26', 'B', 'cs')] // cross-pod + Republic Day duty
    expect(svc.validation.validateRoster(MONTH, entries, w.employees, ctxOf(w))).toEqual([])
  })

  it('re-validates after an edit: the analysis picks up a new conflict and its removal', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const base = run(svc, w, {}, []).entries.filter((e) => !(e.employeeId === 'B1' && ['2027-01-09', '2027-01-10'].includes(e.date)))
    expect(svc.insights.hasBlockingIssues(analyse(svc, w, {}, base))).toBe(false)
    const edited = [...base, shiftEntry('B1', '2027-01-09', 'B', 'cs', { shift: 'night' }), shiftEntry('B1', '2027-01-10', 'B', 'cs', { shift: 'morning' })]
    const a = analyse(svc, w, {}, edited)
    expect(svc.insights.hasBlockingIssues(a)).toBe(true)
    expect(a.violations).toMatchObject([{ code: 'overlap', entry: { employeeId: 'B1', date: '2027-01-10' } }])
    const fixed = edited.filter((e) => !(e.employeeId === 'B1' && e.date === '2027-01-10'))
    expect(svc.insights.hasBlockingIssues(analyse(svc, w, {}, fixed))).toBe(false)
  })
})
