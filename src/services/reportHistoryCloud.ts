/**
 * Central report history in Supabase (table `report_history`, see
 * supabase/migrations). Active only when the backend is configured AND a
 * user is signed in; otherwise history stays in this browser and the status
 * says so. Local history is never discarded: on the first sync, entries that
 * exist only locally are uploaded.
 */
import { activeOrganisationId, currentUserId, getSupabase, isSupabaseConfigured } from './backend'
import type { ReportAction, ReportHistoryEntry, ReportParams, ReportType } from './reportService'

export type HistoryStorageMode = 'local' | 'cloud' | 'signed_out' | 'error'

export interface HistoryStorageStatus {
  mode: HistoryStorageMode
  message: string
}

const TABLE = 'report_history'

const LOCAL: HistoryStorageStatus = {
  mode: 'local',
  message: 'Saved in this browser only — cloud report history is not configured.',
}
const SIGNED_OUT: HistoryStorageStatus = {
  mode: 'signed_out',
  message: 'Cloud history is configured but no user is signed in — saved in this browser for now.',
}
const CLOUD: HistoryStorageStatus = { mode: 'cloud', message: 'Synced to the central report history database — visible to everyone in your organisation.' }

let status: HistoryStorageStatus = isSupabaseConfigured() ? SIGNED_OUT : LOCAL
const listeners = new Set<() => void>()
function setStatus(next: HistoryStorageStatus) {
  if (next.mode === status.mode && next.message === status.message) return
  status = next
  listeners.forEach((l) => l())
}
const failed = (err: unknown): HistoryStorageStatus => ({
  mode: 'error',
  message: `Cloud history unavailable (${err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err)}) — saved in this browser.`,
})

export const historyStorage = {
  get: () => status,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

/* ------------------------------- Row mapping ------------------------------ */

export interface ReportHistoryRow {
  id: string
  report_type: ReportType
  title: string
  scope: string
  filters: ReportParams
  row_count: number
  action: ReportAction
  status: 'completed' | 'failed'
  creator_name: string
  created_at: string
  created_by?: string
  /** Organisation whose members can see the entry (null = private to the creator). */
  org_id?: string | null
}

export const toRow = (e: ReportHistoryEntry): ReportHistoryRow => ({
  id: e.id,
  report_type: e.params.type,
  title: e.title,
  scope: e.scope,
  filters: e.params,
  row_count: e.rows,
  action: e.action,
  status: e.status ?? 'completed',
  creator_name: e.createdBy ?? '',
  created_at: e.createdAt,
  org_id: activeOrganisationId(),
})

export const fromRow = (r: ReportHistoryRow): ReportHistoryEntry => ({
  id: r.id,
  params: { ...r.filters, type: r.report_type },
  title: r.title,
  scope: r.scope,
  rows: r.row_count,
  action: r.action,
  createdAt: r.created_at,
  createdBy: r.creator_name || undefined,
  status: r.status,
})

/* --------------------------------- Access --------------------------------- */

async function session() {
  if (!isSupabaseConfigured()) {
    setStatus(LOCAL)
    return null
  }
  try {
    const sb = await getSupabase()
    const userId = await currentUserId()
    if (!sb || !userId) {
      setStatus(SIGNED_OUT)
      return null
    }
    return { sb, userId }
  } catch (err) {
    setStatus(failed(err))
    return null
  }
}

/** Runs a query; records failures in the status instead of throwing. */
async function run<T>(op: () => PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<{ ok: boolean; data: T | null }> {
  try {
    const { data, error } = await op()
    if (error) {
      setStatus(failed(error))
      return { ok: false, data: null }
    }
    setStatus(CLOUD)
    return { ok: true, data }
  } catch (err) {
    setStatus(failed(err))
    return { ok: false, data: null }
  }
}

export const reportHistoryCloud = {
  /** The signed-in user's history, newest first — or null when the cloud isn't usable. */
  async pull(limit: number): Promise<ReportHistoryEntry[] | null> {
    const s = await session()
    if (!s) return null
    const res = await run(() => s.sb.from(TABLE).select('*').order('created_at', { ascending: false }).limit(limit))
    return res.ok ? ((res.data as ReportHistoryRow[] | null) ?? []).map(fromRow) : null
  },
  /** Uploads entries (existing ids are left untouched). */
  async push(entries: ReportHistoryEntry[]): Promise<boolean> {
    if (!entries.length) return true
    const s = await session()
    if (!s) return false
    return (await run(() => s.sb.from(TABLE).upsert(entries.map(toRow), { onConflict: 'id', ignoreDuplicates: true }))).ok
  },
  async remove(id: string): Promise<boolean> {
    const s = await session()
    if (!s) return false
    return (await run(() => s.sb.from(TABLE).delete().eq('id', id))).ok
  },
  /** Deletes the signed-in user's own history (others' entries in the organisation stay). */
  async clear(): Promise<boolean> {
    const s = await session()
    if (!s) return false
    return (await run(() => s.sb.from(TABLE).delete().eq('created_by', s.userId))).ok
  },
}
