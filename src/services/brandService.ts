/**
 * Brand data service (prototype, persisted to localStorage).
 *
 * Mutations are async so components already await them; swapping the bodies
 * for Supabase calls won't change any caller. Operations that also touch
 * employee assignments live in `assignmentService` to keep stores decoupled.
 */
import { BRAND_COLORS } from '@/lib/brands'
import type { Brand, BrandInput, BrandProcessRule } from '@/types/domain'
import { buildBrandSeed } from './demo/brandSeed'
import { createPersistentStore } from './persistentStore'

const isBrandList = (value: unknown): value is Brand[] =>
  Array.isArray(value) &&
  value.every((b) => b && typeof b.id === 'string' && typeof b.name === 'string' && Array.isArray(b.processes) && b.schedule && Array.isArray(b.schedule.days))

const store = createPersistentStore<Brand[]>('rostrix:brands:v1', buildBrandSeed, isBrandList)

export class BrandValidationError extends Error {
  readonly field: keyof BrandInput

  constructor(field: keyof BrandInput, message: string) {
    super(message)
    this.name = 'BrandValidationError'
    this.field = field
  }
}

const norm = (v: string) => v.trim().toLowerCase()

function clean(input: BrandInput): BrandInput {
  const seen = new Set<string>()
  const processes = input.processes
    .filter((r) => !seen.has(r.processId) && seen.add(r.processId))
    .map((r) => ({ ...r, minStaff: Math.max(1, Math.round(r.minStaff)) }))
  return {
    ...input,
    id: input.id.trim().toUpperCase(),
    name: input.name.trim().replace(/\s+/g, ' '),
    description: input.description.trim(),
    minDailyCoverage: Math.max(1, Math.round(input.minDailyCoverage)),
    processes,
  }
}

function assertValid(input: BrandInput, excludeId?: string) {
  const others = store.get().filter((b) => b.id !== excludeId)
  if (others.some((b) => norm(b.id) === norm(input.id))) throw new BrandValidationError('id', `Brand ID ${input.id} is already in use.`)
  if (others.some((b) => norm(b.name) === norm(input.name))) throw new BrandValidationError('name', `A brand named “${input.name}” already exists.`)
  if (input.processes.length === 0) throw new BrandValidationError('processes', 'A brand must run at least one process.')
  if (input.schedule.days.length === 0) throw new BrandValidationError('schedule', 'Select at least one operating day.')
}

export const brandService = {
  /* ---------------------------- Reads (sync) ---------------------------- */
  list: (): Brand[] => store.get(),
  getById: (id: string): Brand | undefined => store.get().find((b) => b.id === id),
  subscribe: store.subscribe,

  isIdTaken: (id: string, excludeId?: string) => store.get().some((b) => b.id !== excludeId && norm(b.id) === norm(id)),
  isNameTaken: (name: string, excludeId?: string) => store.get().some((b) => b.id !== excludeId && norm(b.name) === norm(name)),

  nextId(): string {
    const max = store.get().reduce((m, b) => Math.max(m, Number(b.id.replace(/\D/g, '')) || 0), 100)
    return `BR-${max + 1}`
  },

  nextColor: () => BRAND_COLORS[store.get().length % BRAND_COLORS.length],

  /** Process IDs a brand runs (undefined if the brand doesn't exist). */
  processIdsOf: (brandId: string): string[] | undefined => brandService.getById(brandId)?.processes.map((r) => r.processId),

  /* --------------------------- Writes (async) --------------------------- */
  async create(input: BrandInput): Promise<Brand> {
    const data = clean(input)
    assertValid(data)
    const now = new Date().toISOString()
    const brand: Brand = { ...data, createdAt: now, updatedAt: now }
    store.set([...store.get(), brand])
    return brand
  },

  async update(id: string, input: BrandInput): Promise<Brand> {
    const existing = brandService.getById(id)
    if (!existing) throw new Error(`Brand ${id} not found.`)
    const data = clean({ ...input, id })
    assertValid(data, id)
    const updated: Brand = { ...existing, ...data, updatedAt: new Date().toISOString() }
    store.set(store.get().map((b) => (b.id === id ? updated : b)))
    return updated
  },

  /** Adds or replaces one process rule. */
  async upsertProcessRule(brandId: string, rule: BrandProcessRule): Promise<Brand> {
    const brand = brandService.getById(brandId)
    if (!brand) throw new Error(`Brand ${brandId} not found.`)
    const exists = brand.processes.some((r) => r.processId === rule.processId)
    const processes = exists ? brand.processes.map((r) => (r.processId === rule.processId ? rule : r)) : [...brand.processes, rule]
    return brandService.update(brandId, { ...brand, processes })
  },

  /** Moves several brands to pods in one write (brand ID → pod ID). */
  async setPods(changes: ReadonlyMap<string, string>): Promise<void> {
    if (changes.size === 0) return
    const now = new Date().toISOString()
    store.set(store.get().map((b) => (changes.has(b.id) ? { ...b, podId: changes.get(b.id)!, updatedAt: now } : b)))
  },

  /** Low-level delete; use assignmentService.deleteBrand to also clear assignments. */
  async remove(id: string): Promise<void> {
    store.set(store.get().filter((b) => b.id !== id))
  },

  reset: store.reset,
}
