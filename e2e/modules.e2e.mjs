/**
 * End-to-end tests of Analytics, Reports and Settings in a real browser,
 * plus a smoke test of every existing module and responsive layouts.
 *
 *   npm run test:e2e        (runs this after the roster suite)
 *
 * Uses playwright-core with the locally installed Google Chrome.
 * Artifacts (downloads, screenshots) go to e2e/out/modules/.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'e2e', 'out', 'modules')
fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

const server = await preview({ root: ROOT, preview: { port: 4175, strictPort: false }, logLevel: 'error' })
const BASE = server.resolvedUrls.local[0].replace(/\/$/, '')
const executablePath = process.env.CHROME_PATH
const browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true })
const page = await context.newPage()
const pageErrors = []
page.on('pageerror', (e) => pageErrors.push(e.message))
// ERR_NETWORK_CHANGED is the OS switching networks mid-run, not an app error.
page.on('console', (m) => m.type() === 'error' && !m.text().includes('ERR_NETWORK_CHANGED') && pageErrors.push(m.text()))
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
    await page.screenshot({ path: path.join(OUT, `fail-${results.length}.png`), fullPage: true }).catch(() => {})
  }
}

const go = async (p) => {
  await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle' })
}
const toastText = async () => (await page.locator('[role=status]').allInnerTexts()).join(' | ')
const download = async (trigger) => {
  const [d] = await Promise.all([page.waitForEvent('download'), trigger()])
  const file = path.join(OUT, d.suggestedFilename())
  await d.saveAs(file)
  return { name: d.suggestedFilename(), text: fs.readFileSync(file, 'utf8') }
}
const settings = () => page.evaluate(() => JSON.parse(localStorage.getItem('rostrix:settings:v1') ?? 'null'))
const saveBar = () => page.getByRole('button', { name: 'Save changes' })

/* -------------------------------- Analytics -------------------------------- */

await scenario('Analytics', async () => {
  await go('/analytics')
  await page.getByRole('heading', { name: 'Analytics', level: 1 }).waitFor()
  for (const label of ['Total employees', 'Active employees', 'Absent per day', 'Utilisation']) {
    check(`KPI "${label}" shown`, await page.getByRole('button', { name: new RegExp(`^${label}:`) }).isVisible())
  }
  const total = await page.getByRole('button', { name: /^Total employees:/ }).getAttribute('aria-label')
  check('total employees computed from data', /: \d+\./.test(total) && !/: 0\./.test(total), total)
  await page.waitForSelector('.recharts-surface')
  check('charts rendered', (await page.locator('.recharts-surface').count()) >= 4, `${await page.locator('.recharts-surface').count()} charts`)
  for (const title of ['Attendance trend', 'Monthly attendance', 'Staffing coverage', 'Workforce distribution', 'Leave statistics']) {
    check(`panel "${title}" shown`, await page.getByRole('heading', { name: title }).isVisible())
  }

  // Tooltip on hover.
  const bar = page.locator('.recharts-wrapper').first()
  const box = await bar.boundingBox()
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5)
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.55, { steps: 5 })
  await page.waitForTimeout(300)
  check('chart tooltip appears on hover', await page.locator('.recharts-tooltip-wrapper').first().isVisible())

  // Range presets.
  await page.getByRole('button', { name: '7 days', exact: true }).click()
  check('7-day preset updates URL', page.url().includes('range=7d'))
  const daily = await page.getByText(/Daily person-days/).isVisible()
  await page.getByRole('button', { name: '3 months', exact: true }).click()
  await page.waitForTimeout(300)
  const weekly = await page.getByText(/Weekly person-days/).isVisible()
  check('3-month range buckets weekly', daily && weekly, `daily=${daily} weekly=${weekly} url=${page.url()}`)

  // Custom range validation.
  await page.getByRole('button', { name: 'Custom', exact: true }).click()
  const [from, to] = [page.getByLabel('From', { exact: true }), page.getByLabel('To', { exact: true })]
  await from.fill('2026-12-01')
  await to.fill('2026-11-01')
  const rangeAlert = await page.getByRole('alert').filter({ hasText: 'on or after' }).waitFor({ timeout: 3000 }).then(() => true, () => false)
  check('invalid custom range explained', rangeAlert && page.url().includes('from=2026-12-01'), page.url())
  await to.fill('2026-12-09')
  const cleared = await page.getByRole('alert').filter({ hasText: 'on or after' }).waitFor({ state: 'hidden', timeout: 3000 }).then(() => true, () => false)
  check('valid custom range applied', cleared && page.url().includes('from=2026-12-01&to=2026-12-09'), page.url())

  // Pod / brand filters.
  const before = await page.getByRole('button', { name: /^Total employees:/ }).getAttribute('aria-label')
  const pod = page.getByLabel('Pod', { exact: true })
  const podValue = await pod.locator('option').nth(1).getAttribute('value')
  await pod.selectOption(podValue)
  await page.waitForFunction((b) => document.querySelector('[aria-label^="Total employees:"]')?.getAttribute('aria-label') !== b, before)
  const after = await page.getByRole('button', { name: /^Total employees:/ }).getAttribute('aria-label')
  check('pod filter narrows the workforce', before !== after && page.url().includes(`pod=${podValue}`), `${before} → ${after}`)
  const brandOpts = await page.getByLabel('Brand', { exact: true }).locator('option').count()
  check('brand options limited to the pod', brandOpts >= 2)

  // Distribution tabs.
  await page.getByRole('tab', { name: /Brands/ }).click()
  check('distribution tab switches', (await page.getByRole('tab', { name: /Brands/ }).getAttribute('aria-selected')) === 'true')

  // Filters survive a refresh (kept in the URL).
  await page.reload({ waitUntil: 'networkidle' })
  check('filters persist after refresh', (await page.getByLabel('Pod', { exact: true }).inputValue()) === podValue)

  const csv = await download(() => page.getByRole('button', { name: 'Export CSV' }).click())
  check('analytics CSV exported', csv.text.includes('Attendance rate %') && csv.text.split('\n').length > 10, csv.name)
  await page.getByRole('button', { name: 'Reset filters' }).click()
  check('reset filters clears the URL', !page.url().includes('pod='))
})

/* --------------------------------- Reports --------------------------------- */

await scenario('Reports', async () => {
  await go('/reports')
  await page.getByRole('heading', { name: 'Reports', level: 1 }).waitFor()
  const placeholder = (await page.getByText(/Coming soon|under construction/i).count()) > 0
  check('reports page is not the "Coming soon" placeholder', !placeholder)
  const types =['Employee directory', 'Monthly roster', 'Attendance', 'Leave', 'Brand staffing', 'Process staffing']
  for (const t of types) {
    await page.getByRole('radio', { name: new RegExp(`^${t}`) }).click()
    const heading = page.getByRole('heading', { name: `${t} report` })
    await heading.waitFor()
    const rows = await page.locator('table:visible tbody tr').count()
    check(`${t} report previews data`, rows > 0, `${rows} rows on first page`)
  }

  await page.getByRole('radio', { name: /^Employee directory/ }).click()
  await page.getByRole('heading', { name: 'Employee directory report' }).waitFor()
  // Sort by name (asc, desc).
  const names = async () => page.locator('table:visible tbody tr td:nth-child(2)').allInnerTexts()
  await page.getByRole('button', { name: 'Name', exact: true }).click()
  const asc = await names()
  await page.getByRole('button', { name: 'Name', exact: true }).click()
  const desc = await names()
  check('columns sort both ways', JSON.stringify(asc) === JSON.stringify([...asc].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))) && asc[0] !== desc[0], `${asc.slice(0, 4).join(', ')} / ${desc[0]}`)

  // Search.
  const first = asc[0]
  await page.getByLabel('Search report rows').fill(first)
  check('search filters the rows', (await page.locator('table:visible tbody tr').count()) >= 1 && (await names()).every((n) => n.includes(first)))
  await page.getByLabel('Search report rows').fill('zzzz-no-match')
  check('search with no match shows an empty state', await page.getByText('No matching rows').isVisible())
  await page.getByRole('button', { name: 'Clear search' }).click()

  // Status filter + pagination.
  const pages = await page.getByRole('navigation', { name: 'Pagination' }).innerText()
  check('pagination shown', /Showing\s+1–15/.test(pages), pages.split('\n')[0])
  await page.getByLabel('Status', { exact: true }).selectOption('inactive')
  const statuses = await page.locator('table:visible tbody tr td:nth-child(6)').allInnerTexts()
  check('status filter applied', statuses.length > 0 && statuses.every((s) => s === 'Inactive'), `${statuses.length} inactive`)
  await page.getByRole('button', { name: 'Clear filters' }).click()

  // Export + history.
  const csv = await download(() => page.getByRole('button', { name: 'Export CSV' }).click())
  check('report CSV exported with header block', csv.text.replace(/^\uFEFF/, '').startsWith('Employee directory report') && csv.text.includes('Weekly off'), csv.name)
  const lines = csv.text.split(/\r?\n/)
  const firstRow = lines[lines.findIndex((l) => l.startsWith('ID,Name')) + 1] ?? ''
  check('CSV follows the on-screen sort', firstRow.includes(desc[0]), firstRow.slice(0, 40))
  check('export logged to history', (await page.getByText('Employee directory report', { exact: true }).count()) >= 2)

  // Leave report with period validation.
  await page.getByRole('radio', { name: /^Leave/ }).click()
  await page.getByLabel('From', { exact: true }).fill('2026-12-20')
  await page.getByLabel('To', { exact: true }).fill('2026-12-01')
  check('invalid report period explained', await page.getByRole('alert').filter({ hasText: 'on or after' }).isVisible())
  await page.getByRole('button', { name: '3 months' }).click()
  await page.getByRole('heading', { name: 'Leave report' }).waitFor()
  await page.getByRole('button', { name: 'Print', exact: true }).last().click()
  check('print opens the print dialog', (await page.evaluate(() => window.__prints)) === 1)
  await page.emulateMedia({ media: 'print' })
  const printVisible = await page.locator('h1', { hasText: 'Leave report' }).isVisible()
  const chromeHidden = !(await page.getByRole('radiogroup', { name: 'Report type' }).isVisible())
  await page.pdf({ path: path.join(OUT, 'leave-report.pdf'), format: 'A4' })
  check('print layout shows the letterhead and hides controls', printVisible && chromeHidden)
  await page.emulateMedia({ media: 'screen' })

  // History persists and re-runs.
  await page.reload({ waitUntil: 'networkidle' })
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem('rostrix:report-history:v1')))
  check('history storage shown honestly (browser only, no cloud configured)', /this browser only/.test(await page.getByRole('status', { name: 'History storage' }).innerText()))
  check('history persists after refresh', history.length === 2 && history[0].action === 'print', history.map((h) => `${h.title}/${h.action}`).join(', '))
  check('overview counts saved reports', (await page.locator('.card', { hasText: 'Total reports generated' }).innerText()).includes('2'))
  await page.getByRole('radio', { name: /^Employee directory/ }).click()
  await page.getByRole('button', { name: /^Regenerate Leave report/ }).first().click()
  await page.getByRole('heading', { name: 'Leave report' }).waitFor()
  const regen = await page.evaluate(() => JSON.parse(localStorage.getItem('rostrix:report-history:v1')))
  check('history entry regenerates its report', regen.length === 3 && regen[0].action === 'generated' && regen[0].params.type === 'leave')
  const histCsv = await download(() => page.getByRole('button', { name: /^Download Employee directory report as CSV/ }).first().click())
  check('history entry downloads a fresh CSV', histCsv.text.replace(/^﻿/, '').startsWith('Employee directory report'), histCsv.name)
  await page.getByLabel('History action').selectOption('csv')
  check('history filters by action', (await page.getByRole('list', { name: 'Report history entries' }).locator('li').count()) === 2)
  await page.getByLabel('History action').selectOption('')

  // Generate + employee filter + chart.
  await page.getByRole('radio', { name: /^Attendance/ }).click()
  await page.getByRole('heading', { name: 'Attendance report' }).waitFor()
  check('report chart rendered', (await page.locator('.recharts-wrapper').count()) >= 1)
  const empOption = await page.getByLabel('Employee', { exact: true }).locator('option').nth(1).getAttribute('value')
  await page.getByLabel('Employee', { exact: true }).selectOption(empOption)
  check('employee filter narrows the report to one row', (await page.locator('table:visible tbody tr').count()) === 1)
  // Anchored: recent-activity entries ("Generated · …") also contain the word.
  await page.getByRole('button', { name: /^Generate report/ }).click()
  const gen = await page.evaluate(() => JSON.parse(localStorage.getItem('rostrix:report-history:v1')))
  check('generate logs the report to history', gen[0].action === 'generated' && gen[0].params.employeeId === empOption, `${gen.length} entries, latest ${gen[0]?.title}/${gen[0]?.action}/${gen[0]?.params.employeeId} (expected ${empOption})`)

  await page.getByRole('button', { name: 'Clear history', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Clear history' }).click()
  check('history cleared after confirmation', await page.getByText('No reports yet').isVisible())
})

/* --------------------------------- Settings -------------------------------- */

await scenario('Settings', async () => {
  await go('/settings')
  await page.getByRole('heading', { name: 'Settings', level: 1 }).waitFor()
  const name = page.getByLabel('Display name')
  const original = await name.inputValue()

  // Cancel reverts after confirmation.
  await name.fill('Temp Org')
  await saveBar().waitFor()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Discard changes' }).click()
  check('cancel restores saved values', (await name.inputValue()) === original && !(await saveBar().isVisible()))

  // Validation.
  await page.getByLabel('Contact email').fill('not-an-email')
  await saveBar().click()
  check('invalid email blocks save with a message', await page.getByText('Enter a valid email address.').isVisible())
  await page.getByLabel('Contact email').fill('hello@acme.example')
  await name.fill('Acme Support Ops')
  await saveBar().click()
  check('organisation saved', (await toastText()).includes('Settings saved') && (await settings()).organisation.name === 'Acme Support Ops')

  // Profile → greeting + user menu.
  await page.getByRole('button', { name: /^Profile/ }).click()
  check('section in URL', page.url().includes('section=profile'))
  await page.getByLabel('Full name').fill('')
  await saveBar().click()
  check('required name enforced', await page.getByText('Full name is required.').isVisible())
  await page.getByLabel('Full name').fill('Asha Rao')
  await saveBar().click()
  await page.waitForTimeout(200)

  // Unsaved-changes guard on navigation.
  await page.getByLabel('Job title').fill('Head of Ops')
  await page.getByRole('link', { name: /Overview/ }).first().click()
  const guard = page.getByRole('dialog', { name: 'Leave without saving?' })
  check('leaving with unsaved changes asks first', await guard.isVisible())
  await guard.getByRole('button', { name: 'Stay on page' }).click()
  check('stay keeps the edit', (await page.getByLabel('Job title').inputValue()) === 'Head of Ops')
  await saveBar().click()

  // Appearance → accent persists and applies.
  await page.getByRole('button', { name: /^Appearance/ }).click()
  await page.getByRole('radio', { name: /Mint green/ }).click()
  const preview = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand-hue').trim())
  await saveBar().click()
  check('accent previews and saves', preview === '170' && (await settings()).appearance.accent === 'mint')

  // Roster settings.
  await page.getByRole('button', { name: /^Roster & scheduling/ }).click()
  await page.getByLabel('Morning end').fill('07:00')
  await saveBar().click()
  check('invalid shift length explained', await page.getByText(/Shifts must last 4–12 hours/).isVisible())
  await page.getByLabel('Morning end').fill('14:00')
  await page.locator('#roster-target').fill('90')
  await saveBar().click()
  const s = await settings()
  check('roster settings saved', s.roster.coverageTarget === 90 && s.roster.shiftHours.morning === '06:00–14:00', s.roster.shiftHours.morning)

  // Everything persists after refresh and applies elsewhere.
  await page.reload({ waitUntil: 'networkidle' })
  check('settings persist after refresh', (await page.locator('#roster-target').inputValue()) === '90')
  check('accent applied on load', (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand-hue').trim())) === '170')
  await go('/')
  check('dashboard greets the saved name', await page.getByText(/Asha/).first().isVisible())
  await go('/analytics')
  check('analytics uses the coverage target', await page.getByText('Next 14 days forecast · target 90%').isVisible())
  await go('/roster/generate')
  await page.waitForTimeout(300)

  // Notifications.
  await go('/settings?section=notifications')
  const delivery = page.getByRole('status', { name: 'Email delivery status' })
  check('email settings say delivery is not configured', /Email delivery not configured/.test(await delivery.innerText()), (await delivery.innerText()).split('\n')[0])
  check('digest cannot be "sent" without a provider', await delivery.getByRole('button', { name: 'Send digest now' }).isDisabled())
  await page.getByLabel('Email digest').selectOption('daily')
  await saveBar().click()
  check('digest preference still saved', (await settings()).notifications.emailDigest === 'daily')
  await page.getByRole('switch', { name: /Pause all notifications/ }).click()
  await saveBar().click()
  check('notifications pause saved', (await settings()).notifications.paused === true)

  // Data management.
  await go('/settings?section=data')
  const backup = await download(() => page.getByRole('button', { name: 'Download backup' }).click())
  const parsed = JSON.parse(backup.text)
  check('backup downloaded', parsed.app === 'rostrix' && Object.keys(parsed.data).includes('rostrix:settings:v1'), backup.name)
  await page.getByRole('button', { name: 'Reset demo data' }).click()
  await Promise.all([page.waitForEvent('load'), page.getByRole('dialog').getByRole('button', { name: 'Reset everything' }).click()])
  await page.waitForLoadState('networkidle')
  check('reset restores demo data and default settings', (await settings())?.organisation?.name !== 'Acme Support Ops')

  // Restore the backup.
  await go('/settings?section=data')
  await page.getByLabel('Backup file').setInputFiles(path.join(OUT, backup.name))
  await Promise.all([page.waitForEvent('load'), page.getByRole('dialog').getByRole('button', { name: 'Restore backup' }).click()])
  await page.waitForLoadState('networkidle')
  check('backup restores saved settings', (await settings()).organisation.name === 'Acme Support Ops')
  await page.evaluate(() => localStorage.clear())
})

/* ---------------------- Existing modules + responsiveness -------------------- */

await scenario('Existing modules still load', async () => {
  const routes = [
    ['/', /Good (morning|afternoon|evening)/],
    ['/employees', 'Employee Management'],
    ['/pods', 'Pods'],
    ['/brands', 'Brand Management'],
    ['/processes', 'Process Management'],
    ['/roster', 'Monthly Roster'],
    ['/roster/generate', /Roster Generator/],
    ['/leaves', 'Leave Management'],
  ]
  for (const [route, heading] of routes) {
    await go(route)
    const h1 = page.locator('h1:visible').first()
    await h1.waitFor()
    const text = await h1.innerText()
    check(`${route} renders`, typeof heading === 'string' ? text.includes(heading) : heading.test(text), text)
  }
})

await scenario('Responsive layouts', async () => {
  for (const [label, width, height] of [
    ['mobile', 390, 844],
    ['tablet', 820, 1180],
    ['desktop', 1440, 950],
  ]) {
    await page.setViewportSize({ width, height })
    for (const route of ['/analytics', '/reports', '/settings?section=roster']) {
      await go(route)
      await page.waitForTimeout(400)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      check(`${route} fits ${label} (${width}px)`, overflow <= 1, overflow > 1 ? `${overflow}px horizontal overflow` : '')
      await page.screenshot({ path: path.join(OUT, `${label}-${route.replace(/[/?=&]+/g, '_')}.png`), fullPage: true })
    }
  }
})

check('no uncaught page or console errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' || '))
await browser.close()
await new Promise((resolve) => server.httpServer.close(resolve))

const failed = results.filter((r) => !r.ok)
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2))
console.log(`\n${results.length - failed.length}/${results.length} checks passed${failed.length ? ` — ${failed.length} failed (last scenario: ${current})` : ''}`)
process.exit(failed.length ? 1 : 0)
