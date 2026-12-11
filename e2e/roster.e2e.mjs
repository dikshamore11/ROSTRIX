/**
 * End-to-end tests of the Intelligent Roster Generator in a real browser.
 *
 *   npm run test:e2e        (builds, serves the production build, runs Chrome)
 *
 * Uses playwright-core with the locally installed Google Chrome (no browser
 * download). Set CHROME_PATH to use another Chromium-based browser.
 * Each run starts from the app's demo data in a fresh browser profile.
 * Artifacts (downloads, PDFs, failure screenshots) go to e2e/out/.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { SaxesParser } from 'saxes'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'e2e', 'out')
fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

const MONTH = '2027-01'
const DAYS = Array.from({ length: 31 }, (_, i) => `${MONTH}-${String(i + 1).padStart(2, '0')}`)
const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const weekday = (iso) => WD[new Date(`${iso}T00:00:00`).getDay()]
const nextDay = (iso) => {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/* --------------------------------- Harness --------------------------------- */

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

const server = await preview({ root: ROOT, preview: { port: 4174, strictPort: false }, logLevel: 'error' })
const BASE = server.resolvedUrls.local[0].replace(/\/$/, '')
const executablePath = process.env.CHROME_PATH
const browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true })
const page = await context.newPage()
const pageErrors = []
page.on('pageerror', (e) => pageErrors.push(e.message))
page.on('console', (m) => m.type() === 'error' && pageErrors.push(m.text()))
await page.addInitScript(() => {
  window.__prints = 0
  window.print = () => {
    window.__prints++
  }
})

let current = ''
const scenario = async (name, fn) => {
  current = name
  console.log(`\n── ${name}`)
  try {
    await fn()
  } catch (e) {
    check(`${name}: completed`, false, e.message.split('\n')[0])
    await page.screenshot({ path: path.join(OUT, `fail-${results.length}.png`) }).catch(() => {})
  }
}

const store = () =>
  page.evaluate(() => {
    const read = (k) => JSON.parse(localStorage.getItem(k) ?? 'null')
    return {
      employees: read('rostrix:employees:v2'),
      brands: read('rostrix:brands:v1'),
      processes: read('rostrix:processes:v1'),
      pods: read('rostrix:pods:v1'),
      leaves: read('rostrix:leaves:v1'),
      roster: read('rostrix:roster:v1') ?? {},
      drafts: read('rostrix:roster-drafts:v1') ?? {},
    }
  })
const toastText = async () => (await page.locator('[role=status]').allInnerTexts()).join(' | ')
const dialog = () => page.getByRole('dialog')
const draftBar = () => page.getByRole('region', { name: 'Draft status' })
const cellButton = (name, date) => page.getByRole('button', { name: new RegExp(`^${escape(name)}, ${date}:`) }).first()
const openCell = async (name, date) => {
  const c = cellButton(name, date)
  await c.scrollIntoViewIfNeeded()
  await c.click()
  await dialog().waitFor()
}
const closeDialog = async () => {
  await dialog().getByRole('button', { name: 'Cancel' }).click()
  await dialog().waitFor({ state: 'hidden' })
}

/** Independent check of every hard rule over a month's entries. */
function audit(s, entries) {
  const problems = []
  const people = new Map(s.employees.map((e) => [e.id, e]))
  const brands = new Map(s.brands.map((b) => [b.id, b]))
  const procs = new Map(s.processes.map((p) => [p.id, p]))
  const seen = new Set()
  const shifts = new Map()
  for (const e of entries.filter((x) => x.date.startsWith(MONTH))) {
    const k = `${e.employeeId}|${e.date}`
    if (seen.has(k)) problems.push(`duplicate ${k}`)
    seen.add(k)
    if (e.kind !== 'shift') continue
    const p = people.get(e.employeeId)
    const b = brands.get(e.brandId)
    if (!p || !b) {
      problems.push(`unknown employee/brand ${k}`)
      continue
    }
    const rule = b.processes.find((r) => r.processId === e.processId)
    if (b.status === 'paused') problems.push(`paused brand ${k}`)
    if (!rule) problems.push(`process not run ${k}`)
    if (procs.get(e.processId)?.status === 'inactive') problems.push(`inactive process ${k}`)
    if (!p.assignments.some((a) => a.brandId === e.brandId && a.processIds.includes(e.processId))) problems.push(`not mapped ${k}`)
    if (p.status === 'inactive' || e.date < p.joiningDate) problems.push(`unavailable ${k}`)
    if (p.weeklyOff.includes(weekday(e.date))) problems.push(`weekly off ${k}`)
    if (rule && !(rule.schedule ?? b.schedule).days.includes(weekday(e.date))) problems.push(`closed day ${k}`)
    if (s.leaves.some((l) => l.employeeId === e.employeeId && l.status === 'approved' && l.startDate <= e.date && e.date <= l.endDate)) problems.push(`approved leave ${k}`)
    shifts.set(k, e.shift ?? p.shift)
  }
  const end = { morning: 900, general: 1080, evening: 1380, night: 1860 }
  const start = { morning: 360, general: 540, evening: 840, night: 1320 }
  for (const [k, shift] of shifts) {
    const [id, date] = k.split('|')
    const next = shifts.get(`${id}|${nextDay(date)}`)
    if (next && end[shift] > 1440 + start[next]) problems.push(`overlap ${k}`)
  }
  return problems
}

/** Σ min(assigned, required) over every operating slot of the month (Republic Day = 26 Jan). */
function coverage(s, entries, brandFilter = () => true) {
  const count = new Map()
  for (const e of entries) if (e.kind === 'shift') count.set(`${e.brandId}|${e.processId}|${e.date}`, (count.get(`${e.brandId}|${e.processId}|${e.date}`) ?? 0) + 1)
  let required = 0
  let filled = 0
  for (const b of s.brands.filter((x) => x.status !== 'paused' && brandFilter(x))) {
    for (const r of b.processes) {
      if (s.processes.find((p) => p.id === r.processId)?.status === 'inactive' || r.minStaff <= 0) continue
      const sched = r.schedule ?? b.schedule
      for (const d of DAYS) {
        if (!sched.days.includes(weekday(d)) || (sched.holidayPolicy === 'closed' && d === '2027-01-26')) continue
        required += r.minStaff
        filled += Math.min(r.minStaff, count.get(`${b.id}|${r.processId}|${d}`) ?? 0)
      }
    }
  }
  return { required, filled }
}

const openSettings = async () => {
  const toggle = page.getByRole('button', { name: /Edit settings/ })
  if (await toggle.isVisible().catch(() => false)) await toggle.click()
}
const generate = async () => {
  await page.getByRole('button', { name: /^(Generate Intelligent Roster|Regenerate roster)$/ }).click()
  if (await dialog().isVisible({ timeout: 1000 }).catch(() => false)) await dialog().getByRole('button', { name: 'Regenerate' }).click()
  await draftBar().waitFor({ timeout: 30000 })
  await page.waitForTimeout(300)
}

/** Sets a cell to a shift (brand/process kept or first option) with the given shift timing. */
async function setShiftTiming(name, date, shift) {
  await openCell(name, date)
  const assign = dialog().getByRole('radio', { name: /Assign shift/ })
  if (await assign.count()) await assign.click()
  await dialog().locator('#roster-shift').selectOption(shift)
  await dialog().getByRole('button', { name: /^Apply/ }).click()
  await dialog().waitFor({ state: 'hidden' })
}

/* -------------------------------- Scenarios -------------------------------- */

await scenario('1–2 Open Monthly Roster and select month/year', async () => {
  await page.goto(`${BASE}/roster`, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: 'Monthly Roster' }).waitFor()
  await page.getByRole('combobox', { name: 'Year', exact: true }).selectOption('2027')
  await page.getByRole('combobox', { name: 'Month', exact: true }).selectOption('0')
  check('URL follows the selection', page.url().includes(`month=${MONTH}`), page.url())
  check('grid shows 31 days of January 2027', (await page.locator('button[aria-label^="Daily staffing summary for 2027-01-"]').count()) === 31)
})

await scenario('3–7 Full generation: rules, leave, weekly offs, coverage', async () => {
  await page.getByRole('link', { name: 'Generate Intelligent Roster' }).first().click()
  await page.getByRole('heading', { name: 'Roster Generator', exact: true }).first().waitFor()
  check('generator opens on the selected month', page.url().includes(`month=${MONTH}`))
  await generate()
  const s = await store()
  const draft = s.drafts[MONTH]
  check('draft generated', draft?.status === 'draft', `${draft?.entries.length} entries`)
  const problems = audit(s, draft.entries)
  check('no hard-rule violations (mapping, leave, weekly off, calendars)', problems.length === 0, problems.slice(0, 3).join('; '))
  check('no duplicate or overlapping assignments', !problems.some((p) => /duplicate|overlap/.test(p)))
  check('scenario contains approved leave in the month', s.leaves.some((l) => l.status === 'approved' && l.startDate <= DAYS[30] && l.endDate >= DAYS[0]))
  const cov = coverage(s, draft.entries)
  check('required headcount matches independent calculation', cov.required === draft.stats.required, `${cov.required} vs ${draft.stats.required}`)
  check('filled positions match independent calculation', cov.filled === draft.stats.filled, `${cov.filled} vs ${draft.stats.filled}`)
  const pct = Math.round((draft.stats.filled / draft.stats.required) * 1000) / 10
  check('coverage % shown in the UI', (await page.locator('main').innerText()).includes(`${pct}%`), `${pct}%`)
  // Leave and weekly-off cells are displayed as such and can't be scheduled.
  const leaveOwner = s.leaves.find((l) => l.status === 'approved' && l.startDate <= DAYS[30] && l.endDate >= DAYS[0])
  const leaveDay = DAYS.find((d) => d >= leaveOwner.startDate && d <= leaveOwner.endDate)
  const leavePerson = s.employees.find((e) => e.id === leaveOwner.employeeId)
  if (leavePerson.status !== 'inactive' && leaveDay >= leavePerson.joiningDate) {
    await page.getByRole('combobox', { name: /Rows/ }).selectOption('all').catch(() => {})
    await openCell(leavePerson.name, leaveDay)
    check('approved-leave day is locked in the editor', await dialog().getByText('This day can’t be scheduled').isVisible())
    await closeDialog()
  }
  const offPerson = s.employees.find((e) => e.status === 'active' && e.weeklyOff.length && e.assignments.length)
  const offDay = DAYS.find((d) => offPerson.weeklyOff.includes(weekday(d)))
  await openCell(offPerson.name, offDay)
  check('weekly-off day is locked in the editor', await dialog().getByText('This day can’t be scheduled').isVisible())
  await closeDialog()
})

let edited
await scenario('8–9 Edit, save draft, reload', async () => {
  const s = await store()
  const people = new Map(s.employees.map((e) => [e.id, e]))
  const target = s.drafts[MONTH].entries.find((e) => e.kind === 'shift' && e.date >= `${MONTH}-05` && people.get(e.employeeId).assignments.reduce((n, a) => n + a.processIds.length, 0) >= 2)
  const person = people.get(target.employeeId)
  const alt = person.assignments.flatMap((a) => a.processIds.map((p) => ({ brandId: a.brandId, processId: p }))).find((o) => o.brandId !== target.brandId || o.processId !== target.processId)
  edited = { ...target, ...alt, name: person.name }
  await openCell(person.name, target.date)
  await dialog().locator('#roster-brand').selectOption(alt.brandId)
  await dialog().locator('#roster-process').selectOption(alt.processId)
  await dialog().getByRole('button', { name: /^Apply/ }).click()
  await dialog().waitFor({ state: 'hidden' })
  check('edited cell shows the new brand', (await cellButton(person.name, target.date).getAttribute('aria-label')).includes(s.brands.find((b) => b.id === alt.brandId).name))
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.waitForTimeout(300)
  const saved = (await store()).drafts[MONTH].entries.find((e) => e.employeeId === target.employeeId && e.date === target.date)
  check('draft saved with the manual edit', saved?.brandId === alt.brandId && saved?.source === 'manual')
  check('saving a draft does not publish', !(await store()).roster[MONTH])
  await page.reload({ waitUntil: 'networkidle' })
  await draftBar().waitFor()
  const after = (await store()).drafts[MONTH].entries.find((e) => e.employeeId === target.employeeId && e.date === target.date)
  check('draft and edit survive a refresh', after?.brandId === alt.brandId && (await page.getByText('Draft roster — not published').isVisible()))
})

let conflictPair
/** Rewrites one employee's draft shifts in storage (bypassing the editor) and reloads the generator. */
const putDraftShifts = async (employeeId, shifts) => {
  await page.evaluate(
    ([month, id, next]) => {
      const drafts = JSON.parse(localStorage.getItem('rostrix:roster-drafts:v1'))
      drafts[month].entries = drafts[month].entries.map((e) => (e.employeeId === id && next[e.date] ? { ...e, shift: next[e.date] } : e))
      localStorage.setItem('rostrix:roster-drafts:v1', JSON.stringify(drafts))
    },
    [MONTH, employeeId, shifts],
  )
  await page.reload({ waitUntil: 'networkidle' })
  await draftBar().waitFor()
}

await scenario('Live conflict validation while editing', async () => {
  const s = await store()
  const entries = s.drafts[MONTH].entries
  const people = new Map(s.employees.map((e) => [e.id, e]))
  // Two consecutive working days for one employee (not the edited cell).
  const first = entries.find(
    (e) =>
      e.kind === 'shift' &&
      e.date >= `${MONTH}-10` &&
      e.employeeId !== edited.employeeId &&
      entries.some((n) => n.kind === 'shift' && n.employeeId === e.employeeId && n.date === nextDay(e.date)),
  )
  conflictPair = { first, name: people.get(first.employeeId).name }
  await putDraftShifts(first.employeeId, { [first.date]: 'night', [nextDay(first.date)]: 'general' })

  await openCell(conflictPair.name, nextDay(first.date))
  await dialog().locator('#roster-shift').selectOption('morning')
  const results = dialog().getByRole('list', { name: 'Validation results' })
  const text = (await results.innerText()).replace(/\s+/g, ' ')
  check('editor flags the overlap as soon as the shift is chosen', /Blocking: Overlaps .*Night shift/.test(text), text.slice(0, 140))
  check('editor suggests a resolution', /Suggestion: Change it to a/.test(text))
  check('apply is disabled while a blocking error remains', await dialog().getByRole('button', { name: /^Apply/ }).isDisabled())
  await dialog().locator('#roster-shift').selectOption('general')
  check('re-validated immediately after the change', !(await dialog().getByText(/^Blocking:/).count()) && (await dialog().getByRole('button', { name: /^Apply/ }).isEnabled()))
  await closeDialog()
})

await scenario('Publishing restriction: overlapping shifts block publishing', async () => {
  const { first, name } = conflictPair
  // An overlap that reached the data without the editor (e.g. an older draft).
  await putDraftShifts(first.employeeId, { [first.date]: 'night', [nextDay(first.date)]: 'morning' })
  const label = await cellButton(name, nextDay(first.date)).getAttribute('aria-label')
  check('overlapping cell highlighted with its reason', /conflict: .*overlaps/i.test(label), label)
  check('earlier shift marked with a warning', /warning: overlapping shift/.test(await cellButton(name, first.date).getAttribute('aria-label')))
  await page.getByRole('button', { name: 'Publish roster' }).first().click()
  await dialog().waitFor()
  check('publish is blocked with an explanation', await dialog().getByText(/Can’t publish January 2027 yet/).isVisible())
  const list = dialog().getByRole('list', { name: 'Blocking issues' })
  const text = await list.innerText()
  check('blocking issue explains the overlap', /Overlapping shift/.test(text) && text.includes(name), text.replace(/\s+/g, ' ').slice(0, 160))
  await list.getByRole('button', { name: 'Open' }).first().click()
  await dialog().getByText('Edit roster entry').waitFor()
  check('"Open" jumps to the affected assignment', (await dialog().innerText()).includes(name))
  await closeDialog()
  check('nothing was published', !(await store()).roster[MONTH])
  await page.getByRole('button', { name: 'Publish roster' }).first().click()
  await dialog().getByRole('button', { name: /^Remove 1 invalid entr/ }).click()
  await dialog().waitFor({ state: 'hidden' })
  check('repair removes only the invalid entry', !(await page.getByText(/Can’t publish/).count()))
})

let revision
await scenario('9 Publish after validation passes', async () => {
  await page.getByRole('button', { name: 'Publish roster' }).first().click()
  await dialog().waitFor()
  check('no blocking issues remain', !(await dialog().getByText(/Can’t publish/).count()))
  await dialog().getByRole('button', { name: 'Publish roster' }).click()
  await dialog().waitFor({ state: 'hidden' })
  const s = await store()
  revision = s.roster[MONTH]?.revision
  check('published as revision 1', revision === 1)
  check('published roster passes the rule audit', audit(s, s.roster[MONTH].entries).length === 0, audit(s, s.roster[MONTH].entries).slice(0, 3).join('; '))
  check('publish toast', /published/i.test(await toastText()))
})

await scenario('Partial regeneration: one brand', async () => {
  const before = await store()
  const brand = before.brands.find((b) => b.status !== 'paused' && b.id !== edited.brandId)
  await openSettings()
  await page.getByRole('checkbox', { name: new RegExp(`^${escape(brand.name)}`) }).click()
  await generate()
  const s = await store()
  const draft = s.drafts[MONTH]
  check('draft scoped to the selected brand', JSON.stringify(draft.config.brandIds) === JSON.stringify([brand.id]))
  const published = before.roster[MONTH].entries
  const outside = published.filter((e) => e.kind === 'shift' && e.brandId !== brand.id)
  const removed = new Set(draft.stats.removed.map((r) => `${r.employeeId}|${r.date}`))
  const kept = outside.filter((e) => !removed.has(`${e.employeeId}|${e.date}`))
  const missing = kept.filter((e) => !draft.entries.some((d) => JSON.stringify(d) === JSON.stringify(e)))
  check('valid assignments outside the scope preserved exactly', missing.length === 0, `${kept.length} kept, ${missing.length} missing`)
  check('no valid entry silently dropped', draft.stats.removed.every((r) => r.reason), `${draft.stats.removed.length} removed with reasons`)
  const changed = draft.entries.filter((e) => !published.some((p) => JSON.stringify(p) === JSON.stringify(e)))
  check('only the selected brand changed', changed.every((e) => e.kind !== 'shift' || e.brandId === brand.id), `${changed.length} changed`)
  const problems = audit(s, draft.entries)
  check('scoped draft has no violations, duplicates or overlaps', problems.length === 0, problems.slice(0, 3).join('; '))
  const whole = coverage(s, draft.entries)
  const shown = await page.locator('main').innerText()
  check('whole-month coverage reported', /whole month \d+(\.\d)?%/.test(shown) && shown.includes(`${whole.filled}/${whole.required}`), `${whole.filled}/${whole.required}`)
  // Edited manual entry from the full draft (if outside this brand) is still there.
  if (edited.brandId !== brand.id) check('earlier manual edit preserved', draft.entries.some((e) => e.employeeId === edited.employeeId && e.date === edited.date && e.brandId === edited.brandId))
  await page.getByRole('button', { name: 'Publish roster' }).first().click()
  await dialog().getByRole('button', { name: 'Publish roster' }).click()
  await dialog().waitFor({ state: 'hidden' })
  check('scoped draft publishes as revision 2', (await store()).roster[MONTH].revision === 2)
})

await scenario('Invalid assignment: leave approved after publishing', async () => {
  const s = await store()
  const published = s.roster[MONTH].entries
  const startRevision = s.roster[MONTH].revision
  // A shift on a brand-process-day staffed exactly at its minimum, so losing it opens a real gap.
  const staffed = (e) => published.filter((x) => x.kind === 'shift' && x.brandId === e.brandId && x.processId === e.processId && x.date === e.date).length
  const minOf = (e) => s.brands.find((b) => b.id === e.brandId).processes.find((r) => r.processId === e.processId).minStaff
  const victim = published.find((e) => e.kind === 'shift' && e.date >= `${MONTH}-18` && e.date !== `${MONTH}-26` && staffed(e) === minOf(e))
  const person = s.employees.find((e) => e.id === victim.employeeId)
  const openSlots = async () => Number((await page.getByRole('button', { name: /Unassigned shifts/ }).innerText()).match(/(\d+) open coverage slot/)?.[1])
  await page.goto(`${BASE}/roster?month=${MONTH}`, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: 'Monthly Roster' }).waitFor()
  const slotsBefore = await openSlots()
  // Another tab approves leave for that day.
  await page.evaluate(
    ([leave]) => {
      const list = JSON.parse(localStorage.getItem('rostrix:leaves:v1'))
      list.push(leave)
      localStorage.setItem('rostrix:leaves:v1', JSON.stringify(list))
    },
    [{ id: 'LV-E2E', employeeId: person.id, typeId: s.leaves[0].typeId, startDate: victim.date, endDate: victim.date, days: 1, reason: 'E2E', status: 'approved', requestedAt: new Date().toISOString(), decidedAt: new Date().toISOString() }],
  )
  await page.goto(`${BASE}/roster?month=${MONTH}`, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: 'Monthly Roster' }).waitFor()
  check('Monthly Roster flags the conflict', /Scheduling conflicts\s*1/.test(await page.getByRole('button', { name: /Scheduling conflicts/ }).innerText()))
  const slotsAfter = await openSlots()
  check('the lost shift is identified as a new coverage gap', slotsAfter === slotsBefore + 1, `open slots ${slotsBefore} → ${slotsAfter}`)
  check('the conflicting cell names the leave', /conflict: .*approved leave/i.test(await cellButton(person.name, victim.date).getAttribute('aria-label')))
  await page.goto(`${BASE}/roster?month=${MONTH}&view=coverage&date=${victim.date}`, { waitUntil: 'networkidle' })
  const brandName = s.brands.find((b) => b.id === victim.brandId).name
  const covText = (await page.locator('main').innerText()).replace(/\s+/g, ' ')
  check('coverage view lists the understaffed brand process', covText.includes(brandName) && /Staffing shortage/.test(covText), brandName)
  await page.goto(`${BASE}/roster?month=${MONTH}`, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: 'Monthly Roster' }).waitFor()
  // Make an unrelated edit, then try to save.
  const other = published.find((e) => e.kind === 'shift' && e.date === `${MONTH}-21` && e.employeeId !== person.id)
  await openCell(s.employees.find((e) => e.id === other.employeeId).name, other.date)
  await dialog().getByRole('radio', { name: /Weekly off/ }).click()
  await dialog().getByRole('button', { name: /^Apply/ }).click()
  await dialog().waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Save roster' }).first().click()
  await dialog().waitFor()
  check('saving is blocked with an explanation', await dialog().getByText(/Can’t save January 2027 yet/).isVisible())
  const text = await dialog().getByRole('list', { name: 'Blocking issues' }).innerText()
  check('blocking issue names the approved leave', /Approved leave/.test(text) && text.includes(person.name), text.replace(/\s+/g, ' ').slice(0, 160))
  check('nothing saved while blocked', (await store()).roster[MONTH].revision === startRevision)
  await dialog().getByRole('button', { name: /^Remove 1 invalid entr/ }).click()
  await dialog().waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Save roster' }).first().click()
  await page.waitForTimeout(400)
  const after = await store()
  check('saves after the repair as a new revision', after.roster[MONTH].revision === startRevision + 1, `revision ${after.roster[MONTH].revision}`)
  check('saved roster passes the rule audit', audit(after, after.roster[MONTH].entries).length === 0)
  check('unrelated edit kept', after.roster[MONTH].entries.find((e) => e.employeeId === other.employeeId && e.date === other.date)?.kind === 'weekly_off')
})

await scenario('Roster views: company, pod, brand, process and employee', async () => {
  const s = await store()
  const published = s.roster[MONTH].entries
  const withEntries = new Set(published.map((e) => e.employeeId))
  const people = s.employees.filter((e) => e.status !== 'inactive' || withEntries.has(e.id))
  const probe = `${MONTH}-12`
  const namesOnProbe = async () => {
    const labels = await page.getByRole('button', { name: new RegExp(`, ${probe}:`) }).evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))
    return new Set(labels.map((l) => l.split(`, ${probe}:`)[0]))
  }
  const view = async (v, extra = '') => {
    await page.goto(`${BASE}/roster?month=${MONTH}${v ? `&view=${v}` : ''}${extra}`, { waitUntil: 'networkidle' })
    await page.getByRole('heading', { name: 'Monthly Roster' }).waitFor()
    await page.getByRole('combobox', { name: /Rows/ }).selectOption('all').catch(() => {})
  }

  // Company-wide: every rostered employee on one calendar.
  await view('')
  const all = await namesOnProbe()
  check('company-wide calendar lists every employee', people.every((p) => all.has(p.name)), `${all.size}/${people.length} employees`)

  const text = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ')
  await view('pods')
  const podsText = await text()
  check('pod-wise view groups by every pod', s.pods.every((p) => podsText.includes(p.name)), s.pods.map((p) => p.name).join(', '))
  await view('brands')
  const brandsText = await text()
  const active = s.brands.filter((b) => b.status === 'active')
  check('brand-wise view shows every active brand', active.every((b) => brandsText.includes(b.name)), `${active.length} brands`)
  await view('processes')
  const procText = await text()
  check('process-wise view shows every process', s.processes.every((p) => procText.includes(p.name)), s.processes.map((p) => p.shortName).join(', '))

  // Filters narrow each view to the right people / brand / process.
  const pod = s.pods[0]
  await view('', `&pod=${pod.id}`)
  const inPod = await namesOnProbe()
  check('pod filter shows only that pod’s employees', inPod.size > 0 && [...inPod].every((n) => s.employees.find((e) => e.name === n)?.podId === pod.id), `${pod.name}: ${inPod.size}`)
  const brand = active[0]
  await view('', `&brand=${brand.id}`)
  const inBrand = await namesOnProbe()
  check('brand filter shows only employees mapped to the brand', inBrand.size > 0 && [...inBrand].every((n) => s.employees.find((e) => e.name === n)?.assignments.some((a) => a.brandId === brand.id)), `${brand.name}: ${inBrand.size}`)
  const proc = s.processes[0]
  await view('', `&process=${proc.id}`)
  const inProc = await namesOnProbe()
  check('process filter shows only employees on the process', inProc.size > 0 && [...inProc].every((n) => s.employees.find((e) => e.name === n)?.assignments.some((a) => a.processIds.includes(proc.id))), `${proc.name}: ${inProc.size}`)

  // Employee-wise: per-employee month strip and the employee's own profile.
  await view('employees')
  const person = people.find((p) => published.some((e) => e.employeeId === p.id && e.kind === 'shift'))
  check('employee-wise view shows each person’s month', await page.getByRole('list', { name: `${person.name} daily assignments` }).first().isVisible())
  await page.goto(`${BASE}/employees/${person.id}?tab=availability`, { waitUntil: 'networkidle' })
  await page.getByRole('tabpanel').waitFor()
  check('employee profile shows their roster availability', (await page.getByRole('tabpanel').innerText()).length > 50, person.name)
  await page.goto(`${BASE}/roster?month=${MONTH}`, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: 'Monthly Roster' }).waitFor()
})

await scenario('10 Export and print', async () => {
  const exportExcel = async (label, minRows = 30) => {
    await page.getByRole('button', { name: 'Export' }).click()
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.getByRole('menuitem', { name: /Excel workbook/ }).click()])
    const file = path.join(OUT, `${label}-${dl.suggestedFilename()}`)
    await dl.saveAs(file)
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(fs.readFileSync(file))
    const names = wb.worksheets.map((w) => w.name)
    let rows = 0
    wb.getWorksheet('Roster').eachRow(() => rows++)
    check(`${label}: Excel workbook valid`, names.join() === 'Roster,Coverage,Daily summary,Legend' && rows > minRows, `${names.join(', ')} · ${rows} rows`)
    // A real XLSX is a zip package with the OOXML content-types part.
    const bytes = fs.readFileSync(file)
    check(`${label}: file is an XLSX zip package`, dl.suggestedFilename().endsWith('.xlsx') && bytes.subarray(0, 2).toString() === 'PK' && bytes.includes('[Content_Types].xml'), `${bytes.length} bytes`)
    // Independent of ExcelJS: every OOXML part Excel needs is present and every XML part is well-formed.
    const zip = await JSZip.loadAsync(bytes)
    const required = ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', ...[1, 2, 3, 4].map((i) => `xl/worksheets/sheet${i}.xml`)]
    const missing = required.filter((p) => !zip.file(p))
    const malformed = []
    for (const name of Object.keys(zip.files).filter((n) => /\.(xml|rels|vml)$/.test(n))) {
      try {
        const parser = new SaxesParser()
        parser.write(await zip.file(name).async('string')).close()
      } catch (e) {
        malformed.push(`${name}: ${e.message}`)
      }
    }
    check(`${label}: all workbook parts present and well-formed XML`, missing.length === 0 && malformed.length === 0, [...missing.map((m) => `missing ${m}`), ...malformed].join('; ') || `${Object.keys(zip.files).length} parts`)
  }
  await exportExcel('monthly-roster')
  await page.getByRole('button', { name: 'Export' }).click()
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /Roster CSV/ }).click()])
  await csv.saveAs(path.join(OUT, csv.suggestedFilename()))
  check('Roster CSV exported', fs.readFileSync(path.join(OUT, csv.suggestedFilename()), 'utf8').split('\n').length > 30)
  await page.getByRole('button', { name: 'Print' }).click()
  check('Print opens the print dialog', (await page.evaluate(() => window.__prints)) === 1)
  await page.emulateMedia({ media: 'print' })
  await page.pdf({ path: path.join(OUT, 'monthly-roster.pdf'), landscape: true, format: 'A4' })
  check('print layout renders without app chrome', fs.statSync(path.join(OUT, 'monthly-roster.pdf')).size > 20000 && !(await page.locator('text=Collapse sidebar').isVisible()))
  await page.emulateMedia({ media: 'screen' })
  await page.goto(`${BASE}/roster/generate?month=${MONTH}`, { waitUntil: 'networkidle' })
  await draftBar().waitFor()
  // The generator exports the rows in view (in-scope employees of the last, brand-scoped run).
  await exportExcel('generator', 3)
})

await scenario('11 Persistence across a fresh browser tab', async () => {
  const before = await store()
  const tab = await context.newPage()
  await tab.goto(`${BASE}/roster?month=${MONTH}`, { waitUntil: 'networkidle' })
  await tab.getByRole('heading', { name: 'Monthly Roster' }).waitFor()
  const roster = await tab.evaluate(() => JSON.parse(localStorage.getItem('rostrix:roster:v1')))
  check('published roster identical after reload', JSON.stringify(roster[MONTH]) === JSON.stringify(before.roster[MONTH]), `revision ${roster[MONTH]?.revision}`)
  await tab.close()
})

check('no uncaught page or console errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' || '))
await browser.close()
await new Promise((resolve) => server.httpServer.close(resolve))

const failed = results.filter((r) => !r.ok)
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2))
console.log(`\n${results.length - failed.length}/${results.length} checks passed${failed.length ? ` — ${failed.length} failed (last scenario: ${current})` : ''}`)
process.exit(failed.length ? 1 : 0)
