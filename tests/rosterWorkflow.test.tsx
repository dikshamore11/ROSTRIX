// @vitest-environment jsdom
/**
 * Component / integration tests for the critical roster workflows, rendered
 * through the real pages, router and services (jsdom + localStorage):
 * month navigation, generation, rule checks, editing, saving, publishing,
 * Excel/CSV export, printing and persistence across a reload.
 *
 * Calendar (see setup.ts): today = 15 Dec 2026; January 2027 starts on a
 * Friday and 26 Jan (Republic Day) is a Tuesday.
 */
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ALL_DAYS, KEYS, MONTH, T, WEEKDAYS, brand, emp, hardConstraintViolations, leave, loadWorld, pod, proc, shiftEntry, type Services, type World } from './fixtures'
import type { RosterEntry } from '@/types/domain'

/* --------------------------------- Scenario -------------------------------- */

const world = (): World => ({
  processes: [proc('cs', { name: 'Support', priority: 'critical' }), proc('acc', { name: 'Cart' })],
  pods: [pod('p1', ['cs', 'acc'])],
  brands: [
    brand('X', 'p1', [
      ['cs', 2],
      ['acc', 1, { days: WEEKDAYS, holidayPolicy: 'open' }],
    ]),
    brand('Y', 'p1', [['cs', 1]], { schedule: { days: ALL_DAYS, holidayPolicy: 'closed' } }),
  ],
  employees: [
    emp('E1', 'p1', { X: ['cs', 'acc'], Y: ['cs'] }, { name: 'Asha Rao', weeklyOff: ['sun'], shift: 'morning' }),
    emp('E2', 'p1', { X: ['cs'] }, { name: 'Bilal Khan', weeklyOff: ['sat'] }),
    emp('E3', 'p1', { X: ['acc'], Y: ['cs'] }, { name: 'Chen Li', weeklyOff: ['mon'] }),
    emp('E4', 'p1', { X: ['cs'], Y: ['cs'] }, { name: 'Dev Iyer', weeklyOff: ['wed'] }),
  ],
  leaves: [leave('L1', 'E2', '2027-01-11', '2027-01-13')],
})

/* ---------------------------------- Harness -------------------------------- */

let svc: Services

/** Imports the pages after the services so they share the same module instances (one app boot). */
async function renderApp(path: string) {
  const [{ default: RosterPage }, { default: RosterGeneratorPage }, { ToastProvider }] = await Promise.all([
    import('@/features/roster/RosterPage'),
    import('@/features/roster/generator/RosterGeneratorPage'),
    import('@/components/ui/ToastProvider'),
  ])
  const router = createMemoryRouter(
    [
      { path: '/roster', element: <RosterPage /> },
      { path: '/roster/generate', element: <RosterGeneratorPage /> },
    ],
    { initialEntries: [path] },
  )
  const view = render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  )
  return { router, view, user: userEvent.setup() }
}

/** Simulates a browser refresh: fresh modules read everything back from localStorage. */
async function reload() {
  cleanup()
  vi.resetModules()
  const { importServices } = await import('./fixtures')
  svc = await importServices()
}

const cell = (name: string, date: string) => screen.getAllByRole('button', { name: new RegExp(`^${name}, ${date}:`) })[0]
const monthOf = (router: { state: { location: { search: string } } }) => new URLSearchParams(router.state.location.search).get('month')

let downloads: Blob[] = []
beforeEach(async () => {
  svc = await loadWorld(world())
  downloads = []
  URL.createObjectURL = vi.fn((blob: Blob) => {
    downloads.push(blob)
    return 'blob:test'
  })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

/* ---------------------------------- Tests ---------------------------------- */

describe('Monthly Roster — month and year selection', () => {
  it('quick Year → Month changes land on the chosen month (regression: stale month)', async () => {
    const { router, user } = await renderApp('/roster')
    await screen.findByRole('heading', { name: 'Monthly Roster' })
    const year = screen.getByRole('combobox', { name: 'Year' })
    const month = screen.getByRole('combobox', { name: 'Month' })
    await user.selectOptions(year, '2027')
    await user.selectOptions(month, '0')
    expect(monthOf(router)).toBe('2027-01')
    expect((screen.getByRole('combobox', { name: 'Year' }) as HTMLSelectElement).value).toBe('2027')
    expect((screen.getByRole('combobox', { name: 'Month' }) as HTMLSelectElement).value).toBe('0')
    expect(screen.getByRole('button', { name: 'Daily staffing summary for 2027-01-01' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /^Daily staffing summary for/ })).toHaveLength(31)

    await user.click(screen.getByRole('button', { name: 'Next month' }))
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(monthOf(router)).toBe('2027-02')
    expect(screen.getAllByRole('button', { name: /^Daily staffing summary for/ })).toHaveLength(28)
  })

  it('applies a month change before the next user event (no stale-month window)', async () => {
    // Real browsers deliver events outside act(); router transitions then leave the
    // old month on screen for hundreds of ms, and a quick second click built on it.
    const { router } = await renderApp('/roster')
    await screen.findByRole('heading', { name: 'Monthly Roster' })
    const g = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    const prev = g.IS_REACT_ACT_ENVIRONMENT
    g.IS_REACT_ACT_ENVIRONMENT = false
    const choose = (name: string, value: string) => {
      const select = screen.getByRole('combobox', { name }) as HTMLSelectElement
      select.value = value
      select.dispatchEvent(new Event('change', { bubbles: true }))
    }
    try {
      choose('Year', '2027')
      expect((screen.getByRole('combobox', { name: 'Year' }) as HTMLSelectElement).value).toBe('2027')
      choose('Month', '0')
      expect(monthOf(router)).toBe('2027-01')
      expect(screen.getByRole('button', { name: 'Daily staffing summary for 2027-01-01' })).toBeTruthy()
    } finally {
      g.IS_REACT_ACT_ENVIRONMENT = prev
    }
  })
})

describe('Roster Generator — generate, edit, save, publish', () => {
  it('runs the full workflow and the result survives a reload', async () => {
    const { user } = await renderApp(`/roster/generate?month=${MONTH}`)
    await screen.findByRole('heading', { name: 'Roster Generator', level: 1 })

    // Generate.
    await user.click(screen.getByRole('button', { name: 'Generate Intelligent Roster' }))
    await screen.findByRole('region', { name: 'Draft status' }, { timeout: 5000 })
    const draft = svc.drafts.rosterDraftService.get(MONTH)!
    expect(draft.status).toBe('draft')
    const w = world()

    // Assignments obey every hard rule (mapping, leave, weekly off, calendars, duplicates, overlap).
    expect(hardConstraintViolations(svc, MONTH, draft.entries, w, { allowCrossPod: true })).toEqual([])
    // Weekly offs and approved leave are shown as such, never as shifts.
    expect(cell('Asha Rao', '2027-01-03').getAttribute('aria-label')).toMatch(/Weekly off/)
    expect(cell('Bilal Khan', '2027-01-12').getAttribute('aria-label')).toMatch(/leave/i)
    // Brand Y is closed on Republic Day.
    expect(draft.entries.some((e) => e.brandId === 'Y' && e.date === '2027-01-26')).toBe(false)
    // Coverage statistics are consistent.
    expect(draft.stats.shortfall).toBe(draft.stats.required - draft.stats.filled)
    expect(draft.stats.filled).toBeGreaterThan(0)

    // Edit one assignment: Asha on Tue 5 Jan → Brand Y · Support.
    await user.click(cell('Asha Rao', '2027-01-05'))
    const dialog = await screen.findByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText(/^Brand/), 'Y')
    await user.selectOptions(within(dialog).getByLabelText(/^Process/), 'cs')
    await user.click(within(dialog).getByRole('button', { name: /^Apply/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(cell('Asha Rao', '2027-01-05').getAttribute('aria-label')).toMatch(/Brand Y · SUPPORT|Brand Y · Support/i)
    expect(screen.getAllByText(/1 unsaved edit/).length).toBeGreaterThan(0)

    // A weekly-off day can't be scheduled from the editor.
    await user.click(cell('Asha Rao', '2027-01-10'))
    const locked = await screen.findByRole('dialog')
    expect(within(locked).getByText('This day can’t be scheduled')).toBeTruthy()
    expect(within(locked).queryByRole('button', { name: /^Apply/ })).toBeNull()
    await user.click(within(locked).getByRole('button', { name: 'Cancel' }))

    // Save the draft.
    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    const saved = svc.drafts.rosterDraftService.get(MONTH)!
    expect(saved.entries.find((e) => e.employeeId === 'E1' && e.date === '2027-01-05')).toMatchObject({ brandId: 'Y', processId: 'cs', source: 'manual' })
    expect(svc.plan.rosterPlanService.getMonth(MONTH)).toBeUndefined() // saving a draft never publishes

    // Publish.
    await user.click(screen.getAllByRole('button', { name: 'Publish roster' })[0])
    const confirm = await screen.findByRole('dialog')
    await user.click(within(confirm).getByRole('button', { name: 'Publish roster' }))
    await waitFor(() => expect(svc.plan.rosterPlanService.getMonth(MONTH)?.revision).toBe(1))
    const published = svc.plan.rosterPlanService.getMonth(MONTH)!
    expect(published.entries.filter((e) => e.kind === 'shift')).toHaveLength(saved.entries.filter((e) => e.kind === 'shift').length)
    expect(svc.drafts.rosterDraftService.get(MONTH)?.status).toBe('published')

    // Reload: the published roster (with the manual edit) is what Monthly Roster shows.
    await reload()
    await renderApp(`/roster?month=${MONTH}`)
    await screen.findByRole('heading', { name: 'Monthly Roster' })
    expect(svc.plan.rosterPlanService.getMonth(MONTH)?.revision).toBe(1)
    expect(cell('Asha Rao', '2027-01-05').getAttribute('aria-label')).toMatch(/Brand Y/)
    expect(screen.getByRole('button', { name: /Scheduling conflicts/ }).textContent).toMatch(/Scheduling conflicts\s*0/)
  })

  it('shows why generation is impossible instead of failing silently', async () => {
    await loadWorld({ ...world(), employees: world().employees.map((e) => ({ ...e, status: 'inactive' as const })) })
    svc = await (await import('./fixtures')).importServices()
    const { user } = await renderApp(`/roster/generate?month=${MONTH}`)
    await screen.findByRole('heading', { name: 'Roster Generator', level: 1 })
    const button = screen.getByRole('button', { name: 'Generate Intelligent Roster' })
    if (!(button as HTMLButtonElement).disabled) await user.click(button)
    expect(await screen.findAllByText(/No active employee is mapped/)).not.toHaveLength(0)
    expect(svc.drafts.rosterDraftService.get(MONTH)).toBeUndefined()
  })
})

describe('Monthly Roster — editing, saving, export and print', () => {
  async function publishedMonth() {
    const result = svc.generator.generateRoster(svc.generator.defaultGeneratorConfig(MONTH), { ...world(), published: [] })
    svc.plan.rosterPlanService.saveMonth(MONTH, result.entries, { expectedRevision: null })
    await reload()
    return renderApp(`/roster?month=${MONTH}`)
  }

  it('edits a day, saves a new revision and keeps it after reload', async () => {
    const { user } = await publishedMonth()
    await screen.findByRole('heading', { name: 'Monthly Roster' })
    await user.click(cell('Dev Iyer', '2027-01-07'))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: /Weekly off/ }))
    await user.click(within(dialog).getByRole('button', { name: /^Apply/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(screen.getAllByRole('button', { name: 'Save roster' })[0])
    await waitFor(() => expect(svc.plan.rosterPlanService.getMonth(MONTH)?.revision).toBe(2))
    expect(svc.plan.rosterPlanService.getMonth(MONTH)!.entries.find((e) => e.employeeId === 'E4' && e.date === '2027-01-07')?.kind).toBe('weekly_off')

    await reload()
    await renderApp(`/roster?month=${MONTH}`)
    await screen.findByRole('heading', { name: 'Monthly Roster' })
    expect(cell('Dev Iyer', '2027-01-07').getAttribute('aria-label')).toMatch(/Weekly off/)
  })

  it('exports a valid Excel workbook and a CSV, and prints', async () => {
    const { user } = await publishedMonth()
    await screen.findByRole('heading', { name: 'Monthly Roster' })

    await user.click(screen.getByRole('button', { name: /Export/ }))
    await user.click(screen.getByRole('menuitem', { name: /Excel workbook/ }))
    await waitFor(() => expect(downloads).toHaveLength(1), { timeout: 15000 })
    const { default: ExcelJS } = await import('exceljs')
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await downloads[0].arrayBuffer())
    expect(wb.worksheets.map((s) => s.name)).toEqual(['Roster', 'Coverage', 'Daily summary', 'Legend'])
    const text: string[] = []
    wb.getWorksheet('Roster')!.eachRow((row) => row.eachCell((c) => text.push(String(c.value ?? ''))))
    expect(text.some((t) => t.includes('Asha Rao'))).toBe(true)

    await user.click(screen.getByRole('button', { name: /Export/ }))
    await user.click(screen.getByRole('menuitem', { name: /Roster CSV/ }))
    await waitFor(() => expect(downloads).toHaveLength(2))
    const csv = await downloads[1].text()
    expect(csv.split('\n').length).toBeGreaterThanOrEqual(5) // header + 4 employees
    expect(csv).toContain('Bilal Khan')

    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    await act(async () => {
      screen.getByRole('button', { name: 'Print' }).click()
    })
    expect(print).toHaveBeenCalledTimes(1)
  }, 30000)
})

/* ------------------------ Publishing validation (UI) ------------------------ */

type UserLike = ReturnType<typeof userEvent.setup>

/** Opens a cell and saves it as a shift on brand X · Support with the given shift. */
async function setShift(user: UserLike, name: string, date: string, shift: string) {
  await user.click(cell(name, date))
  const dialog = await screen.findByRole('dialog')
  const assign = within(dialog).queryByRole('radio', { name: /Assign shift/ })
  if (assign) await user.click(assign)
  await user.selectOptions(within(dialog).getByLabelText(/^Brand/), 'X')
  await user.selectOptions(within(dialog).getByLabelText(/^Process/), 'cs')
  await user.selectOptions(within(dialog).getByLabelText(/^Shift/), shift)
  await user.click(within(dialog).getByRole('button', { name: /^Apply/ }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

const validate = () =>
  svc.validation.validateRoster(MONTH, svc.plan.rosterPlanService.getMonth(MONTH)?.entries ?? [], world().employees, { brands: new Map(world().brands.map((b) => [b.id, b])) })

/** Puts an overlapping pair (night then morning) for Asha Rao into a list of entries, bypassing the editor. */
const withOverlap = (entries: RosterEntry[], night: string, morning: string) => [
  ...entries.filter((e) => !(e.employeeId === 'E1' && (e.date === night || e.date === morning))),
  shiftEntry('E1', night, 'X', 'cs', { shift: 'night' }),
  shiftEntry('E1', morning, 'X', 'cs', { shift: 'morning' }),
]

describe('publishing validation', () => {
  it('generator: flags an overlap live, blocks publishing, explains it, opens it, repairs it, then publishes', async () => {
    // Night shift Thu 7 Jan (ends 07:00) then morning shift Fri 8 Jan (starts 06:00), e.g. from an older draft.
    const cfg = svc.generator.defaultGeneratorConfig(MONTH)
    const result = svc.generator.generateRoster(cfg, { ...world(), published: [] })
    svc.drafts.rosterDraftService.saveGenerated({ month: MONTH, config: cfg, entries: withOverlap(result.entries, '2027-01-07', '2027-01-08'), stats: result.stats, basedOnRevision: null })
    await reload()
    const { user } = await renderApp(`/roster/generate?month=${MONTH}`)
    await screen.findByRole('region', { name: 'Draft status' }, { timeout: 5000 })

    // Highlighted in the calendar before any publish attempt.
    expect(cell('Asha Rao', '2027-01-08').getAttribute('aria-label')).toMatch(/conflict: .*overlaps/i)
    expect(cell('Asha Rao', '2027-01-07').getAttribute('aria-label')).toMatch(/warning: overlapping shift/)

    await user.click(screen.getAllByRole('button', { name: 'Publish roster' })[0])
    let dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Can’t publish January 2027 yet/)).toBeTruthy()
    const issues = within(dialog).getByRole('list', { name: 'Blocking issues' })
    expect(within(issues).getAllByRole('listitem')).toHaveLength(1)
    expect(issues.textContent).toMatch(/Overlapping shift: Asha Rao's Night shift on 7 Jan \(22:00–07:00\) overlaps the Morning shift on 8 Jan/)
    expect(issues.textContent).toMatch(/Suggestion: Change it to a .*General/)

    // "Open" jumps straight to the affected assignment.
    await user.click(within(issues).getByRole('button', { name: 'Open' }))
    dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Edit roster entry')).toBeTruthy()
    expect(within(dialog).getByText(/8 January 2027/)).toBeTruthy()
    expect(within(dialog).getByRole('list', { name: 'Validation results' }).textContent).toMatch(/Blocking: Overlaps Asha Rao's Night shift/)
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    // One-click repair, then publishing goes through.
    await user.click(screen.getAllByRole('button', { name: 'Publish roster' })[0])
    dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Remove 1 invalid entry' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(screen.getAllByRole('button', { name: 'Publish roster' })[0])
    dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByText(/Can’t publish/)).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Publish roster' }))
    await waitFor(() => expect(svc.plan.rosterPlanService.getMonth(MONTH)?.revision).toBe(1))
    expect(validate()).toEqual([])
  }, 30000)

  it('Monthly Roster: blocks saving an invalid stored roster and saves after the repair', async () => {
    const result = svc.generator.generateRoster(svc.generator.defaultGeneratorConfig(MONTH), { ...world(), published: [] })
    // Written straight to storage: the service itself refuses to save an invalid roster.
    localStorage.setItem(KEYS.roster, JSON.stringify({ [MONTH]: { month: MONTH, entries: withOverlap(result.entries, '2027-01-14', '2027-01-15'), savedAt: T, savedBy: 'x', revision: 1 } }))
    await reload()
    const { user } = await renderApp(`/roster?month=${MONTH}`)
    await screen.findByRole('heading', { name: 'Monthly Roster' })
    expect(cell('Asha Rao', '2027-01-15').getAttribute('aria-label')).toMatch(/conflict/)
    await setShift(user, 'Asha Rao', '2027-01-20', 'morning') // any edit enables saving

    await user.click(screen.getAllByRole('button', { name: 'Save roster' })[0])
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Can’t save January 2027 yet/)).toBeTruthy()
    expect(within(dialog).getByRole('list', { name: 'Blocking issues' }).textContent).toMatch(/Overlapping shift/)
    expect(svc.plan.rosterPlanService.getMonth(MONTH)?.revision).toBe(1) // nothing saved

    await user.click(within(dialog).getByRole('button', { name: 'Remove 1 invalid entry' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(screen.getAllByRole('button', { name: 'Save roster' })[0])
    await waitFor(() => expect(svc.plan.rosterPlanService.getMonth(MONTH)?.revision).toBe(2))
    expect(validate()).toEqual([])
    expect(svc.plan.rosterPlanService.getMonth(MONTH)!.entries.find((e) => e.employeeId === 'E1' && e.date === '2027-01-14')?.shift).toBe('night')
  }, 30000)

  it('the data layer re-validates every publish, whatever the UI checked', async () => {
    const { rosterPlanService, RosterValidationError } = svc.plan
    const bad = withOverlap([], '2027-01-14', '2027-01-15')
    expect(() => rosterPlanService.saveMonth(MONTH, bad)).toThrow(RosterValidationError)
    try {
      rosterPlanService.saveMonth(MONTH, [...bad, shiftEntry('E2', '2027-01-12', 'X', 'cs')]) // E2 is on approved leave
    } catch (err) {
      expect((err as InstanceType<typeof RosterValidationError>).violations.map((v) => v.code).sort()).toEqual(['leave', 'overlap'])
    }
    expect(rosterPlanService.getMonth(MONTH)).toBeUndefined()
    // A valid roster still publishes.
    expect(rosterPlanService.saveMonth(MONTH, [shiftEntry('E1', '2027-01-14', 'X', 'cs', { shift: 'night' })]).revision).toBe(1)
  })
})

describe('live conflict validation while editing', () => {
  beforeEach(async () => {
    const result = svc.generator.generateRoster(svc.generator.defaultGeneratorConfig(MONTH), { ...world(), published: [] })
    // Asha (usual shift: morning) is free on 14–15 Jan so each test sets those days itself.
    const entries = result.entries.filter((e) => !(e.employeeId === 'E1' && (e.date === '2027-01-14' || e.date === '2027-01-15')))
    svc.plan.rosterPlanService.saveMonth(MONTH, entries, { expectedRevision: null })
    await reload()
  })

  it('shows a blocking overlap with a suggestion the moment the shift is chosen, and clears it when fixed', async () => {
    const { user } = await renderApp(`/roster?month=${MONTH}`)
    await screen.findByRole('heading', { name: 'Monthly Roster' })
    await setShift(user, 'Asha Rao', '2027-01-14', 'night')

    await user.click(cell('Asha Rao', '2027-01-15'))
    const dialog = await screen.findByRole('dialog')
    const assign = within(dialog).queryByRole('radio', { name: /Assign shift/ })
    if (assign) await user.click(assign)
    await user.selectOptions(within(dialog).getByLabelText(/^Brand/), 'X')
    await user.selectOptions(within(dialog).getByLabelText(/^Process/), 'cs')
    await user.selectOptions(within(dialog).getByLabelText(/^Shift/), 'morning')
    const results = within(dialog).getByRole('list', { name: 'Validation results' })
    expect(results.textContent).toMatch(/Blocking: Overlaps Asha Rao's Night shift \(22:00–07:00\) on 14 Jan/)
    expect(results.textContent).toMatch(/Suggestion: Change it to a .*General \(09:00–18:00\)/)
    expect((within(dialog).getByRole('button', { name: /^Apply/ }) as HTMLButtonElement).disabled).toBe(true)

    // Re-validated immediately: a General shift starts after the night shift ends.
    await user.selectOptions(within(dialog).getByLabelText(/^Shift/), 'general')
    expect(within(dialog).queryByText(/Blocking:/)).toBeNull()
    expect(within(dialog).getByText(/usual shift is Morning/)).toBeTruthy() // non-blocking warning
    await user.click(within(dialog).getByRole('button', { name: /^Apply/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(cell('Asha Rao', '2027-01-15').getAttribute('aria-label')).not.toMatch(/conflict/)
  }, 30000)

  it('warns when an edit leaves a process short-staffed, and offers to reassign a conflicting shift', async () => {
    // E2 on approved leave 11–13 Jan; give them a shift anyway (stored data, e.g. leave approved after rostering).
    const saved = svc.plan.rosterPlanService.getMonth(MONTH)!
    localStorage.setItem(
      KEYS.roster,
      // Dev Iyer (mapped to X · Support) is left free that day.
      JSON.stringify({
        [MONTH]: { ...saved, entries: [...saved.entries.filter((e) => !((e.employeeId === 'E2' || e.employeeId === 'E4') && e.date === '2027-01-12')), shiftEntry('E2', '2027-01-12', 'X', 'cs')] },
      }),
    )
    await reload()
    const { user } = await renderApp(`/roster?month=${MONTH}`)
    await screen.findByRole('heading', { name: 'Monthly Roster' })
    expect(cell('Bilal Khan', '2027-01-12').getAttribute('aria-label')).toMatch(/conflict: .*approved leave/)

    await user.click(cell('Bilal Khan', '2027-01-12'))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/can’t be scheduled/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Give to Dev Iyer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(cell('Bilal Khan', '2027-01-12').getAttribute('aria-label')).not.toMatch(/conflict/)
    expect(cell('Dev Iyer', '2027-01-12').getAttribute('aria-label')).toMatch(/X · Support/)

    // Moving a needed shift away warns about the shortage it causes (non-blocking).
    const busy = svc.plan.rosterPlanService.getMonth(MONTH)!.entries.find((e) => e.kind === 'shift' && e.brandId === 'X' && e.processId === 'cs' && e.date === '2027-01-19')!
    const who = world().employees.find((e) => e.id === busy.employeeId)!.name
    await user.click(cell(who, '2027-01-19'))
    const d2 = await screen.findByRole('dialog')
    await user.click(within(d2).getByRole('radio', { name: /Weekly off/ }))
    expect(within(d2).getByText(/drops to \d of 2 required staff/)).toBeTruthy()
    expect((within(d2).getByRole('button', { name: /^Apply/ }) as HTMLButtonElement).disabled).toBe(false)
  }, 30000)
})

describe('partial regeneration (UI)', () => {
  it('regenerating one brand keeps the rest of the published roster and reports whole-month coverage', async () => {
    // Published roster with brand X staffed and brand Y left empty.
    const full = svc.generator.generateRoster(svc.generator.defaultGeneratorConfig(MONTH), { ...world(), published: [] })
    svc.plan.rosterPlanService.saveMonth(MONTH, full.entries.filter((e) => e.brandId !== 'Y'), { expectedRevision: null })
    await reload()
    const { user } = await renderApp(`/roster/generate?month=${MONTH}`)
    await screen.findByRole('heading', { name: 'Roster Generator', level: 1 })
    await user.click(screen.getByRole('checkbox', { name: /^Brand Y/ }))
    await user.click(screen.getByRole('button', { name: 'Generate Intelligent Roster' }))
    const confirm = await screen.findByRole('dialog').catch(() => null)
    if (confirm && within(confirm).queryByRole('button', { name: 'Regenerate' })) await user.click(within(confirm).getByRole('button', { name: 'Regenerate' }))
    await waitFor(() => expect(svc.drafts.rosterDraftService.get(MONTH)?.config.brandIds).toEqual(['Y']), { timeout: 5000 })

    const draft = svc.drafts.rosterDraftService.get(MONTH)!
    const published = svc.plan.rosterPlanService.getMonth(MONTH)!.entries
    // Brand X (outside the scope) is untouched; brand Y was regenerated.
    for (const e of published.filter((x) => x.brandId === 'X')) expect(draft.entries).toContainEqual(e)
    const before = new Set(published.map((e) => JSON.stringify(e)))
    const changed = draft.entries.filter((e) => !before.has(JSON.stringify(e)))
    expect(changed.length).toBeGreaterThan(0)
    expect(changed.every((e) => e.brandId === 'Y')).toBe(true)
    expect(draft.stats.removed).toEqual([])
    expect(hardConstraintViolations(svc, MONTH, draft.entries, world(), { allowCrossPod: true })).toEqual([])
    expect(await screen.findByText(/whole month \d+(\.\d)?%/)).toBeTruthy()
  }, 30000)
})
