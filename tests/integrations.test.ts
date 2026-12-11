/**
 * Email digest delivery and central report history — both optional
 * integrations behind the Supabase backend. Without configuration they must
 * say so (never pretend); with a (fake) configured client they must use it.
 */
import fs from 'node:fs'
import path from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { configureBackendForTests } from '@/services/backend'
import { buildDigestEmail, emailDeliveryStatus, EmailDeliveryError, EmailNotConfiguredError, sendDigestEmail } from '@/services/emailService'
import { fromRow, historyStorage, toRow, type ReportHistoryRow } from '@/services/reportHistoryCloud'
import { defaultReportParams, reportHistoryService, type ReportResult } from '@/services/reportService'
import type { Employee, LeaveRequest } from '@/types/domain'

const ROOT = path.resolve(__dirname, '..')
const ENV = { url: 'https://demo.supabase.co', anonKey: 'public-anon-key', emailFunction: 'send-digest' }

/* ------------------------------- Fake client ------------------------------- */

interface Call {
  op: string
  args: unknown[]
}

function fakeClient(opts: { user?: string | null; rows?: ReportHistoryRow[]; fail?: string; invoke?: (name: string, body: unknown) => { data: unknown; error: { message: string } | null } } = {}) {
  const calls: Call[] = []
  const rows = [...(opts.rows ?? [])]
  const result = () => (opts.fail ? { data: null, error: { message: opts.fail } } : { data: rows, error: null })
  const builder = () => {
    const b: Record<string, unknown> = {}
    for (const op of ['select', 'order', 'limit', 'delete', 'eq']) {
      b[op] = (...args: unknown[]) => {
        calls.push({ op, args })
        return b
      }
    }
    b.upsert = (...args: unknown[]) => {
      calls.push({ op: 'upsert', args })
      if (!opts.fail) rows.push(...(args[0] as ReportHistoryRow[]))
      return b
    }
    b.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result()).then(resolve)
    return b
  }
  const client = {
    auth: { getSession: async () => ({ data: { session: opts.user ? { user: { id: opts.user } } : null }, error: null }) },
    from: (table: string) => {
      calls.push({ op: 'from', args: [table] })
      return builder()
    },
    functions: {
      invoke: async (name: string, o: { body: unknown }) => {
        calls.push({ op: 'invoke', args: [name, o.body] })
        return opts.invoke ? opts.invoke(name, o.body) : { data: { id: 'msg_1' }, error: null }
      },
    },
  }
  return { client: client as unknown as SupabaseClient, calls, rows }
}

const result = (title = 'Leave report'): ReportResult => ({ title, scope: 'All records', columns: [], rows: [], summary: [], chart: { title: '', unit: '', data: [] } })
const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  configureBackendForTests(null)
  reportHistoryService.clear()
})
afterEach(() => configureBackendForTests(null))

/* ---------------------------------- Email --------------------------------- */

describe('email digest delivery', () => {
  const employees = [{ id: 'E1', name: 'Asha Rao', status: 'active' } as Employee, { id: 'E2', name: 'Bilal Khan', status: 'on_leave' } as Employee]
  const leaves = [
    { id: 'L1', employeeId: 'E2', status: 'approved', startDate: '2026-12-14', endDate: '2026-12-16' },
    { id: 'L2', employeeId: 'E1', status: 'approved', startDate: '2026-12-18', endDate: '2026-12-18' },
    { id: 'L3', employeeId: 'E1', status: 'pending', startDate: '2026-12-28', endDate: '2026-12-29' },
  ] as LeaveRequest[]

  it('reports "not configured" when the build has no email settings, and lists what is missing', () => {
    const s = emailDeliveryStatus()
    expect(s.configured).toBe(false)
    expect(s.message).toMatch(/not configured/)
    expect(s.missing).toEqual(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_EMAIL_DIGEST_FUNCTION'])
  })

  it('refuses to send instead of pretending', async () => {
    await expect(sendDigestEmail({ to: 'a@b.co', subject: 's', text: 't' })).rejects.toBeInstanceOf(EmailNotConfiguredError)
    // A Supabase project alone is not enough: the email function must be named too.
    configureBackendForTests({ url: ENV.url, anonKey: ENV.anonKey }, fakeClient().client)
    expect(emailDeliveryStatus().missing).toEqual(['VITE_EMAIL_DIGEST_FUNCTION'])
    await expect(sendDigestEmail({ to: 'a@b.co', subject: 's', text: 't' })).rejects.toBeInstanceOf(EmailNotConfiguredError)
  })

  it('builds the digest from live employee and leave data', () => {
    const d = buildDigestEmail('weekly', { organisation: 'Northwind', recipient: 'ops@n.co', employees, leaves }, new Date(2026, 11, 15))
    expect(d.to).toBe('ops@n.co')
    expect(d.subject).toBe('Northwind: weekly workforce digest')
    expect(d.text).toMatch(/Active employees: 1/)
    expect(d.text).toMatch(/On approved leave today: 1/)
    expect(d.text).toMatch(/awaiting a decision: 1/)
    expect(d.text).toMatch(/Asha Rao: 18 Dec – 18 Dec/)
  })

  it('sends through the configured server function and surfaces provider errors', async () => {
    const ok = fakeClient()
    configureBackendForTests(ENV, ok.client)
    expect(emailDeliveryStatus()).toMatchObject({ configured: true, missing: [] })
    const email = { to: 'ops@n.co', subject: 'Digest', text: 'Hello' }
    await expect(sendDigestEmail(email)).resolves.toEqual({ id: 'msg_1' })
    expect(ok.calls).toContainEqual({ op: 'invoke', args: ['send-digest', email] })

    configureBackendForTests(ENV, fakeClient({ invoke: () => ({ data: { error: 'Recipient not on the allow-list' }, error: null }) }).client)
    await expect(sendDigestEmail(email)).rejects.toThrow(EmailDeliveryError)
    configureBackendForTests(ENV, fakeClient({ invoke: () => ({ data: null, error: { message: 'Function not found' } }) }).client)
    await expect(sendDigestEmail(email)).rejects.toThrow(/Function not found/)
  })

  it('never puts provider secrets in browser code', () => {
    const files: string[] = []
    const walk = (dir: string) => {
      for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, f.name)
        if (f.isDirectory()) walk(p)
        else if (/\.(ts|tsx)$/.test(f.name)) files.push(p)
      }
    }
    walk(path.join(ROOT, 'src'))
    const leaks = files.filter((f) => /RESEND_API_KEY|SERVICE_ROLE|service_role|re_[A-Za-z0-9]{16,}/.test(fs.readFileSync(f, 'utf8')))
    expect(leaks).toEqual([])
    // The provider key is read on the server only.
    expect(fs.readFileSync(path.join(ROOT, 'supabase/functions/send-digest/index.ts'), 'utf8')).toMatch(/Deno\.env\.get\('RESEND_API_KEY'\)/)
  })
})

/* ----------------------------- Report history ------------------------------ */

describe('central report history', () => {
  it('stays in this browser and says so when no backend is configured', async () => {
    reportHistoryService.add(defaultReportParams('leave'), result(), 'csv')
    await reportHistoryService.sync()
    await flush()
    expect(historyStorage.get().mode).toBe('local')
    expect(historyStorage.get().message).toMatch(/this browser only/)
    expect(reportHistoryService.get()).toHaveLength(1)
    expect(reportHistoryService.get()[0]).toMatchObject({ action: 'csv', status: 'completed', createdBy: expect.any(String) })
  })

  it('keeps local history when configured but nobody is signed in', async () => {
    const fake = fakeClient({ user: null })
    configureBackendForTests(ENV, fake.client)
    reportHistoryService.add(defaultReportParams('leave'), result(), 'print')
    await reportHistoryService.sync()
    expect(historyStorage.get().mode).toBe('signed_out')
    expect(reportHistoryService.get()).toHaveLength(1)
    expect(fake.calls.some((c) => c.op === 'from')).toBe(false)
  })

  it('uploads local-only history, then loads the signed-in user’s history from the database', async () => {
    const local = reportHistoryService.add(defaultReportParams('employees'), result('Employee directory report'), 'generated')
    const remoteRow = toRow({ ...local, id: 'RPT-remote-1', title: 'Attendance report', params: defaultReportParams('attendance'), createdAt: '2026-12-01T10:00:00.000Z' })
    const fake = fakeClient({ user: 'user-1', rows: [remoteRow] })
    configureBackendForTests(ENV, fake.client)

    await reportHistoryService.sync()
    expect(historyStorage.get().mode).toBe('cloud')
    const upload = fake.calls.find((c) => c.op === 'upsert')!
    expect((upload.args[0] as ReportHistoryRow[]).map((r) => r.id)).toEqual([local.id])
    expect(upload.args[1]).toEqual({ onConflict: 'id', ignoreDuplicates: true })
    expect(reportHistoryService.get().map((e) => e.id).sort()).toEqual([local.id, 'RPT-remote-1'].sort())

    // New entries are written to the database as they happen.
    const next = reportHistoryService.add(defaultReportParams('leave'), result(), 'csv')
    await flush()
    expect(fake.rows.map((r) => r.id)).toContain(next.id)
    reportHistoryService.remove(next.id)
    await flush()
    expect(fake.calls).toContainEqual({ op: 'eq', args: ['id', next.id] })
  })

  it('records type, date, filters, creator and status in each row and reads them back', () => {
    const entry = reportHistoryService.add({ ...defaultReportParams('leave'), status: 'approved', podId: 'p1' }, result(), 'csv')
    const row = toRow(entry)
    expect(row).toMatchObject({ report_type: 'leave', action: 'csv', status: 'completed', creator_name: entry.createdBy, created_at: entry.createdAt })
    expect(row.filters).toMatchObject({ status: 'approved', podId: 'p1' })
    expect(fromRow(row)).toEqual(entry)
  })

  it('falls back to local history and reports the error when the database fails', async () => {
    configureBackendForTests(ENV, fakeClient({ user: 'user-1', fail: 'relation "report_history" does not exist' }).client)
    reportHistoryService.add(defaultReportParams('leave'), result(), 'csv')
    await reportHistoryService.sync()
    expect(historyStorage.get().mode).toBe('error')
    expect(historyStorage.get().message).toMatch(/report_history/)
    expect(reportHistoryService.get()).toHaveLength(1)
  })

  it('migration creates the table with row-level security scoped to the signed-in user', () => {
    const dir = path.join(ROOT, 'supabase/migrations')
    const sql = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
    expect(sql).toMatch(/create table if not exists public\.report_history/)
    for (const col of ['report_type', 'filters', 'created_by', 'creator_name', 'status', 'created_at']) expect(sql).toContain(col)
    expect(sql).toMatch(/enable row level security/)
    expect(sql).toMatch(/revoke all on public\.report_history from anon/)

    // Effective policies on report_history after ALL migrations run in order
    // (a later migration may drop and recreate a policy, so count the final set,
    // not raw text occurrences across files).
    const policies = new Map<string, { command: string; body: string }>()
    const stmt = /drop policy if exists "?([\w]+)"? on public\.report_history|create policy "?([\w]+)"? on public\.report_history\s+for (\w+)([^;]*);/gi
    for (const m of sql.matchAll(stmt)) {
      if (m[1]) policies.delete(m[1])
      else policies.set(m[2], { command: m[3].toLowerCase(), body: m[4] })
    }
    const final = [...policies.values()]
    expect(final.map((p) => p.command).sort()).toEqual(['delete', 'insert', 'select'])
    // Every policy is tied to the signed-in user (org-wide access is additional, via membership).
    for (const p of final) expect(p.body).toMatch(/created_by = \(select auth\.uid\(\)\)/)
    // Inserts can never be made on someone else's behalf: the user check is ANDed, not ORed.
    expect(final.find((p) => p.command === 'insert')!.body).toMatch(/with check \(created_by = \(select auth\.uid\(\)\) and /)
    // Append-only: no update/all policy and no update grant on report_history.
    expect(final.some((p) => p.command === 'update' || p.command === 'all')).toBe(false)
    expect(sql).not.toMatch(/grant[^;]*update[^;]*on public\.report_history/i)
  })
})

vi.setConfig({ testTimeout: 20_000 })
