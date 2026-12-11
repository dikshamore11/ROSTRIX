import { NAV_ITEMS, ROUTES } from '@/lib/navigation'
import { findPod, findProcess, getPods, resolvePodLead } from '@/services/catalogService'
import { getUpcomingLeaveRequests, leaveTypeName } from '@/services/leaveService'
import type { Brand, Employee, Process } from '@/types/domain'
import { formatDateRange } from '@/utils/date'

export type SearchGroup = 'Pages' | 'Employees' | 'Brands' | 'Pods' | 'Processes' | 'Leave requests'

export interface SearchRecord {
  id: string
  group: SearchGroup
  title: string
  subtitle: string
  path: string
  /** Lower-cased text the query is matched against. */
  haystack: string
}

function record(r: Omit<SearchRecord, 'haystack'>, ...extra: string[]): SearchRecord {
  return { ...r, haystack: [r.title, r.subtitle, ...extra].join(' ').toLowerCase() }
}

/** Builds the search index from the live employee, brand and process lists. */
export function buildSearchIndex(employeeList: Employee[], brandList: Brand[], processList: Process[]): SearchRecord[] {
  const byId = new Map(employeeList.map((e) => [e.id, e]))
  const pages = NAV_ITEMS.map((n) =>
    record({ id: `page-${n.path}`, group: 'Pages', title: n.label, subtitle: n.description, path: n.path }),
  )

  const employees = employeeList.map((e) =>
    record(
      {
        id: e.id,
        group: 'Employees',
        title: e.name,
        subtitle: `${e.id} · ${e.designation} · Pod ${findPod(e.podId)?.name ?? '—'}`,
        path: `${ROUTES.employees}/${e.id}`,
      },
      e.email,
      ...e.processIds.map((p) => findProcess(p)?.name ?? ''),
    ),
  )

  const brands = brandList.map((b) =>
    record(
      {
        id: b.id,
        group: 'Brands',
        title: b.name,
        subtitle: `${b.id} · ${b.industry} · ${b.processes.map((r) => findProcess(r.processId)?.shortName ?? '').join(', ')}`,
        path: `${ROUTES.brands}/${b.id}`,
      },
      ...b.processes.map((r) => findProcess(r.processId)?.name ?? ''),
    ),
  )

  const pods = getPods().map((p) =>
    record({ id: p.id, group: 'Pods', title: `Pod ${p.name}`, subtitle: `${p.code} · Led by ${resolvePodLead(p.id, employeeList)?.name ?? 'Unassigned'}`, path: `${ROUTES.pods}/${p.id}` }),
  )

  const processes = processList.map((p) =>
    record({ id: p.id, group: 'Processes', title: `${p.name} (${p.shortName})`, subtitle: `${p.custom ? 'Custom' : 'Standard'} process · ${p.status === 'active' ? 'Active' : 'Inactive'}`, path: `${ROUTES.processes}/${p.id}` }),
  )

  const leaves = getUpcomingLeaveRequests().map((l) => {
    const employee = byId.get(l.employeeId)
    return record(
      {
        id: l.id,
        group: 'Leave requests',
        title: `${employee?.name ?? l.employeeId} · ${leaveTypeName(l.typeId)}`,
        subtitle: `${l.id} · ${formatDateRange(l.startDate, l.endDate)} · ${l.status}`,
        path: `${ROUTES.leaves}?q=${l.id}`,
      },
      l.employeeId,
    )
  })

  return [...pages, ...employees, ...brands, ...pods, ...processes, ...leaves]
}

const PER_GROUP_LIMIT = 4

/** Every whitespace-separated term must appear in the record. */
export function searchRecords(index: SearchRecord[], query: string): SearchRecord[] {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return []

  const counts = new Map<SearchGroup, number>()
  const results: SearchRecord[] = []
  for (const r of index) {
    if (!terms.every((t) => r.haystack.includes(t))) continue
    const n = counts.get(r.group) ?? 0
    if (n >= PER_GROUP_LIMIT) continue
    counts.set(r.group, n + 1)
    results.push(r)
  }
  return results
}

export const SEARCH_SUGGESTIONS = ['Aurora', 'Lumora', 'NDR', 'pending', 'EMP-1012']
