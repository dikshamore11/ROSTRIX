/**
 * Central workforce data sync (Supabase).
 *
 * Without configuration nothing changes: data stays in this browser and the
 * status says so. When configured and signed in:
 *   1. the user's organisation is loaded (or they create one);
 *   2. if the organisation has no data yet, this browser's data is uploaded
 *      (existing local work becomes the organisation's starting data);
 *   3. otherwise the organisation's data is downloaded — any local data that
 *      was never synced is first copied to a backup key, so nothing is lost;
 *   4. local edits by owners/managers are uploaded (debounced) through
 *      rostrix_replace_data with a revision check — a concurrent change by
 *      someone else is reported as a conflict and the latest data reloaded.
 * Viewers get the data read-only.
 */
import { backendEnv, configureBackendForTests, getSupabase, isSupabaseConfigured, setActiveOrganisation } from './backend'
import { fingerprint, fromSnapshot, SYNCED_KEYS, toSnapshot, type DataSnapshot, type LocalData, type SyncedKey } from './cloudData'
import { registeredStore } from './persistentStore'
// Side-effect imports: make sure every synced store exists (and is registered).
import './brandService'
import './employeeService'
import './leaveService'
import './leaveTypeService'
import './podService'
import './processService'
import './rosterDraftService'
import './rosterPlanService'
import './settingsService'

export type CloudMode = 'local' | 'signed_out' | 'no_org' | 'syncing' | 'synced' | 'read_only' | 'conflict' | 'error'
export type OrgRole = 'owner' | 'manager' | 'viewer'

export interface CloudStatus {
  mode: CloudMode
  message: string
  email?: string
  organisation?: string
  role?: OrgRole
  lastSyncedAt?: string
  /** localStorage key holding a copy of local data replaced by the organisation's data. */
  backupKey?: string
}

const LOCAL: CloudStatus = { mode: 'local', message: 'Not configured — all data is stored only in this browser.' }

let status: CloudStatus = LOCAL
const listeners = new Set<() => void>()
const setStatus = (next: CloudStatus) => {
  status = next
  listeners.forEach((l) => l())
}

export const cloudStatus = {
  get: () => status,
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
}

/* --------------------------------- Local data -------------------------------- */

const KEYS = Object.values(SYNCED_KEYS) as SyncedKey[]
const readLocal = (): LocalData => Object.fromEntries(KEYS.map((k) => [k, registeredStore(k)?.get()]))
let applying = false
function writeLocal(data: LocalData) {
  applying = true
  try {
    for (const k of KEYS) if (data[k] !== undefined) registeredStore(k)?.set(data[k])
  } finally {
    applying = false
  }
}

/* ---------------------------------- Session ---------------------------------- */

interface Org {
  id: string
  name: string
  role: OrgRole
  revision: number
}

let org: Org | null = null
let email: string | undefined
/** Fingerprint of the data last confirmed equal to the organisation's. */
let syncedPrint: string | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let started = false

const canEdit = () => org?.role === 'owner' || org?.role === 'manager'
const errText = (e: unknown) => (e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e))
const isConflict = (e: unknown) => (e as { code?: string })?.code === '40001' || /revision conflict/i.test(errText(e))

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const sb = await getSupabase()
  if (!sb) throw new Error('Supabase is not configured.')
  const { data, error } = await sb.rpc(fn, args)
  if (error) throw error
  return data as T
}

function synced(message?: string) {
  setStatus({
    mode: canEdit() ? 'synced' : 'read_only',
    message: message ?? (canEdit() ? 'Workforce data is stored in the organisation database.' : 'Read-only access — changes you make here are not saved to the organisation.'),
    email,
    organisation: org?.name,
    role: org?.role,
    lastSyncedAt: new Date().toISOString(),
    backupKey: status.backupKey,
  })
}

/** Uploads local data. Returns false on conflict/error (status updated). */
async function push(): Promise<boolean> {
  if (!org || !canEdit()) return false
  const snapshot = toSnapshot(readLocal())
  const print = fingerprint(snapshot)
  if (print === syncedPrint) return true
  setStatus({ ...status, mode: 'syncing', message: 'Saving changes to the organisation database…' })
  try {
    org.revision = await rpc<number>('rostrix_replace_data', { p_org: org.id, p_expected_revision: org.revision, p_data: snapshot })
    syncedPrint = print
    synced()
    return true
  } catch (e) {
    if (isConflict(e)) {
      setStatus({ ...status, mode: 'conflict', message: 'Someone else changed the organisation data. The latest version was loaded; your copy was backed up.' })
      await pull(true)
      if (status.mode === 'synced' || status.mode === 'read_only')
        setStatus({ ...status, mode: 'conflict', message: 'Someone else changed the organisation data. The latest version was loaded; your copy was backed up.' })
    } else {
      setStatus({ ...status, mode: 'error', message: `Changes not saved to the database: ${errText(e)}. They are kept in this browser.` })
    }
    return false
  }
}

/** Downloads the organisation's data, backing up unsynced local data first. */
async function pull(forceBackup = false): Promise<void> {
  if (!org) return
  const exported = await rpc<DataSnapshot & { revision: number }>('rostrix_export_data', { p_org: org.id })
  const remote: DataSnapshot = { ...exported }
  delete (remote as Partial<DataSnapshot & { revision: number }>).revision
  const local = readLocal()
  const localPrint = fingerprint(toSnapshot(local))
  const remotePrint = fingerprint(toSnapshot(fromSnapshot(remote, local)))
  let backupKey = status.backupKey
  if (localPrint !== remotePrint && (forceBackup || localPrint !== syncedPrint)) {
    backupKey = `rostrix:backup:before-cloud-sync:${new Date().toISOString()}`
    try {
      localStorage.setItem(backupKey, JSON.stringify(local))
    } catch {
      backupKey = undefined
    }
  }
  writeLocal(fromSnapshot(remote, local))
  org.revision = exported.revision
  syncedPrint = fingerprint(toSnapshot(readLocal()))
  status = { ...status, backupKey }
  synced()
}

async function connect(): Promise<void> {
  if (!isSupabaseConfigured()) {
    org = null
    setActiveOrganisation(null)
    setStatus(LOCAL)
    return
  }
  try {
    const sb = await getSupabase()
    const { data, error } = await sb!.auth.getSession()
    if (error) throw error
    const user = data.session?.user
    if (!user) {
      org = null
      setActiveOrganisation(null)
      setStatus({ mode: 'signed_out', message: 'Database configured — sign in to load and share your organisation’s data. Until then data stays in this browser.' })
      return
    }
    email = user.email ?? undefined
    const rows = await rpc<Array<{ org_id: string; name: string; role: OrgRole; data_revision: number }>>('rostrix_my_organisation')
    const mine = rows?.[0]
    if (!mine) {
      org = null
      setActiveOrganisation(null)
      setStatus({ mode: 'no_org', email, message: 'Signed in, but not a member of any organisation yet. Create one to upload this browser’s data, or ask an owner to add you.' })
      return
    }
    org = { id: mine.org_id, name: mine.name, role: mine.role, revision: Number(mine.data_revision) }
    setActiveOrganisation(org.id)
    setStatus({ mode: 'syncing', email, organisation: org.name, role: org.role, message: 'Loading organisation data…' })
    if (org.revision === 0 && canEdit()) {
      // Brand-new organisation: this browser's data becomes its starting data.
      syncedPrint = null
      if (await push()) synced('This browser’s data was uploaded and is now stored in the organisation database.')
    } else {
      await pull()
    }
  } catch (e) {
    setStatus({ ...status, mode: 'error', message: `Database unavailable: ${errText(e)}. Data stays in this browser.` })
  }
}

function onLocalChange() {
  if (applying || !org) return
  if (!canEdit()) return
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    void push()
  }, 800)
}

/* ----------------------------------- API ----------------------------------- */

export const cloudSync = {
  /** Starts syncing (idempotent). Called once at app start. */
  async start() {
    if (started) return connect()
    started = true
    for (const k of KEYS) registeredStore(k)?.subscribe(onLocalChange)
    const sb = await getSupabase()
    sb?.auth.onAuthStateChange(() => {
      void connect()
    })
    await connect()
  },
  async signIn(emailAddress: string, password: string) {
    const sb = await getSupabase()
    if (!sb) throw new Error('Supabase is not configured.')
    const { error } = await sb.auth.signInWithPassword({ email: emailAddress.trim(), password })
    if (error) throw error
    await connect()
  },
  async signOut() {
    const sb = await getSupabase()
    await sb?.auth.signOut()
    await connect()
  },
  async createOrganisation(name: string) {
    await rpc<string>('rostrix_create_organisation', { p_name: name.trim() })
    await connect()
  },
  /** Uploads pending local changes now (normally debounced). */
  flush: () => push(),
  /** Reloads the organisation's data. */
  refresh: () => (org ? pull() : connect()),
  config: () => backendEnv(),
}

/** Test hook: reset module state. */
export function resetCloudSyncForTests() {
  org = null
  email = undefined
  syncedPrint = null
  started = false
  status = LOCAL
  if (timer) clearTimeout(timer)
  timer = null
  configureBackendForTests(null)
}
