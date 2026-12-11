/**
 * Persistence, data integrity and multi-tab conflict rules.
 */
import { describe, expect, it } from 'vitest'
import { KEYS, MONTH, T, brand, emp, importServices, loadWorld, proc, shiftEntry, type World } from './fixtures'
import type { RosterEntry } from '@/types/domain'

const world = (): World => ({
  processes: [proc('cs'), proc('acc')],
  brands: [
    brand('A', 'p1', [
      ['cs', 1],
      ['acc', 1],
    ]),
  ],
  employees: [emp('E1', 'p1', { A: ['cs', 'acc'] }), emp('E2', 'p1', { A: ['cs', 'acc'] }, { weeklyOff: ['sun'] })],
})

describe('roster integrity audit', () => {
  it('finds and repairs duplicates, foreign dates, invalid kinds and incomplete shifts', async () => {
    const svc = await loadWorld(world())
    const older = shiftEntry('E1', '2027-01-04', 'A', 'cs', { updatedAt: '2026-12-01T00:00:00.000Z' })
    const newer = shiftEntry('E1', '2027-01-04', 'A', 'acc', { updatedAt: '2026-12-02T00:00:00.000Z' })
    const entries = [
      newer,
      older,
      shiftEntry('E1', '2027-02-01', 'A', 'cs'),
      shiftEntry('E1', '2027-01-32', 'A', 'cs'),
      shiftEntry('E2', '2027-01-05', 'A', 'cs', { processId: undefined }),
      shiftEntry('E2', '2027-01-06', 'A', 'cs', { shift: 'graveyard' as never }),
      { ...shiftEntry('E2', '2027-01-07', 'A', 'cs'), kind: 'vacation' as never },
      shiftEntry('E2', '2027-01-08', 'A', 'cs'),
    ] as RosterEntry[]
    const { entries: repaired, issues } = svc.integrity.auditMonthEntries(MONTH, entries)
    expect(issues.map((i) => i.problem).sort()).toEqual(['duplicate', 'incomplete_shift', 'invalid_date', 'invalid_kind', 'outside_month', 'unknown_shift'])
    expect(repaired).toEqual([newer, shiftEntry('E2', '2027-01-08', 'A', 'cs')])
  })

  it('repairs corrupted saved rosters when the store loads', async () => {
    const dup = [shiftEntry('E1', '2027-01-04', 'A', 'cs'), shiftEntry('E1', '2027-01-04', 'A', 'acc', { updatedAt: '2026-12-05T00:00:00.000Z' })]
    const svc = await loadWorld({ ...world(), roster: { [MONTH]: { month: MONTH, entries: dup, savedAt: T, savedBy: 'x', revision: 3 } } })
    const month = svc.plan.rosterPlanService.getMonth(MONTH)!
    expect(month.entries).toHaveLength(1)
    expect(month.entries[0].processId).toBe('acc')
    expect(month.revision).toBe(3)
  })

  it('rejects impossible calendar dates', async () => {
    const svc = await loadWorld(world())
    expect(svc.integrity.isRealIsoDate('2027-02-29')).toBe(false)
    expect(svc.integrity.isRealIsoDate('2028-02-29')).toBe(true)
    expect(svc.integrity.isRealIsoDate('2027-1-05')).toBe(false)
  })
})

describe('persistence across reloads', () => {
  it('published rosters and drafts survive a reload (fresh module import)', async () => {
    const w = world()
    let svc = await loadWorld(w)
    const cfg = svc.generator.defaultGeneratorConfig(MONTH)
    const result = svc.generator.generateRoster(cfg, { ...w, published: [] })
    svc.drafts.rosterDraftService.saveGenerated({ month: MONTH, config: cfg, entries: result.entries, stats: result.stats, basedOnRevision: null })
    const saved = svc.plan.rosterPlanService.saveMonth(MONTH, result.entries)

    svc = await importServices() // same storage, new module instances = browser refresh
    expect(svc.plan.rosterPlanService.getMonth(MONTH)).toEqual(saved)
    expect(svc.drafts.rosterDraftService.get(MONTH)?.entries).toEqual(result.entries)
    expect(svc.plan.rosterPlanService.getEntry('E1', result.entries.find((e) => e.employeeId === 'E1')!.date)).toBeDefined()
  })

  it('backs up unreadable data and reports it instead of failing', async () => {
    const events: string[] = []
    const onProblem = (e: Event) => events.push((e as CustomEvent).detail.problem)
    window.addEventListener('rostrix:storage', onProblem)
    const svc = await loadWorld({ ...world(), drafts: '{not json' })
    expect(svc.drafts.rosterDraftService.list()).toEqual({})
    expect(localStorage.getItem(`${KEYS.drafts}:corrupt-backup`)).toBe('{not json')
    expect(events).toContain('corrupt_data_recovered')
    window.removeEventListener('rostrix:storage', onProblem)
  })

  it('keeps working in memory and reports when storage is full', async () => {
    const svc = await loadWorld(world())
    const events: string[] = []
    const onProblem = (e: Event) => events.push((e as CustomEvent).detail.problem)
    window.addEventListener('rostrix:storage', onProblem)
    const storage = localStorage as unknown as { failWrites: boolean }
    storage.failWrites = true
    try {
      const saved = svc.plan.rosterPlanService.saveMonth(MONTH, [shiftEntry('E1', '2027-01-04', 'A', 'cs')])
      expect(svc.plan.rosterPlanService.getMonth(MONTH)).toEqual(saved) // in memory
      expect(events).toContain('write_failed')
    } finally {
      storage.failWrites = false
      window.removeEventListener('rostrix:storage', onProblem)
    }
  })

  it('picks up writes from another tab via the storage event', async () => {
    const svc = await loadWorld(world())
    let notified = 0
    svc.plan.rosterPlanService.subscribe(() => notified++)
    const other = { [MONTH]: { month: MONTH, entries: [shiftEntry('E2', '2027-01-04', 'A', 'cs')], savedAt: T, savedBy: 'other tab', revision: 7 } }
    localStorage.setItem(KEYS.roster, JSON.stringify(other))
    const event = new Event('storage') as Event & { key: string }
    Object.defineProperty(event, 'key', { value: KEYS.roster })
    window.dispatchEvent(event)
    expect(notified).toBe(1)
    expect(svc.plan.rosterPlanService.getMonth(MONTH)?.revision).toBe(7)
  })
})

describe('concurrent edits (multiple tabs)', () => {
  it('refuses to overwrite a newer published revision', async () => {
    const svc = await loadWorld(world())
    const { rosterPlanService, RosterConflictError } = svc.plan
    const first = rosterPlanService.saveMonth(MONTH, [], { expectedRevision: null })
    expect(first.revision).toBe(1)
    rosterPlanService.saveMonth(MONTH, [shiftEntry('E1', '2027-01-04', 'A', 'cs')], { expectedRevision: 1 }) // "other tab"
    expect(() => rosterPlanService.saveMonth(MONTH, [], { expectedRevision: 1 })).toThrow(RosterConflictError)
    expect(rosterPlanService.getMonth(MONTH)?.entries).toHaveLength(1)
    expect(() => rosterPlanService.saveMonth(MONTH, [], { expectedRevision: null })).toThrow(RosterConflictError)
    // Explicit overwrite still works.
    expect(rosterPlanService.saveMonth(MONTH, []).revision).toBe(3)
  })

  it('refuses to save draft edits over a regenerated draft', async () => {
    const w = world()
    const svc = await loadWorld(w)
    const { rosterDraftService, DraftConflictError } = svc.drafts
    const cfg = svc.generator.defaultGeneratorConfig(MONTH)
    const result = svc.generator.generateRoster(cfg, { ...w, published: [] })
    const draft = rosterDraftService.saveGenerated({ month: MONTH, config: cfg, entries: result.entries, stats: result.stats, basedOnRevision: null })
    const base = draft.updatedAt

    // Another tab regenerates one second later.
    const { vi } = await import('vitest')
    vi.setSystemTime(new Date(Date.now() + 1000))
    rosterDraftService.saveGenerated({ month: MONTH, config: cfg, entries: [], stats: result.stats, basedOnRevision: null })
    expect(() => rosterDraftService.saveEdits(MONTH, result.entries, 1, base)).toThrow(DraftConflictError)
    expect(rosterDraftService.get(MONTH)?.entries).toEqual([])

    rosterDraftService.discard(MONTH)
    expect(() => rosterDraftService.saveEdits(MONTH, result.entries, 1)).toThrow(/discarded in another tab/)
    vi.setSystemTime(new Date(2026, 11, 15, 9, 0, 0))
  })

  it('normalises saved entries so a day never holds two assignments', async () => {
    const svc = await loadWorld(world())
    const saved = svc.plan.rosterPlanService.saveMonth(MONTH, [
      shiftEntry('E1', '2027-01-04', 'A', 'cs'),
      shiftEntry('E1', '2027-01-04', 'A', 'acc'),
      shiftEntry('E1', '2026-12-31', 'A', 'cs'),
    ])
    expect(saved.entries).toHaveLength(1)
    expect(saved.entries[0].processId).toBe('acc')
  })
})
