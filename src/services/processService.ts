/**
 * Process catalogue: the four standard D2C processes plus manager-defined
 * custom processes. Persisted locally; mirrors a future `processes` table.
 *
 * Brand links, operating rules and employee assignments are NOT stored here —
 * they live on brands / employees. Cross-store operations (link brands,
 * delete a process everywhere) go through `assignmentService`.
 */
import { PROCESS_CODE_RE, PROCESS_COLORS } from '@/lib/processes'
import type { Process, ProcessCategory, ProcessInput } from '@/types/domain'
import { buildProcessSeed } from './demo/brandSeed'
import { createPersistentStore } from './persistentStore'

const isProcessList = (value: unknown): value is Process[] =>
  Array.isArray(value) && value.every((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.shortName === 'string')

/** Back-fills fields introduced with the Processes module for data saved earlier. */
const KNOWN_CATEGORY: Record<string, ProcessCategory> = {
  'proc-cs': 'customer_care',
  'proc-acc': 'sales',
  'proc-retention': 'retention',
  'proc-ndr': 'logistics',
  'proc-returns': 'logistics',
}
const upgrade = (list: Process[]): Process[] => {
  const now = new Date().toISOString()
  return list.map((p) => ({
    ...p,
    description: p.description ?? '',
    custom: p.custom ?? true,
    color: p.color ?? PROCESS_COLORS[0],
    category: p.category ?? KNOWN_CATEGORY[p.id] ?? 'other',
    status: p.status ?? 'active',
    priority: p.priority ?? (p.id === 'proc-cs' ? 'critical' : 'medium'),
    defaultMinStaff: p.defaultMinStaff ?? 1,
    createdAt: p.createdAt ?? now,
    updatedAt: p.updatedAt ?? now,
  }))
}

const store = createPersistentStore<Process[]>('rostrix:processes:v1', buildProcessSeed, isProcessList, upgrade)

export type ProcessField = keyof ProcessInput

export class ProcessValidationError extends Error {
  readonly field: ProcessField

  constructor(field: ProcessField, message: string) {
    super(message)
    this.name = 'ProcessValidationError'
    this.field = field
  }
}

const norm = (v: string) => v.trim().toLowerCase()

function clean(input: ProcessInput): ProcessInput {
  return {
    ...input,
    name: input.name.trim().replace(/\s+/g, ' '),
    shortName: input.shortName.trim().toUpperCase(),
    description: input.description.trim(),
    defaultMinStaff: Math.max(1, Math.round(input.defaultMinStaff)),
  }
}

function assertValid(input: ProcessInput, excludeId?: string) {
  if (input.name.length < 3) throw new ProcessValidationError('name', 'Enter at least 3 characters.')
  if (!PROCESS_CODE_RE.test(input.shortName)) throw new ProcessValidationError('shortName', 'Use 2–6 uppercase letters or digits, starting with a letter.')
  if (processService.isNameTaken(input.name, excludeId)) throw new ProcessValidationError('name', `A process named “${input.name}” already exists.`)
  if (processService.isCodeTaken(input.shortName, excludeId)) throw new ProcessValidationError('shortName', `The code ${input.shortName} is already used by another process.`)
}

export interface CustomProcessInput {
  name: string
  shortName: string
  description: string
}

export const processService = {
  /* ---------------------------- Reads (sync) ---------------------------- */
  list: (): Process[] => store.get(),
  getById: (id: string) => store.get().find((p) => p.id === id),
  subscribe: store.subscribe,

  isNameTaken: (name: string, excludeId?: string) => store.get().some((p) => p.id !== excludeId && norm(p.name) === norm(name)),
  isCodeTaken: (code: string, excludeId?: string) => store.get().some((p) => p.id !== excludeId && norm(p.shortName) === norm(code)),
  isActive: (id: string) => processService.getById(id)?.status === 'active',

  nextColor: () => PROCESS_COLORS[store.get().length % PROCESS_COLORS.length],

  /* --------------------------- Writes (async) --------------------------- */
  /** Creates a manager-defined process. The ID is derived from the name. */
  async create(input: ProcessInput): Promise<Process> {
    const data = clean(input)
    assertValid(data)
    const slug = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom'
    let id = `proc-${slug}`
    for (let i = 2; store.get().some((p) => p.id === id); i++) id = `proc-${slug}-${i}`
    const now = new Date().toISOString()
    const process: Process = { ...data, id, custom: true, createdAt: now, updatedAt: now }
    store.set([...store.get(), process])
    return process
  },

  /** Quick create used from brand screens (name, code, description only). */
  async createCustom(input: CustomProcessInput): Promise<Process> {
    return processService.create({
      ...input,
      color: processService.nextColor(),
      category: 'other',
      status: 'active',
      priority: 'medium',
      defaultMinStaff: 1,
    })
  },

  async update(id: string, input: ProcessInput): Promise<Process> {
    const existing = processService.getById(id)
    if (!existing) throw new Error(`Process ${id} not found.`)
    const data = clean(input)
    assertValid(data, id)
    const updated: Process = { ...existing, ...data, updatedAt: new Date().toISOString() }
    store.set(store.get().map((p) => (p.id === id ? updated : p)))
    return updated
  },

  /** Low-level delete; use `assignmentService.deleteProcess` to also clean up brands and employees. */
  async remove(id: string): Promise<void> {
    store.set(store.get().filter((p) => p.id !== id))
  },

  reset: store.reset,
}
