/**
 * Pod ↔ employee ↔ brand operations.
 *
 * Membership is stored on employees (`podId`, one primary pod each) and brand
 * allocation on brands (`podId`). This service owns every change that touches
 * more than one store and enforces the pod rules:
 *   • every member belongs to exactly one pod at a time,
 *   • a pod has at most one lead, who must be a non-inactive member,
 *   • one person can't lead two pods; a lead can't leave their pod until replaced,
 *   • members report to their pod's lead (`podLeadId`),
 *   • inactive pods don't receive new members or brands.
 */
import type { Brand, Employee, Pod, PodActivityType, PodInput } from '@/types/domain'
import { brandService } from './brandService'
import { employeeService } from './employeeService'
import { podService } from './podService'

export class PodAssignmentError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PodAssignmentError'
  }
}

type Patch = Partial<Pick<Employee, 'podId' | 'podLeadId' | 'designation' | 'assignments'>>
type LogEntry = { podId: string; type: PodActivityType; title: string; detail?: string }

const requirePod = (id: string): Pod => {
  const pod = podService.getById(id)
  if (!pod) throw new PodAssignmentError('This pod no longer exists.')
  return pod
}

const requireEmployee = (id: string): Employee => {
  const e = employeeService.getById(id)
  if (!e) throw new PodAssignmentError(`Employee ${id} no longer exists.`)
  return e
}

const merge = (patches: Map<string, Patch>, id: string, patch: Patch) => patches.set(id, { ...patches.get(id), ...patch })

/* --------------------------------- Reads --------------------------------- */

export function podMembers(podId: string, employees: Employee[] = employeeService.list()): Employee[] {
  return employees.filter((e) => e.podId === podId)
}

export function podBrands(podId: string, brands: Brand[] = brandService.list()): Brand[] {
  return brands.filter((b) => b.podId === podId)
}

/** The assigned lead while they are still a non-inactive member, else null. */
export function podLead(pod: Pod, employees: Employee[] = employeeService.list()): Employee | null {
  return employees.find((e) => e.id === pod.leadId && e.podId === pod.id && e.status !== 'inactive') ?? null
}

/** Supported processes plus every process the pod's brands run. */
export function podProcessIds(pod: Pod, brands: Brand[] = brandService.list()): string[] {
  return [...new Set([...pod.processIds, ...podBrands(pod.id, brands).flatMap((b) => b.processes.map((r) => r.processId))])]
}

/** Why an employee can't lead the pod, or null if they can. */
export function leadBlocker(employee: Employee, podId: string): string | null {
  if (employee.status === 'inactive') return `${employee.name} is inactive and can’t lead a pod.`
  const other = podService.ledBy(employee.id)
  if (other && other.id !== podId) return `${employee.name} already leads Pod ${other.name}. Assign a new lead there first.`
  return null
}

/** Why an employee can't move to the target pod, or null if they can. */
export function transferBlocker(employee: Employee, toPodId: string): string | null {
  const led = podService.ledBy(employee.id)
  if (led && led.id !== toPodId && led.id === employee.podId) return `${employee.name} leads Pod ${led.name}. Assign a new lead there before moving them.`
  return null
}

/* ------------------------------ Internals ------------------------------ */

/** Member patches for moving people into a pod (reporting line + designation). */
function transferPatches(employees: Employee[], to: Pod, releaseBrands: boolean, brands: Brand[]): Map<string, Patch> {
  const patches = new Map<string, Patch>()
  const lead = podLead(to)
  for (const e of employees) {
    const patch: Patch = { podId: to.id, podLeadId: lead && lead.id !== e.id ? lead.id : null }
    // Only the pod's assigned lead carries the Pod Lead designation.
    if (e.designation === 'Pod Lead' && to.leadId !== e.id) patch.designation = 'Senior Associate'
    if (releaseBrands) {
      const keep = new Set(brands.filter((b) => b.podId === to.id).map((b) => b.id))
      patch.assignments = e.assignments.filter((a) => keep.has(a.brandId))
    }
    patches.set(e.id, patch)
  }
  return patches
}

function moveLog(moved: Employee[], to: Pod): LogEntry[] {
  const logs: LogEntry[] = []
  for (const e of moved) {
    const from = podService.getById(e.podId)
    if (from && from.id !== to.id) logs.push({ podId: from.id, type: 'member_out', title: `${e.name} moved to Pod ${to.name}`, detail: e.designation })
    logs.push({ podId: to.id, type: 'member_in', title: `${e.name} joined ${to.name}`, detail: from && from.id !== to.id ? `Transferred from Pod ${from.name}` : e.designation })
  }
  return logs
}

/** Reporting changes for making `leadId` the lead of `pod` (members as they will be after the change). */
function leadPatches(pod: Pod, lead: Employee, members: Employee[]): Map<string, Patch> {
  const patches = new Map<string, Patch>()
  merge(patches, lead.id, { podId: pod.id, designation: 'Pod Lead', podLeadId: null })
  for (const m of members) {
    if (m.id === lead.id) continue
    const patch: Patch = { podLeadId: lead.id }
    if (m.designation === 'Pod Lead') patch.designation = 'Senior Associate'
    merge(patches, m.id, patch)
  }
  return patches
}

/* --------------------------------- Writes --------------------------------- */

export const podAssignmentService = {
  /** Moves employees to another pod. Their brand assignments are kept unless `releaseBrands`. */
  async transfer(employeeIds: string[], toPodId: string, options: { releaseBrands?: boolean } = {}): Promise<void> {
    const to = requirePod(toPodId)
    if (to.status !== 'active') throw new PodAssignmentError(`Pod ${to.name} is inactive. Activate it before adding members.`)
    const people = employeeIds.map(requireEmployee).filter((e) => e.podId !== toPodId)
    if (people.length === 0) throw new PodAssignmentError('Everyone selected is already in this pod.')
    for (const e of people) {
      const blocker = transferBlocker(e, toPodId)
      if (blocker) throw new PodAssignmentError(blocker)
    }
    await employeeService.patchMany(transferPatches(people, to, !!options.releaseBrands, brandService.list()))
    podService.activity.log(moveLog(people, to))
  },

  /** Makes an employee the pod lead (moving them into the pod if needed) and re-points reporting lines. */
  async setLead(podId: string, employeeId: string): Promise<void> {
    const pod = requirePod(podId)
    const lead = requireEmployee(employeeId)
    const blocker = leadBlocker(lead, podId) ?? transferBlocker(lead, podId)
    if (blocker) throw new PodAssignmentError(blocker)
    if (pod.leadId === lead.id && lead.podId === podId && lead.designation === 'Pod Lead') throw new PodAssignmentError(`${lead.name} already leads this pod.`)
    const previous = podLead(pod)
    const joining = lead.podId !== podId
    const members = [...podMembers(podId).filter((e) => e.id !== lead.id), lead]
    await employeeService.patchMany(leadPatches(pod, lead, members))
    await podService.patch(podId, { leadId: lead.id })
    podService.activity.log([
      ...(joining ? moveLog([lead], pod) : []),
      {
        podId,
        type: 'lead',
        title: `${lead.name} is now the pod lead`,
        detail: previous && previous.id !== lead.id ? `Replaces ${previous.name}, who now reports to ${lead.name.split(' ')[0]}` : `${members.length - 1} member${members.length === 2 ? '' : 's'} now report to ${lead.name.split(' ')[0]}`,
      },
    ])
  },

  /** Re-allocates brands to a pod. Employee assignments are unchanged (people can work across pods). */
  async moveBrands(brandIds: string[], toPodId: string): Promise<void> {
    const to = requirePod(toPodId)
    if (to.status !== 'active') throw new PodAssignmentError(`Pod ${to.name} is inactive. Activate it before allocating brands.`)
    const brands = brandIds.map((id) => brandService.getById(id)).filter((b): b is Brand => !!b && b.podId !== toPodId)
    if (brands.length === 0) throw new PodAssignmentError('Select at least one brand from another pod.')
    await brandService.setPods(new Map(brands.map((b) => [b.id, toPodId])))
    podService.activity.log(
      brands.flatMap((b) => {
        const from = podService.getById(b.podId)
        return [
          ...(from ? [{ podId: from.id, type: 'brand_out' as const, title: `${b.name} moved to Pod ${to.name}` }] : []),
          { podId: to.id, type: 'brand_in' as const, title: `${b.name} allocated to ${to.name}`, detail: from ? `From Pod ${from.name}` : undefined },
        ]
      }),
    )
  },

  /**
   * Creates or updates a pod with its lead, new members and new brands.
   * Members and brands can only be added here; removing them means moving
   * them to another pod (an employee always has one primary pod, a brand one owner).
   */
  async savePod(input: PodInput, extra: { memberIds: string[]; brandIds: string[] }, existingId?: string): Promise<Pod> {
    const existing = existingId ? requirePod(existingId) : undefined
    const data = podService.validate(input, existingId)
    if (!data.leadId) throw new PodAssignmentError('Select a pod lead.')
    const lead = requireEmployee(data.leadId)
    const leadIssue = leadBlocker(lead, existingId ?? '') ?? (lead.podId !== existingId ? transferBlocker(lead, existingId ?? '') : null)
    if (leadIssue) throw new PodAssignmentError(leadIssue)

    const joiners = [...new Set(extra.memberIds)].filter((id) => id !== lead.id).map(requireEmployee).filter((e) => e.podId !== existingId)
    for (const e of joiners) {
      const blocker = transferBlocker(e, existingId ?? '')
      if (blocker) throw new PodAssignmentError(blocker)
    }
    const incomingBrands = [...new Set(extra.brandIds)].map((id) => brandService.getById(id)).filter((b): b is Brand => !!b && b.podId !== existingId)
    if (data.status !== 'active' && (joiners.length || incomingBrands.length || (existing && existing.leadId !== lead.id))) {
      throw new PodAssignmentError('Inactive pods can’t take new members, brands or a new lead. Set the status to Active first.')
    }

    // Brand processes are always supported by the owning pod.
    const finalBrands = [...(existing ? podBrands(existing.id) : []), ...incomingBrands]
    const processIds = [...new Set([...data.processIds, ...finalBrands.flatMap((b) => b.processes.map((r) => r.processId))])]

    const pod = existing
      ? await podService.update(existing.id, { ...data, processIds, leadId: existing.leadId })
      : await podService.create({ ...data, processIds, leadId: null, status: 'active' })

    const logs: LogEntry[] = []
    if (!existing) logs.push({ podId: pod.id, type: 'created', title: `Pod ${pod.name} created`, detail: pod.code })
    else {
      const changed = (['name', 'code', 'description', 'color'] as const).filter((k) => existing[k] !== pod[k])
      if (changed.length || existing.processIds.join() !== pod.processIds.join()) logs.push({ podId: pod.id, type: 'updated', title: 'Pod details updated', detail: changed.length ? `Changed: ${changed.join(', ')}` : 'Supported processes updated' })
      if (existing.status !== data.status) logs.push({ podId: pod.id, type: 'status', title: `Pod marked ${data.status}` })
    }
    podService.activity.log(logs)

    if (joiners.length) await podAssignmentService.transfer(joiners.map((e) => e.id), pod.id)
    const currentLead = podLead(requirePod(pod.id))
    if (currentLead?.id !== lead.id || requireEmployee(lead.id).designation !== 'Pod Lead') await podAssignmentService.setLead(pod.id, lead.id)
    if (incomingBrands.length) await podAssignmentService.moveBrands(incomingBrands.map((b) => b.id), pod.id)
    // Inactive status is applied last so the steps above could run.
    if (!existing && data.status !== 'active') await podService.patch(pod.id, { status: data.status })
    return requirePod(pod.id)
  },

  impactOfDeletingPod(podId: string) {
    return { members: podMembers(podId), brands: podBrands(podId) }
  },

  /** Deletes a pod after moving its members and brands to `targetPodId`. */
  async deletePod(podId: string, targetPodId: string | null): Promise<void> {
    const pod = requirePod(podId)
    const { members, brands } = podAssignmentService.impactOfDeletingPod(podId)
    if (members.length || brands.length) {
      if (!targetPodId || targetPodId === podId) throw new PodAssignmentError('Choose the pod that receives this pod’s members and brands.')
      const target = requirePod(targetPodId)
      if (target.status !== 'active') throw new PodAssignmentError(`Pod ${target.name} is inactive.`)
      // The deleted pod's lead joins as a member; nobody else is blocked.
      await podService.patch(podId, { leadId: null })
      await employeeService.patchMany(transferPatches(members, target, false, brandService.list()))
      if (brands.length) await brandService.setPods(new Map(brands.map((b) => [b.id, target.id])))
      podService.activity.log([
        {
          podId: target.id,
          type: 'member_in',
          title: `Absorbed Pod ${pod.name}`,
          detail: `${members.length} member${members.length === 1 ? '' : 's'} and ${brands.length} brand${brands.length === 1 ? '' : 's'} moved in`,
        },
      ])
    }
    await podService.remove(podId)
  },
}
