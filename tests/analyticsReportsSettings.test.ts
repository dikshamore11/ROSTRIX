/**
 * Analytics aggregations, report builders/history and settings persistence.
 * Today = 15 Dec 2026 (Tuesday), see setup.ts.
 */
import { describe, expect, it } from 'vitest'
import { brand, emp, leave, loadWorld, pod, proc, type World } from './fixtures'

const world = (): World => ({
  processes: [proc('cs'), proc('acc')],
  pods: [pod('p1', ['cs', 'acc']), pod('p2', ['cs'])],
  brands: [
    brand('A', 'p1', [
      ['cs', 2],
      ['acc', 1],
    ]),
    brand('B', 'p2', [['cs', 3]]),
  ],
  employees: [
    emp('E1', 'p1', { A: ['cs', 'acc'] }, { weeklyOff: ['sun'] }),
    emp('E2', 'p1', { A: ['cs'] }, { weeklyOff: ['sat'] }),
    emp('E3', 'p2', { B: ['cs'] }, { weeklyOff: ['sun'] }),
    emp('E4', 'p2', { B: ['cs'] }, { status: 'inactive' }),
    emp('E5', 'p1', {}, { joiningDate: '2026-12-10', weeklyOff: ['sun'] }),
  ],
  leaves: [
    leave('L1', 'E1', '2026-12-07', '2026-12-08'),
    { ...leave('L2', 'E2', '2026-12-21', '2026-12-22', 'pending') },
    { ...leave('L3', 'E3', '2026-11-02', '2026-11-03', 'rejected'), decidedAt: '2026-11-01T00:00:00.000Z', requestedAt: '2026-10-31T00:00:00.000Z' },
  ],
})

async function load() {
  const w = world()
  await loadWorld(w)
  const [analytics, reports, settings, brands, workforce] = await Promise.all([
    import('@/services/analyticsService'),
    import('@/services/reportService'),
    import('@/services/settingsService'),
    import('@/lib/brands'),
    import('@/lib/workforce'),
  ])
  return { w, analytics, reports, settings, brands, workforce }
}

describe('analytics', () => {
  it('derives preset ranges ending today and validates custom ranges', async () => {
    const { analytics: a } = await load()
    expect(a.presetRange('7d')).toEqual({ from: '2026-12-09', to: '2026-12-15' })
    expect(a.presetRange('30d')).toEqual({ from: '2026-11-16', to: '2026-12-15' })
    expect(a.presetRange('3m')).toEqual({ from: '2026-09-16', to: '2026-12-15' })
    expect(a.rangeError('', '2026-12-01')).toMatch(/start and an end/)
    expect(a.rangeError('2026-12-10', '2026-12-01')).toMatch(/on or after/)
    expect(a.rangeError('2025-01-01', '2026-12-31')).toMatch(/at most/)
    expect(a.rangeError('2026-12-01', '2026-12-31')).toBeNull()
  })

  it('partitions every active person-day and counts future rostered days as scheduled', async () => {
    const { analytics: a } = await load()
    const f = { from: '2026-12-01', to: '2026-12-31', podId: '', brandId: '', processId: '' }
    const r = a.workforceAnalytics(a.filterEmployees(world().employees, f).length ? world().employees : [], f)
    expect(r.weekly).toBe(false)
    expect(r.series).toHaveLength(31)
    for (const p of r.series) {
      if (p.date > '2026-12-15') expect(p.present + p.absent).toBe(0)
      if (p.date < '2026-12-15') expect(p.scheduled).toBe(0)
    }
    expect(r.kpis.total).toBe(5)
    expect(r.kpis.inactive).toBe(1)
    expect(r.kpis.active).toBe(4)
    expect(r.kpis.newJoiners).toBe(1)
    // E1's approved leave on Mon 7 + Tue 8 Dec.
    expect(r.kpis.leaveDays).toBe(2)
    expect(r.kpis.attendanceRate).not.toBeNull()
    expect(r.kpis.utilisation).toBeGreaterThan(0)
    expect(r.kpis.utilisation).toBeLessThanOrEqual(100)
  })

  it('applies pod / brand / process filters', async () => {
    const { analytics: a } = await load()
    const base = { from: '2026-12-01', to: '2026-12-15', podId: '', brandId: '', processId: '' }
    expect(a.filterEmployees(world().employees, { ...base, podId: 'p2' }).map((e) => e.id)).toEqual(['E3', 'E4'])
    expect(a.filterEmployees(world().employees, { ...base, brandId: 'A', processId: 'acc' }).map((e) => e.id)).toEqual(['E1'])
    expect(a.workforceAnalytics(world().employees, { ...base, podId: 'p1' }).kpis.total).toBe(3)
  })

  it('buckets long ranges by week', async () => {
    const { analytics: a } = await load()
    const r = a.workforceAnalytics(world().employees, { from: '2026-09-16', to: '2026-12-15', podId: '', brandId: '', processId: '' })
    expect(r.weekly).toBe(true)
    expect(r.series.length).toBeGreaterThanOrEqual(13)
    expect(r.series.length).toBeLessThanOrEqual(15)
  })

  it('summarises leave, distribution and coverage', async () => {
    const { analytics: a, w } = await load()
    const leaveStats = a.leaveAnalytics(w.leaves!, w.employees, [], '2026-11-01', '2026-12-31')
    expect(leaveStats).toMatchObject({ requests: 3, approved: 1, pending: 1, rejected: 1, approvedDays: 2, avgDecisionHours: 24 })
    expect(leaveStats.topEmployees).toEqual([{ id: 'E1', name: 'Person E1', days: 2 }])

    const dist = a.distribution(w.employees, w.pods!, w.brands, w.processes, { brandId: '', processId: '' })
    expect(dist.byPod.map((s) => [s.id, s.value])).toEqual([
      ['p1', 3],
      ['p2', 1],
    ])
    expect(dist.byBrand.find((s) => s.id === 'B')?.value).toBe(1)

    const cov = a.coverageAnalytics(w.brands, w.employees, w.processes, '')
    expect(cov.trackedProcesses).toBe(3)
    // Brand B needs 3 on cs but has one active person.
    expect(cov.understaffed.some((u) => u.brandId === 'B' && u.processId === 'cs')).toBe(true)
  })
})

describe('reports', () => {
  const data = (w: World) => ({ employees: w.employees, brands: w.brands, processes: w.processes, pods: w.pods!, leaves: w.leaves!, leaveTypes: [] })

  it('builds every report type with consistent columns and rows', async () => {
    const { reports: r, w } = await load()
    for (const def of r.REPORT_TYPES) {
      const p = { ...r.defaultReportParams(def.id), from: '2026-12-01', to: '2026-12-31', month: '2026-12' }
      expect(r.reportParamsError(p)).toBeNull()
      const result = r.buildReport(p, data(w))
      expect(result.columns.length).toBeGreaterThan(2)
      expect(result.summary.length).toBe(4)
      for (const row of result.rows) for (const c of result.columns) expect(row).toHaveProperty(c.key)
    }
  })

  it('filters employees by status and leave by period', async () => {
    const { reports: r, w } = await load()
    const emps = r.buildReport({ ...r.defaultReportParams('employees'), status: 'inactive' }, data(w))
    expect(emps.rows.map((x) => x.id)).toEqual(['E4'])
    expect(emps.scope).toMatch(/Status: Inactive/)

    const leaves = r.buildReport({ ...r.defaultReportParams('leave'), from: '2026-12-08', to: '2026-12-31' }, data(w))
    expect(leaves.rows.map((x) => x.id).sort()).toEqual(['L1', 'L2'])
    // L1 runs 7–8 Dec; only the 8th is inside the period.
    expect(leaves.rows.find((x) => x.id === 'L1')?.inRange).toBe(1)
  })

  it('keeps monthly roster figures internally consistent', async () => {
    const { reports: r, w } = await load()
    const res = r.buildReport({ ...r.defaultReportParams('roster'), month: '2026-12' }, data(w))
    expect(res.rows).toHaveLength(4) // inactive E4 excluded
    for (const row of res.rows) expect(Number(row.worked) + Number(row.absent) + Number(row.upcoming)).toBe(Number(row.scheduled))
  })

  it('lists one process-staffing row per brand rule', async () => {
    const { reports: r, w } = await load()
    const res = r.buildReport(r.defaultReportParams('process_staffing'), data(w))
    expect(res.rows.map((x) => x.id)).toEqual(['A:cs', 'A:acc', 'B:cs'])
    expect(res.rows.find((x) => x.id === 'B:cs')).toMatchObject({ assigned: 1, shortfall: 3 - 1 + (Number(res.rows.find((x) => x.id === 'B:cs')!.recommended) - 3) })
  })

  it('rejects invalid periods, sorts nulls last and exports a CSV with a header block', async () => {
    const { reports: r, w } = await load()
    expect(r.reportParamsError({ ...r.defaultReportParams('attendance'), from: '2026-12-10', to: '2026-12-01' })).toMatch(/on or after/)
    expect(r.reportParamsError({ ...r.defaultReportParams('roster'), month: '2026-13' })).toMatch(/month/)
    expect([3, null, 1, 'x'].sort((a, b) => r.compareCells(a, b))).toEqual([1, 3, 'x', null])
    const res = r.buildReport(r.defaultReportParams('employees'), data(w))
    const csv = r.reportToCsv(res, 'Acme')
    expect(csv[0]).toEqual(['Employee directory report'])
    expect(csv[1][0]).toBe('Acme')
    expect(csv).toContainEqual(res.columns.map((c) => c.label))
    expect(r.reportFilename({ ...r.defaultReportParams('brand_staffing') })).toBe('rostrix-brand-staffing.csv')
  })

  it('narrows employee-level reports to one employee and charts every report type', async () => {
    const { reports: r, w } = await load()
    const one = r.buildReport({ ...r.defaultReportParams('employees'), employeeId: 'E2' }, data(w))
    expect(one.rows.map((x) => x.id)).toEqual(['E2'])
    expect(one.scope).toMatch(/Employee: /)
    // Staffing reports ignore the employee filter.
    const brandsAll = r.buildReport(r.defaultReportParams('brand_staffing'), data(w))
    expect(r.buildReport({ ...r.defaultReportParams('brand_staffing'), employeeId: 'E2' }, data(w)).rows).toHaveLength(brandsAll.rows.length)
    for (const t of r.REPORT_TYPES) {
      const res = r.buildReport(r.defaultReportParams(t.id), data(w))
      expect(res.chart.title).toBeTruthy()
      expect(res.chart.data.every((d) => Number.isFinite(d.value) && /^#/.test(d.color))).toBe(true)
    }
  })

  it('summarises report activity and searches, filters and sorts history', async () => {
    const { reports: r, w } = await load()
    const emp = r.defaultReportParams('employees')
    const lv = r.defaultReportParams('leave')
    r.reportHistoryService.add(emp, r.buildReport(emp, data(w)), 'generated')
    r.reportHistoryService.add(lv, r.buildReport(lv, data(w)), 'csv')
    r.reportHistoryService.add(lv, r.buildReport(lv, data(w)), 'print')
    const h = r.reportHistoryService.get()
    const stats = r.reportActivity(h)
    expect(stats).toMatchObject({ total: 3, exports: 2 })
    expect(stats.byCategory).toMatchObject({ employees: 1, leave: 2, roster: 0 })
    expect(stats.daily).toHaveLength(14)
    expect(stats.daily.reduce((s, d) => s + d.count, 0)).toBe(3)
    expect(stats.last?.action).toBe('print')
    const q = { search: '', type: '' as const, action: '' as const, sort: 'newest' as const }
    expect(r.queryHistory(h, { ...q, type: 'leave' })).toHaveLength(2)
    expect(r.queryHistory(h, { ...q, action: 'csv' }).map((e) => e.action)).toEqual(['csv'])
    expect(r.queryHistory(h, { ...q, search: 'directory' })).toHaveLength(1)
    expect(r.queryHistory(h, { ...q, sort: 'category' })[0].title).toBe('Employee directory report')
  })

  it('persists report history, capped at MAX_REPORT_HISTORY, with remove and clear', async () => {
    const { reports: r, w } = await load()
    const p = r.defaultReportParams('employees')
    const res = r.buildReport(p, data(w))
    for (let i = 0; i < r.MAX_REPORT_HISTORY + 2; i++) r.reportHistoryService.add(p, res, i % 2 ? 'csv' : 'print')
    expect(r.reportHistoryService.get()).toHaveLength(r.MAX_REPORT_HISTORY)
    const first = r.reportHistoryService.get()[0]
    expect(JSON.parse(localStorage.getItem('rostrix:report-history:v1')!)).toHaveLength(r.MAX_REPORT_HISTORY)
    r.reportHistoryService.remove(first.id)
    expect(r.reportHistoryService.get().some((e) => e.id === first.id)).toBe(false)
    r.reportHistoryService.clear()
    expect(r.reportHistoryService.get()).toEqual([])
  })
})

describe('settings', () => {
  it('validates fields and refuses to save invalid settings', async () => {
    const { settings: s } = await load()
    const bad = structuredClone(s.DEFAULT_SETTINGS)
    bad.roster.coverageTarget = 49
    bad.roster.shiftHours.morning = '06:00–08:00'
    bad.roster.defaultWeeklyOff = ['sat', 'sun', 'mon']
    bad.roster.workingDays = []
    bad.organisation.email = 'nope'
    bad.profile.name = '  '
    const errors = s.validateSettings(bad)
    expect(Object.keys(errors).sort()).toEqual(['organisation.email', 'profile.name', 'roster.coverageTarget', 'roster.defaultWeeklyOff', 'roster.shift.morning', 'roster.workingDays'])
    expect(errors['roster.shift.morning']).toMatch(/4–12 hours/)
    expect(() => s.settingsService.save(bad)).toThrow(s.SettingsValidationError)
    // Nothing invalid reached storage.
    expect(JSON.parse(localStorage.getItem('rostrix:settings:v1') ?? 'null')?.roster.coverageTarget ?? 95).toBe(95)
    expect(s.settingsService.get().roster.coverageTarget).toBe(95)
    // Overnight shifts are measured across midnight.
    expect(s.shiftLength('22:00', '06:00')).toBe(8)
  })

  it('applies saved settings app-wide and keeps them after a refresh', async () => {
    const { settings: s, brands, workforce } = await load()
    const next = structuredClone(s.settingsService.get())
    next.roster.coverageTarget = 88
    next.roster.shiftHours.general = '10:00–19:00'
    next.profile.name = '  Asha Rao '
    s.settingsService.save(next)
    expect(brands.COVERAGE_TARGET).toBe(88)
    expect(workforce.SHIFTS.general.hours).toBe('10:00–19:00')

    // Simulated refresh: re-import every module from storage.
    const { vi } = await import('vitest')
    vi.resetModules()
    const [s2, b2, l2] = await Promise.all([import('@/services/settingsService'), import('@/lib/brands'), import('@/lib/leaves')])
    expect(s2.settingsService.get().profile.name).toBe('Asha Rao')
    expect(b2.COVERAGE_TARGET).toBe(88)
    expect(l2.CURRENT_APPROVER).toBe('Asha Rao')
  })

  it('repairs a damaged stored section without losing the others', async () => {
    const { settings: s } = await load()
    const stored = structuredClone(s.DEFAULT_SETTINGS) as unknown as Record<string, Record<string, unknown>>
    stored.roster.coverageTarget = 5
    stored.profile.name = 'Kept Name'
    stored.appearance.accent = 'neon'
    localStorage.setItem('rostrix:settings:v1', JSON.stringify(stored))
    const { vi } = await import('vitest')
    vi.resetModules()
    const s2 = await import('@/services/settingsService')
    const got = s2.settingsService.get()
    expect(got.roster.coverageTarget).toBe(s2.DEFAULT_SETTINGS.roster.coverageTarget)
    expect(got.profile.name).toBe('Kept Name')
    expect(got.appearance.accent).toBe('violet')
  })

  it('backs up, restores and clears app data', async () => {
    const { settings: s } = await load()
    const backup = s.createBackup()
    expect(Object.keys(backup.data)).toContain('rostrix:employees:v2')
    const parsed = s.parseBackup(JSON.stringify(backup))
    expect(() => s.parseBackup('{')).toThrow(/valid JSON/)
    expect(() => s.parseBackup(JSON.stringify({ app: 'other' }))).toThrow(/ROSTRIX backup/)
    expect(() => s.parseBackup(JSON.stringify({ ...backup, data: { 'evil:key': '{}' } }))).toThrow(/Unexpected entry/)
    s.clearAppData()
    expect(s.storageUsage().keys).toEqual([])
    localStorage.setItem('unrelated', 'x')
    s.restoreBackup(parsed)
    expect(localStorage.getItem('rostrix:employees:v2')).toBe(backup.data['rostrix:employees:v2'])
    expect(localStorage.getItem('unrelated')).toBe('x')
  })
})
