/**
 * Leave-type configuration (admin-managed, persisted to localStorage).
 * Requests reference a type by id, so a type in use can be deactivated
 * (no new requests) but not deleted.
 */
import { LEAVE_CODE_RE, LEAVE_TYPE_COLORS } from '@/lib/leaves'
import type { LeaveTypeConfig, LeaveTypeInput } from '@/types/domain'
import { buildLeaveTypeSeed } from './demo/leaveSeed'
import { createPersistentStore } from './persistentStore'

const isTypeList = (value: unknown): value is LeaveTypeConfig[] =>
  Array.isArray(value) && value.every((t) => t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string' && typeof t.code === 'string')

/** Back-fills built-in types added in later releases (e.g. Compensatory Off) without touching existing ones. */
const addMissingBuiltIns = (list: LeaveTypeConfig[]) => {
  const missing = buildLeaveTypeSeed().filter((t) => t.id === 'comp_off' && !list.some((x) => x.id === t.id || x.code === t.code))
  return missing.length ? [...list, ...missing] : list
}

const store = createPersistentStore<LeaveTypeConfig[]>('rostrix:leave-types:v1', buildLeaveTypeSeed, isTypeList, addMissingBuiltIns)

export class LeaveTypeValidationError extends Error {
  readonly field: keyof LeaveTypeInput

  constructor(field: keyof LeaveTypeInput, message: string) {
    super(message)
    this.name = 'LeaveTypeValidationError'
    this.field = field
  }
}

const norm = (v: string) => v.trim().toLowerCase()

function clean(input: LeaveTypeInput): LeaveTypeInput {
  return {
    ...input,
    name: input.name.trim().replace(/\s+/g, ' '),
    code: input.code.trim().toUpperCase(),
    description: input.description.trim(),
    backdateDays: Math.max(0, Math.floor(input.backdateDays || 0)),
    maxDaysPerRequest: input.maxDaysPerRequest == null ? null : Math.floor(input.maxDaysPerRequest),
    annualAllowance: input.annualAllowance == null ? null : Math.floor(input.annualAllowance),
  }
}

function assertValid(t: LeaveTypeInput, excludeId?: string) {
  if (t.name.length < 3) throw new LeaveTypeValidationError('name', 'Name must be at least 3 characters.')
  if (t.name.length > 32) throw new LeaveTypeValidationError('name', 'Name must be 32 characters or fewer.')
  if (!LEAVE_CODE_RE.test(t.code)) throw new LeaveTypeValidationError('code', 'Use 2–4 letters, e.g. CL.')
  const others = store.get().filter((x) => x.id !== excludeId)
  if (others.some((x) => norm(x.name) === norm(t.name))) throw new LeaveTypeValidationError('name', `“${t.name}” already exists.`)
  if (others.some((x) => norm(x.code) === norm(t.code))) throw new LeaveTypeValidationError('code', `${t.code} is already used.`)
  if (t.backdateDays > 90) throw new LeaveTypeValidationError('backdateDays', 'Back-dating is limited to 90 days.')
  if (t.maxDaysPerRequest != null && (t.maxDaysPerRequest < 1 || t.maxDaysPerRequest > 60))
    throw new LeaveTypeValidationError('maxDaysPerRequest', 'Use 1–60 working days, or leave blank for no limit.')
  if (t.annualAllowance != null && (t.annualAllowance < 1 || t.annualAllowance > 60))
    throw new LeaveTypeValidationError('annualAllowance', 'Use 1–60 days a year, or leave blank for unlimited.')
  if (t.maxDaysPerRequest != null && t.annualAllowance != null && t.maxDaysPerRequest > t.annualAllowance)
    throw new LeaveTypeValidationError('maxDaysPerRequest', 'Cannot exceed the annual allowance.')
  if (t.description.length > 200) throw new LeaveTypeValidationError('description', 'Keep the description under 200 characters.')
}

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/\bleave\b/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'type'

export const leaveTypeService = {
  list: (): LeaveTypeConfig[] => store.get(),
  getById: (id: string): LeaveTypeConfig | undefined => store.get().find((t) => t.id === id),
  subscribe: store.subscribe,
  nextColor: () => LEAVE_TYPE_COLORS[store.get().length % LEAVE_TYPE_COLORS.length],

  create(input: LeaveTypeInput): LeaveTypeConfig {
    const data = clean(input)
    assertValid(data)
    const taken = new Set(store.get().map((t) => t.id))
    let id = slug(data.name)
    for (let n = 2; taken.has(id); n++) id = `${slug(data.name)}-${n}`
    const now = new Date().toISOString()
    const type: LeaveTypeConfig = { ...data, id, createdAt: now, updatedAt: now }
    store.set([...store.get(), type])
    return type
  },

  update(id: string, input: LeaveTypeInput): LeaveTypeConfig {
    const current = store.get().find((t) => t.id === id)
    if (!current) throw new Error('Leave type not found.')
    const data = clean(input)
    assertValid(data, id)
    const next: LeaveTypeConfig = { ...current, ...data, updatedAt: new Date().toISOString() }
    store.set(store.get().map((t) => (t.id === id ? next : t)))
    return next
  },

  setActive(id: string, active: boolean) {
    if (!active && store.get().filter((t) => t.active && t.id !== id).length === 0) throw new Error('At least one leave type must stay active.')
    store.set(store.get().map((t) => (t.id === id ? { ...t, active, updatedAt: new Date().toISOString() } : t)))
  },

  /** Deletes an unused type. Callers check usage via leaveService first. */
  remove(id: string) {
    if (store.get().filter((t) => t.active && t.id !== id).length === 0) throw new Error('At least one leave type must stay active.')
    store.set(store.get().filter((t) => t.id !== id))
  },

  reset: () => store.reset(),
}
