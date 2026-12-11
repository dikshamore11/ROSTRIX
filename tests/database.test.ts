/**
 * Central database verification against REAL Postgres (PGlite = Postgres
 * compiled to WebAssembly), not mocks:
 *   • both Supabase migrations apply cleanly;
 *   • the complete demo dataset (with a generated, published January 2027
 *     roster) is accepted by the relational schema and its foreign keys,
 *     and survives an upload → export round trip without loss;
 *   • row-level security: owners/managers write, viewers only read,
 *     non-members and anonymous requests see nothing;
 *   • revision conflicts, foreign-key and check violations are rejected
 *     atomically;
 *   • report history is shared with organisation members only;
 *   • the browser sync engine (cloudSync) uploads, downloads, backs up
 *     local data, stays read-only for viewers and detects conflicts.
 *
 * Supabase's `auth` schema is stubbed minimally: auth.users and auth.uid()
 * reading the JWT subject, exactly as PostgREST sets it per request.
 */
import { readFileSync } from 'node:fs'
import { PGlite, type Transaction } from '@electric-sql/pglite'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { DataSnapshot, LocalData, SyncedKey } from '@/services/cloudData'
import type { Employee, RosterMonth } from '@/types/domain'

const MIGRATIONS = ['supabase/migrations/20261210120000_report_history.sql', 'supabase/migrations/20261211090000_core_data.sql']

const AUTH_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text unique not null);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`

const U = {
  owner: '00000000-0000-4000-8000-000000000001',
  manager: '00000000-0000-4000-8000-000000000002',
  viewer: '00000000-0000-4000-8000-000000000003',
  outsider: '00000000-0000-4000-8000-000000000004',
  owner2: '00000000-0000-4000-8000-000000000005',
  viewer2: '00000000-0000-4000-8000-000000000006',
  manager2: '00000000-0000-4000-8000-000000000007',
} as const
const emailOf = (id: string) => `${Object.entries(U).find(([, v]) => v === id)![0]}@example.test`

let db: PGlite

/** Runs statements as a signed-in user (or anon when uid is null), like a PostgREST request. Rolled back on error. */
function as<T>(uid: string | null, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ''])
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`)
    return fn(tx)
  })
}
const one = async <T>(uid: string | null, sql: string, params: unknown[] = []) => (await as(uid, (tx) => tx.query<{ r: T }>(sql, params))).rows[0]?.r as T
const rows = async <T>(uid: string | null, sql: string, params: unknown[] = []) => (await as(uid, (tx) => tx.query<T>(sql, params))).rows
const fails = async (p: Promise<unknown>) => {
  try {
    await p
  } catch (e) {
    return e as { code?: string; message: string }
  }
  throw new Error('expected the statement to be rejected')
}

const replace = (uid: string, org: string, rev: number, data: unknown) =>
  one<number>(uid, 'select public.rostrix_replace_data($1::uuid, $2::bigint, $3::jsonb) as r', [org, rev, JSON.stringify(data)])
const exportData = (uid: string, org: string) => one<DataSnapshot & { revision: number }>(uid, 'select public.rostrix_export_data($1::uuid) as r', [org])
const createOrg = (uid: string, name: string) => one<string>(uid, 'select public.rostrix_create_organisation($1) as r', [name])
const addMember = (uid: string, org: string, email: string, role: string) => one(uid, 'select public.rostrix_add_member($1::uuid, $2, $3) as r', [org, email, role])

/* --------------------------- Real demo data in the browser --------------------------- */

const KEY_LIST = async () => Object.values((await import('@/services/cloudData')).SYNCED_KEYS) as SyncedKey[]

/** Fresh "browser": empty storage → services seed the demo dataset; January 2027 generated and published. */
async function seedBrowser(publish = true) {
  localStorage.clear()
  vi.resetModules()
  const [store, employees, brands, processes, generator, plan] = await Promise.all([
    import('@/services/persistentStore'),
    import('@/services/employeeService'),
    import('@/services/brandService'),
    import('@/services/processService'),
    import('@/services/rosterGenerator'),
    import('@/services/rosterPlanService'),
    import('@/services/cloudSync'), // registers every synced store
  ])
  if (publish) {
    const gen = generator.generateRoster(generator.defaultGeneratorConfig('2027-01'), {
      employees: employees.employeeService.list(),
      brands: brands.brandService.list(),
      processes: processes.processService.list(),
      published: [],
    })
    plan.rosterPlanService.saveMonth('2027-01', gen.entries, { expectedRevision: null })
  }
  const keys = await KEY_LIST()
  const read = (): LocalData => Object.fromEntries(keys.map((k) => [k, store.registeredStore(k)?.get()]))
  return { store, read, keys }
}

let local: LocalData
let snapshot: DataSnapshot
let cloud: typeof import('@/services/cloudData')
let org: string

beforeAll(async () => {
  // tests/setup.ts defines a stub `window`; PGlite would then take the browser
  // code path. Hide it while the database boots (Node file system mode).
  const win = Object.getOwnPropertyDescriptor(globalThis, 'window')!
  Reflect.deleteProperty(globalThis, 'window')
  try {
    db = new PGlite()
    await db.waitReady
  } finally {
    Object.defineProperty(globalThis, 'window', win)
  }
  await db.exec(AUTH_STUB)
  for (const [, id] of Object.entries(U)) await db.query('insert into auth.users (id, email) values ($1, $2)', [id, emailOf(id)])
  for (const file of MIGRATIONS) await db.exec(readFileSync(file, 'utf8'))

  const browser = await seedBrowser()
  cloud = await import('@/services/cloudData')
  local = browser.read()
  snapshot = cloud.toSnapshot(local)
}, 60_000)

afterAll(async () => {
  await db?.close()
})

describe('schema and organisation membership', () => {
  it('creates an organisation with the caller as owner; only the owner adds members', async () => {
    org = await createOrg(U.owner, 'Rostrix Demo Org')
    expect(org).toMatch(/^[0-9a-f-]{36}$/)
    await addMember(U.owner, org, emailOf(U.manager), 'manager')
    await addMember(U.owner, org, emailOf(U.viewer), 'viewer')
    expect((await fails(addMember(U.manager, org, emailOf(U.outsider), 'manager'))).code).toBe('42501')
    expect((await fails(addMember(U.viewer, org, emailOf(U.outsider), 'viewer'))).code).toBe('42501')
    // Members can't promote themselves by writing the membership table directly.
    expect(await rows(U.manager, `update public.org_members set role = 'owner' where user_id = $1 returning 1`, [U.manager])).toHaveLength(0)

    const mine = await rows<{ org_id: string; role: string; data_revision: number }>(U.viewer, 'select * from public.rostrix_my_organisation()')
    expect(mine).toEqual([expect.objectContaining({ org_id: org, role: 'viewer' })])
    expect(await rows(U.outsider, 'select * from public.rostrix_my_organisation()')).toHaveLength(0)
  })
})

describe('the full demo dataset in the relational schema', () => {
  it('accepts every pod, brand, process, employee, mapping, leave and published roster entry (foreign keys hold)', async () => {
    expect(snapshot.employees.length).toBeGreaterThanOrEqual(30)
    expect(snapshot.roster_entries.length).toBeGreaterThan(900)
    expect(await replace(U.owner, org, 0, snapshot)).toBe(1)

    const counts = await rows<{ t: string; n: number }>(
      U.viewer,
      `select 'pods' t, count(*)::int n from public.pods union all select 'brands', count(*)::int from public.brands
       union all select 'processes', count(*)::int from public.processes union all select 'brand_processes', count(*)::int from public.brand_processes
       union all select 'employees', count(*)::int from public.employees union all select 'employee_assignments', count(*)::int from public.employee_assignments
       union all select 'leave_types', count(*)::int from public.leave_types union all select 'leave_requests', count(*)::int from public.leave_requests
       union all select 'roster_months', count(*)::int from public.roster_months union all select 'roster_entries', count(*)::int from public.roster_entries`,
    )
    const n = Object.fromEntries(counts.map((c) => [c.t, c.n]))
    for (const t of Object.keys(n)) expect(n[t], t).toBe(snapshot[t as keyof DataSnapshot].length)
    console.log('Uploaded to Postgres:', JSON.stringify(n))

    // Relationships are queryable: e.g. each pod's people and brands, a shared process across pods.
    const shared = await rows<{ process_id: string; pods: number }>(
      U.viewer,
      `select bp.process_id, count(distinct b.pod_id)::int pods from public.brand_processes bp
       join public.brands b on b.org_id = bp.org_id and b.id = bp.brand_id group by bp.process_id having count(distinct b.pod_id) > 1`,
    )
    expect(shared.length).toBeGreaterThanOrEqual(2)
    const gap = await rows<{ n: number }>(
      U.viewer,
      `select count(*)::int n from public.roster_entries r join public.leave_requests l
         on l.org_id = r.org_id and l.employee_id = r.employee_id and l.status = 'approved' and r.date between l.start_date and l.end_date
       where r.kind = 'shift'`,
    )
    expect(gap[0].n).toBe(0) // the published roster never schedules anyone on approved leave
  })

  it('exports exactly what was uploaded: download → local data is identical (no data loss)', async () => {
    const exported = await exportData(U.viewer, org)
    expect(exported.revision).toBe(1)
    const restored = cloud.fromSnapshot(exported, local)
    expect(cloud.fingerprint(cloud.toSnapshot(restored))).toBe(cloud.fingerprint(snapshot))
    const byId = <T extends { id: string }>(l: T[]) => [...l].sort((a, b) => a.id.localeCompare(b.id))
    const k = cloud.SYNCED_KEYS
    for (const key of [k.pods, k.processes, k.brands, k.employees, k.leaves, k.leaveTypes]) expect(byId(restored[key] as Employee[]), key).toEqual(byId(local[key] as Employee[]))
    // Same months, revisions and entries (entry order within a month carries no meaning).
    const months = (v: unknown) =>
      Object.values(v as Record<string, RosterMonth>).map((m) => ({ ...m, entries: [...m.entries].sort((a, b) => a.date.localeCompare(b.date) || a.employeeId.localeCompare(b.employeeId)) }))
    expect(months(restored[k.roster])).toEqual(months(local[k.roster]))
    expect(restored[k.settings]).toEqual(local[k.settings])
    expect(restored[k.drafts]).toEqual(local[k.drafts])
  })
})

describe('row-level security', () => {
  it('viewers read but cannot write — through the RPC or directly', async () => {
    expect((await rows(U.viewer, 'select id from public.employees')).length).toBe(snapshot.employees.length)
    expect((await fails(replace(U.viewer, org, 1, snapshot))).code).toBe('42501')
    expect((await fails(rows(U.viewer, `insert into public.pods (org_id, id, name, data) values ($1, 'POD-X', 'X', '{}')`, [org]))).code).toBe('42501')
    expect(await rows(U.viewer, `update public.employees set name = 'Hacked' returning id`)).toHaveLength(0)
    expect(await rows(U.viewer, `delete from public.roster_entries returning 1`)).toHaveLength(0)
    expect(await rows(U.viewer, `update public.organisations set data_revision = 99 where id = $1 returning 1`, [org])).toHaveLength(0)
    expect((await exportData(U.owner, org)).revision).toBe(1)
  })

  it('non-members see nothing and cannot read or write another organisation', async () => {
    for (const t of ['organisations', 'org_members', 'pods', 'brands', 'employees', 'leave_requests', 'roster_entries', 'app_documents'])
      expect(await rows(U.outsider, `select 1 from public.${t}`), t).toHaveLength(0)
    expect((await fails(exportData(U.outsider, org))).code).toBe('42501')
    expect((await fails(replace(U.outsider, org, 1, { pods: [] }))).code).toBe('42501')
    expect(await rows(U.outsider, `delete from public.employees where org_id = $1 returning 1`, [org])).toHaveLength(0)
    // Their own organisation is separate and empty.
    const theirs = await createOrg(U.outsider, 'Other Org')
    expect((await exportData(U.outsider, theirs)).employees).toEqual([])
  })

  it('anonymous (signed-out) requests are refused', async () => {
    expect((await fails(rows(null, 'select 1 from public.employees'))).code).toBe('42501')
    expect((await fails(rows(null, 'select 1 from public.report_history'))).code).toBe('42501')
    expect((await fails(exportData(null as unknown as string, org))).code).toBe('42501')
  })
})

describe('integrity: revisions, foreign keys and checks', () => {
  it('rejects a stale revision (concurrent edit) and accepts the current one', async () => {
    const err = await fails(replace(U.manager, org, 0, snapshot))
    expect(err.code).toBe('40001')
    expect(err.message).toMatch(/Revision conflict/)
    expect(await replace(U.manager, org, 1, snapshot)).toBe(2)
  })

  it('rejects invalid relationships atomically (nothing is half-replaced)', async () => {
    const brand = snapshot.brands[0]
    const runs = new Set(snapshot.brand_processes.filter((r) => r.brand_id === brand.id).map((r) => r.process_id))
    const notRun = snapshot.processes.find((p) => !runs.has(p.id))
    const cases: Array<[string, DataSnapshot, string]> = [
      ['brand in an unknown pod', { ...snapshot, brands: snapshot.brands.map((b, i) => (i === 0 ? { ...b, pod_id: 'POD-NOPE' } : b)) }, '23503'],
      ['leave for an unknown employee', { ...snapshot, leave_requests: [{ ...snapshot.leave_requests[0], id: 'LV-X', employee_id: 'EMP-NOPE' }, ...snapshot.leave_requests] }, '23503'],
      ['leave ending before it starts', { ...snapshot, leave_requests: [{ ...snapshot.leave_requests[0], id: 'LV-Y', start_date: '2027-01-10', end_date: '2027-01-05' }, ...snapshot.leave_requests] }, '23514'],
      ['roster entry outside its month', { ...snapshot, roster_entries: [{ ...snapshot.roster_entries[0], date: '2027-02-01' }, ...snapshot.roster_entries.slice(1)] }, '23514'],
      ['shift without brand/process', { ...snapshot, roster_entries: [{ ...snapshot.roster_entries.find((e) => e.kind === 'shift')!, brand_id: null }] }, '23514'],
    ]
    if (notRun)
      cases.push([
        'employee mapped to a process the brand does not run',
        { ...snapshot, employee_assignments: [{ employee_id: snapshot.employees[0].id, brand_id: brand.id, process_id: notRun.id }, ...snapshot.employee_assignments] },
        '23503',
      ])
    for (const [label, bad, code] of cases) expect((await fails(replace(U.owner, org, 2, bad))).code, label).toBe(code)
    const after = await exportData(U.owner, org)
    expect(after.revision).toBe(2)
    expect(after.employees).toHaveLength(snapshot.employees.length)
    expect(after.roster_entries).toHaveLength(snapshot.roster_entries.length)
  })
})

describe('report history shared across the organisation', () => {
  const insert = (uid: string, id: string, orgId: string | null) =>
    rows(uid, `insert into public.report_history (id, report_type, title, action, created_by, creator_name, org_id) values ($1, 'roster', 'Roster Jan 2027', 'csv', $2, 'Tester', $3) returning id`, [id, uid, orgId])

  it('members see each other’s reports; outsiders see none and cannot post into the organisation', async () => {
    await insert(U.owner, 'RPT-owner-1', org)
    await insert(U.manager, 'RPT-manager-1', org)
    await insert(U.outsider, 'RPT-outsider-own', null)
    const ids = async (uid: string) => (await rows<{ id: string }>(uid, 'select id from public.report_history order by id')).map((r) => r.id)
    expect(await ids(U.viewer)).toEqual(['RPT-manager-1', 'RPT-owner-1'])
    expect(await ids(U.manager)).toEqual(['RPT-manager-1', 'RPT-owner-1'])
    expect(await ids(U.outsider)).toEqual(['RPT-outsider-own'])
    expect((await fails(insert(U.outsider, 'RPT-intruder', org))).code).toBe('42501')
    // Nobody can post as someone else.
    expect((await fails(rows(U.viewer, `insert into public.report_history (id, report_type, title, action, created_by, org_id) values ('RPT-forged', 'roster', 'x', 'csv', $1, $2)`, [U.owner, org]))).code).toBe('42501')
  })

  it('history is append-only; viewers cannot delete others’ entries, editors can', async () => {
    expect((await fails(rows(U.owner, `update public.report_history set title = 'changed'`))).code).toBe('42501')
    expect(await rows(U.viewer, `delete from public.report_history where id = 'RPT-owner-1' returning id`)).toHaveLength(0)
    expect(await rows(U.outsider, `delete from public.report_history where id = 'RPT-owner-1' returning id`)).toHaveLength(0)
    expect(await rows(U.manager, `delete from public.report_history where id = 'RPT-owner-1' returning id`)).toHaveLength(1)
  })
})

/* -------------------------- Browser sync engine (cloudSync) -------------------------- */

/** Minimal Supabase client whose rpc() executes in PGlite as the given user. */
function fakeClient(uid: string): SupabaseClient {
  const calls: Record<string, (a: Record<string, unknown>) => Promise<unknown>> = {
    rostrix_my_organisation: async () => rows(uid, 'select org_id, name, role, data_revision::int as data_revision from public.rostrix_my_organisation()'),
    rostrix_export_data: async (a) => exportData(uid, a.p_org as string),
    rostrix_replace_data: async (a) => Number(await replace(uid, a.p_org as string, a.p_expected_revision as number, a.p_data)),
    rostrix_create_organisation: async (a) => createOrg(uid, a.p_name as string),
  }
  return {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: uid, email: emailOf(uid) } } }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({ error: null }),
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      try {
        return { data: await calls[fn](args), error: null }
      } catch (e) {
        return { data: null, error: e }
      }
    },
  } as unknown as SupabaseClient
}

/** Opens the app in a fresh browser as `uid` and starts sync. */
async function openBrowser(uid: string, publish = false) {
  const b = await seedBrowser(publish)
  const [sync, backend] = await Promise.all([import('@/services/cloudSync'), import('@/services/backend')])
  backend.configureBackendForTests({ url: 'https://example.supabase.co', anonKey: 'public-anon-key' }, fakeClient(uid))
  await sync.cloudSync.start()
  return { ...b, sync, backend }
}

describe('cloudSync against the real database', () => {
  let org2: string

  it('reports honestly when not configured (no fake cloud persistence)', async () => {
    await seedBrowser(false)
    const sync = await import('@/services/cloudSync')
    await sync.cloudSync.start()
    expect(sync.cloudStatus.get().mode).toBe('local')
    expect(sync.cloudStatus.get().message).toMatch(/Not configured/)
  })

  it('a new organisation’s owner uploads this browser’s existing data (nothing lost)', async () => {
    org2 = await createOrg(U.owner2, 'Second Org')
    await addMember(U.owner2, org2, emailOf(U.viewer2), 'viewer')
    await addMember(U.owner2, org2, emailOf(U.manager2), 'manager')
    const b = await openBrowser(U.owner2, true)
    expect(b.sync.cloudStatus.get()).toMatchObject({ mode: 'synced', role: 'owner', organisation: 'Second Org' })
    expect(b.backend.activeOrganisationId()).toBe(org2)
    const remote = await exportData(U.owner2, org2)
    expect(remote.revision).toBe(1)
    expect(cloud.fingerprint(cloud.toSnapshot(cloud.fromSnapshot(remote, b.read())))).toBe(cloud.fingerprint(cloud.toSnapshot(b.read())))

    // An edit in the app is saved to the database.
    const employees = b.store.registeredStore<Employee[]>(cloud.SYNCED_KEYS.employees)!
    employees.set(employees.get().map((e, i) => (i === 0 ? { ...e, name: 'Renamed By Owner' } : e)))
    expect(await b.sync.cloudSync.flush()).toBe(true)
    expect((await exportData(U.viewer2, org2)).employees.some((e) => e.name === 'Renamed By Owner')).toBe(true)
    ;(await import('@/services/cloudSync')).resetCloudSyncForTests()
  })

  it('another user’s browser downloads the organisation’s data, backing up its own copy first; viewers stay read-only', async () => {
    const b = await openBrowser(U.viewer2)
    const s = b.sync.cloudStatus.get()
    expect(s.mode).toBe('read_only')
    expect(s.role).toBe('viewer')
    expect((b.read()[cloud.SYNCED_KEYS.employees] as Employee[]).some((e) => e.name === 'Renamed By Owner')).toBe(true)
    expect(Object.keys((b.read()[cloud.SYNCED_KEYS.roster] ?? {}) as object)).toContain('2027-01')
    expect(s.backupKey).toMatch(/^rostrix:backup:before-cloud-sync:/)
    expect(JSON.parse(localStorage.getItem(s.backupKey!)!)[cloud.SYNCED_KEYS.employees].length).toBeGreaterThanOrEqual(30)

    // A viewer's local edit is never pushed.
    const before = (await exportData(U.owner2, org2)).revision
    const employees = b.store.registeredStore<Employee[]>(cloud.SYNCED_KEYS.employees)!
    employees.set(employees.get().map((e, i) => (i === 0 ? { ...e, name: 'Viewer Edit' } : e)))
    expect(await b.sync.cloudSync.flush()).toBe(false)
    expect((await exportData(U.owner2, org2)).revision).toBe(before)
    b.sync.resetCloudSyncForTests()
  })

  it('detects a concurrent change: the manager’s stale save is refused, the latest data loaded and their copy backed up', async () => {
    const b = await openBrowser(U.manager2)
    expect(b.sync.cloudStatus.get().mode).toBe('synced')
    const rev = (await exportData(U.owner2, org2)).revision
    // Meanwhile the owner saves from elsewhere.
    const remote = await exportData(U.owner2, org2)
    const { revision: _r, ...data } = remote
    void _r
    await replace(U.owner2, org2, rev, { ...data, employees: data.employees.map((e, i) => (i === 1 ? { ...e, name: 'Owner Elsewhere', data: { ...e.data, name: 'Owner Elsewhere' } } : e)) })

    const employees = b.store.registeredStore<Employee[]>(cloud.SYNCED_KEYS.employees)!
    employees.set(employees.get().map((e) => (e.id === data.employees[2].id ? { ...e, name: 'Manager Stale Edit' } : e)))
    expect(await b.sync.cloudSync.flush()).toBe(false)
    const s = b.sync.cloudStatus.get()
    expect(s.mode).toBe('conflict')
    expect(s.backupKey).toBeTruthy()
    expect(JSON.parse(localStorage.getItem(s.backupKey!)!)[cloud.SYNCED_KEYS.employees].some((e: Employee) => e.name === 'Manager Stale Edit')).toBe(true)
    const now = employees.get()
    expect(now.some((e) => e.name === 'Owner Elsewhere')).toBe(true)
    expect(now.some((e) => e.name === 'Manager Stale Edit')).toBe(false)
    b.sync.resetCloudSyncForTests()
  })
})
