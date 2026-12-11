/**
 * Pod data service (prototype, persisted to localStorage).
 *
 * Only pod attributes live here. Membership (`Employee.podId`) and brand
 * allocation (`Brand.podId`) stay on their own records; cross-record changes
 * go through `podAssignmentService` so relationships stay consistent.
 */
import { POD_CODE_RE, POD_COLORS } from '@/lib/pods'
import type { Pod, PodActivity, PodActivityType, PodInput } from '@/types/domain'
import { buildPodActivitySeed, buildPodSeed } from './demo/podSeed'
import { createPersistentStore } from './persistentStore'

const isPodList = (value: unknown): value is Pod[] =>
  Array.isArray(value) && value.every((p) => p && typeof p === 'object' && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.code === 'string' && Array.isArray(p.processIds))

const isActivityList = (value: unknown): value is PodActivity[] =>
  Array.isArray(value) && value.every((a) => a && typeof a === 'object' && typeof a.id === 'string' && typeof a.podId === 'string' && typeof a.at === 'string')

const store = createPersistentStore<Pod[]>('rostrix:pods:v1', buildPodSeed, isPodList)
const activity = createPersistentStore<PodActivity[]>('rostrix:pod-activity:v1', buildPodActivitySeed, isActivityList)

/** Activity entries kept per pod (oldest dropped first). */
const MAX_ACTIVITY_PER_POD = 60

export class PodValidationError extends Error {
  readonly field: keyof PodInput

  constructor(field: keyof PodInput, message: string) {
    super(message)
    this.name = 'PodValidationError'
    this.field = field
  }
}

const norm = (v: string) => v.trim().toLowerCase()

const clean = (input: PodInput): PodInput => ({
  ...input,
  code: input.code.trim().toUpperCase(),
  name: input.name.trim().replace(/\s+/g, ' '),
  description: input.description.trim(),
  processIds: [...new Set(input.processIds)],
})

function assertValid(input: PodInput, excludeId?: string) {
  if (input.name.length < 2) throw new PodValidationError('name', 'Pod name must be at least 2 characters.')
  if (input.name.length > 40) throw new PodValidationError('name', 'Pod name must be 40 characters or fewer.')
  if (!POD_CODE_RE.test(input.code)) throw new PodValidationError('code', 'Use POD- followed by 2–6 letters or digits, e.g. POD-AUR.')
  const others = store.get().filter((p) => p.id !== excludeId)
  if (others.some((p) => norm(p.code) === norm(input.code))) throw new PodValidationError('code', `${input.code} is already used by another pod.`)
  if (others.some((p) => norm(p.name) === norm(input.name))) throw new PodValidationError('name', `A pod named “${input.name}” already exists.`)
  if (input.description.length > 280) throw new PodValidationError('description', 'Keep the description under 280 characters.')
}

const slug = (name: string) =>
  'pod-' +
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export const podService = {
  /* ---------------------------- Reads (sync) ---------------------------- */
  list: (): Pod[] => store.get(),
  getById: (id: string): Pod | undefined => store.get().find((p) => p.id === id),
  subscribe: store.subscribe,

  isCodeTaken: (code: string, excludeId?: string) => store.get().some((p) => p.id !== excludeId && norm(p.code) === norm(code)),
  isNameTaken: (name: string, excludeId?: string) => store.get().some((p) => p.id !== excludeId && norm(p.name) === norm(name)),
  nextColor: () => POD_COLORS[store.get().length % POD_COLORS.length],
  /** Pod whose lead is the given employee, if any. */
  ledBy: (employeeId: string): Pod | undefined => store.get().find((p) => p.leadId === employeeId),

  /** Validation without writing (used before multi-store writes). */
  validate(input: PodInput, excludeId?: string): PodInput {
    const data = clean(input)
    assertValid(data, excludeId)
    return data
  },

  /* --------------------------- Writes (async) --------------------------- */
  async create(input: PodInput): Promise<Pod> {
    const data = podService.validate(input)
    let id = slug(data.name)
    for (let n = 2; store.get().some((p) => p.id === id); n++) id = `${slug(data.name)}-${n}`
    const now = new Date().toISOString()
    const pod: Pod = { ...data, id, createdAt: now, updatedAt: now }
    store.set([...store.get(), pod])
    return pod
  },

  async update(id: string, input: PodInput): Promise<Pod> {
    const existing = podService.getById(id)
    if (!existing) throw new Error(`Pod ${id} not found.`)
    const data = podService.validate(input, id)
    const updated: Pod = { ...existing, ...data, updatedAt: new Date().toISOString() }
    store.set(store.get().map((p) => (p.id === id ? updated : p)))
    return updated
  },

  /** Partial update without validation of untouched fields (lead / processes). */
  async patch(id: string, changes: Partial<Pick<Pod, 'leadId' | 'processIds' | 'status'>>): Promise<void> {
    const now = new Date().toISOString()
    store.set(store.get().map((p) => (p.id === id ? { ...p, ...changes, updatedAt: now } : p)))
  },

  /** Drops a deleted process from every pod. */
  async removeProcess(processId: string): Promise<void> {
    if (!store.get().some((p) => p.processIds.includes(processId))) return
    store.set(store.get().map((p) => (p.processIds.includes(processId) ? { ...p, processIds: p.processIds.filter((x) => x !== processId) } : p)))
  },

  /** Clears the lead of any pod led by a deleted employee. */
  async releaseLead(employeeId: string): Promise<void> {
    if (!store.get().some((p) => p.leadId === employeeId)) return
    store.set(store.get().map((p) => (p.leadId === employeeId ? { ...p, leadId: null } : p)))
  },

  async remove(id: string): Promise<void> {
    store.set(store.get().filter((p) => p.id !== id))
    activity.set(activity.get().filter((a) => a.podId !== id))
  },

  reset(): void {
    store.reset()
    activity.reset()
  },

  /* ------------------------------ Activity ------------------------------ */
  activity: {
    list: (): PodActivity[] => activity.get(),
    subscribe: activity.subscribe,
    log(entries: Array<{ podId: string; type: PodActivityType; title: string; detail?: string }>): void {
      if (entries.length === 0) return
      const at = new Date().toISOString()
      const base = Date.now()
      const fresh = entries.map((e, i) => ({ ...e, id: `PA-${base}-${i}`, at }))
      const next = [...fresh, ...activity.get()]
      const counts = new Map<string, number>()
      activity.set(
        next.filter((a) => {
          const n = (counts.get(a.podId) ?? 0) + 1
          counts.set(a.podId, n)
          return n <= MAX_ACTIVITY_PER_POD
        }),
      )
    },
  },
}
