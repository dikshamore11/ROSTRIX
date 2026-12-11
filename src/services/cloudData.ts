/**
 * Mapping between the app's local datasets and the central database tables
 * (supabase/migrations/20261211090000_core_data.sql). Pure: no network.
 *
 * Each table row carries the relational keys the database enforces (pods,
 * brand → process rules, employee → brand-process mappings, leave → employee
 * and type, roster entries → employee and month) plus the complete record in
 * `data`, so a round trip restores exactly what was uploaded.
 */
import type { Brand, Employee, LeaveRequest, LeaveTypeConfig, Pod, Process, RosterEntry, RosterMonth } from '@/types/domain'

/** Local stores that are shared through the organisation's database. */
export const SYNCED_KEYS = {
  pods: 'rostrix:pods:v1',
  processes: 'rostrix:processes:v1',
  leaveTypes: 'rostrix:leave-types:v1',
  brands: 'rostrix:brands:v1',
  employees: 'rostrix:employees:v2',
  leaves: 'rostrix:leaves:v1',
  roster: 'rostrix:roster:v1',
  drafts: 'rostrix:roster-drafts:v1',
  podActivity: 'rostrix:pod-activity:v1',
  settings: 'rostrix:settings:v1',
} as const

export type SyncedKey = (typeof SYNCED_KEYS)[keyof typeof SYNCED_KEYS]
export type LocalData = Partial<Record<SyncedKey, unknown>>

/** Settings sections shared by the organisation; the rest (profile, notifications, appearance) stays personal. */
const SHARED_SETTINGS = ['organisation', 'roster'] as const

export interface DataSnapshot {
  pods: Array<{ id: string; name: string; lead_id: string | null; data: Pod }>
  processes: Array<{ id: string; name: string; status: string; data: Process }>
  leave_types: Array<{ id: string; code: string; name: string; active: boolean; data: LeaveTypeConfig }>
  brands: Array<{ id: string; name: string; pod_id: string | null; status: string; data: Brand }>
  brand_processes: Array<{ brand_id: string; process_id: string; min_staff: number }>
  employees: Array<{ id: string; name: string; email: string; pod_id: string | null; status: string; data: Employee }>
  employee_assignments: Array<{ employee_id: string; brand_id: string; process_id: string }>
  leave_requests: Array<{ id: string; employee_id: string; type_id: string; status: string; start_date: string; end_date: string; data: LeaveRequest }>
  roster_months: Array<{ month: string; revision: number; saved_at: string; saved_by: string }>
  roster_entries: Array<{ month: string; employee_id: string; date: string; kind: string; brand_id: string | null; process_id: string | null; shift: string | null; data: RosterEntry }>
  app_documents: Array<{ key: 'settings' | 'roster_drafts' | 'pod_activity'; data: unknown }>
}

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])
const orNull = (v: string | null | undefined) => (v ? v : null)

/** Builds the upload payload from local datasets. */
export function toSnapshot(local: LocalData): DataSnapshot {
  const pods = arr<Pod>(local[SYNCED_KEYS.pods])
  const brands = arr<Brand>(local[SYNCED_KEYS.brands])
  const employees = arr<Employee>(local[SYNCED_KEYS.employees])
  const plans = (local[SYNCED_KEYS.roster] ?? {}) as Record<string, RosterMonth>
  const settings = local[SYNCED_KEYS.settings] as Record<string, unknown> | undefined
  const docs: DataSnapshot['app_documents'] = []
  if (settings) docs.push({ key: 'settings', data: Object.fromEntries(SHARED_SETTINGS.filter((k) => k in settings).map((k) => [k, settings[k]])) })
  if (local[SYNCED_KEYS.drafts] !== undefined) docs.push({ key: 'roster_drafts', data: local[SYNCED_KEYS.drafts] })
  if (local[SYNCED_KEYS.podActivity] !== undefined) docs.push({ key: 'pod_activity', data: local[SYNCED_KEYS.podActivity] })

  return {
    pods: pods.map((p) => ({ id: p.id, name: p.name, lead_id: orNull(p.leadId), data: p })),
    processes: arr<Process>(local[SYNCED_KEYS.processes]).map((p) => ({ id: p.id, name: p.name, status: p.status, data: p })),
    leave_types: arr<LeaveTypeConfig>(local[SYNCED_KEYS.leaveTypes]).map((t) => ({ id: t.id, code: t.code, name: t.name, active: t.active, data: t })),
    brands: brands.map((b) => ({ id: b.id, name: b.name, pod_id: orNull(b.podId), status: b.status, data: b })),
    brand_processes: brands.flatMap((b) => b.processes.map((r) => ({ brand_id: b.id, process_id: r.processId, min_staff: r.minStaff }))),
    employees: employees.map((e) => ({ id: e.id, name: e.name, email: e.email, pod_id: orNull(e.podId), status: e.status, data: e })),
    employee_assignments: employees.flatMap((e) => e.assignments.flatMap((a) => a.processIds.map((p) => ({ employee_id: e.id, brand_id: a.brandId, process_id: p })))),
    leave_requests: arr<LeaveRequest>(local[SYNCED_KEYS.leaves]).map((l) => ({
      id: l.id,
      employee_id: l.employeeId,
      type_id: l.typeId,
      status: l.status,
      start_date: l.startDate,
      end_date: l.endDate,
      data: l,
    })),
    roster_months: Object.values(plans).map((m) => ({ month: m.month, revision: m.revision, saved_at: m.savedAt, saved_by: m.savedBy })),
    roster_entries: Object.values(plans).flatMap((m) =>
      m.entries.map((e) => ({
        month: m.month,
        employee_id: e.employeeId,
        date: e.date,
        kind: e.kind,
        brand_id: orNull(e.brandId),
        process_id: orNull(e.processId),
        shift: orNull(e.shift),
        data: e,
      })),
    ),
    app_documents: docs,
  }
}

/**
 * Rebuilds local datasets from the database export. `current` supplies the
 * personal settings sections that are never shared.
 */
export function fromSnapshot(s: DataSnapshot, current: LocalData = {}): LocalData {
  const byId = <T extends { id: string }>(rows: Array<{ data: T }>) => rows.map((r) => r.data)
  const months = new Map<string, RosterMonth>()
  for (const m of s.roster_months) months.set(m.month, { month: m.month, entries: [], savedAt: new Date(m.saved_at).toISOString(), savedBy: m.saved_by, revision: m.revision })
  for (const e of [...s.roster_entries].sort((a, b) => a.date.localeCompare(b.date) || a.employee_id.localeCompare(b.employee_id))) months.get(e.month)?.entries.push(e.data)
  const doc = (key: DataSnapshot['app_documents'][number]['key']) => s.app_documents.find((d) => d.key === key)?.data

  const out: LocalData = {
    [SYNCED_KEYS.pods]: byId(s.pods),
    [SYNCED_KEYS.processes]: byId(s.processes),
    [SYNCED_KEYS.leaveTypes]: byId(s.leave_types),
    [SYNCED_KEYS.brands]: byId(s.brands),
    [SYNCED_KEYS.employees]: byId(s.employees),
    [SYNCED_KEYS.leaves]: byId(s.leave_requests),
    [SYNCED_KEYS.roster]: Object.fromEntries([...months].sort(([a], [b]) => a.localeCompare(b))),
  }
  if (doc('roster_drafts') !== undefined) out[SYNCED_KEYS.drafts] = doc('roster_drafts')
  if (doc('pod_activity') !== undefined) out[SYNCED_KEYS.podActivity] = doc('pod_activity')
  const shared = doc('settings') as Record<string, unknown> | undefined
  if (shared) out[SYNCED_KEYS.settings] = { ...((current[SYNCED_KEYS.settings] as object | undefined) ?? {}), ...shared }
  return out
}

/** Order-insensitive fingerprint of the shared data (detects unsynced local changes). */
export function fingerprint(s: DataSnapshot): string {
  const canon = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(canon).map((x) => JSON.stringify(x)).sort() : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])])) : v
  return JSON.stringify(canon(s))
}
