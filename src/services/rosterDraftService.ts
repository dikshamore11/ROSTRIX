/**
 * Generated roster drafts (prototype, persisted to localStorage).
 *
 * A draft is a complete proposed roster for one month, kept apart from the
 * published roster (`rosterPlanService`) until a manager publishes it — so
 * generating or regenerating never touches what is already published.
 * Publishing copies the entries into `rosterPlanService.saveMonth` (a new
 * revision) and marks the draft as published.
 */
import { MONTH_KEY_RE } from '@/lib/roster'
import type { RosterEntry } from '@/types/domain'
import { createPersistentStore } from './persistentStore'
import { repairMonthRecords } from './rosterIntegrity'
import { normaliseEntries } from './rosterPlanService'
import type { GenerationStats, GeneratorConfig } from './rosterGenerator'

export type RosterDraftStatus = 'draft' | 'published'

export interface RosterDraft {
  month: string
  config: GeneratorConfig
  entries: RosterEntry[]
  stats: GenerationStats
  generatedAt: string
  updatedAt: string
  /** Published revision the draft was generated from (null = nothing published). */
  basedOnRevision: number | null
  /** Manual changes saved on top of the generated roster. */
  editCount: number
  status: RosterDraftStatus
  publishedRevision?: number
  publishedAt?: string
}

export type RosterDrafts = Record<string, RosterDraft>

function isDrafts(value: unknown): value is RosterDrafts {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.entries(value as Record<string, unknown>).every(([key, d]) => {
    if (!MONTH_KEY_RE.test(key) || !d || typeof d !== 'object') return false
    const draft = d as Partial<RosterDraft>
    return (
      draft.month === key &&
      Array.isArray(draft.entries) &&
      !!draft.config &&
      Array.isArray(draft.config.podIds) &&
      !!draft.stats &&
      typeof draft.stats.required === 'number' &&
      (draft.status === 'draft' || draft.status === 'published')
    )
  })
}

const store = createPersistentStore<RosterDrafts>('rostrix:roster-drafts:v1', () => ({}), isDrafts, (drafts) => repairMonthRecords('roster drafts', drafts))

/** The draft changed elsewhere (another tab) after the caller loaded it. */
export class DraftConflictError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DraftConflictError'
  }
}

const put = (draft: RosterDraft) => {
  store.set({ ...store.get(), [draft.month]: draft })
  return draft
}

export const rosterDraftService = {
  list: (): RosterDrafts => store.get(),
  subscribe: store.subscribe,
  get: (month: string): RosterDraft | undefined => store.get()[month],

  /** Stores a freshly generated roster, replacing any earlier draft for the month. */
  saveGenerated(input: Pick<RosterDraft, 'month' | 'config' | 'entries' | 'stats' | 'basedOnRevision'>): RosterDraft {
    const now = new Date().toISOString()
    return put({ ...input, entries: normaliseEntries(input.month, input.entries), generatedAt: now, updatedAt: now, editCount: 0, status: 'draft' })
  },

  /**
   * Saves manual edits made in the preview. With `expectedUpdatedAt`, refuses
   * to overwrite a draft that was regenerated or edited elsewhere meanwhile.
   */
  saveEdits(month: string, entries: RosterEntry[], changes: number, expectedUpdatedAt?: string): RosterDraft {
    const draft = store.get()[month]
    if (!draft) throw new DraftConflictError('This draft was discarded in another tab. Generate a new roster to continue.')
    if (expectedUpdatedAt !== undefined && draft.updatedAt !== expectedUpdatedAt) {
      throw new DraftConflictError('This draft was regenerated, edited or published in another tab while you were editing it.')
    }
    return put({
      ...draft,
      entries: normaliseEntries(month, entries),
      editCount: draft.editCount + changes,
      updatedAt: new Date().toISOString(),
      status: 'draft',
      publishedRevision: undefined,
      publishedAt: undefined,
    })
  },

  markPublished(month: string, entries: RosterEntry[], revision: number): RosterDraft | undefined {
    const draft = store.get()[month]
    if (!draft) return undefined
    const now = new Date().toISOString()
    return put({ ...draft, entries: normaliseEntries(month, entries), status: 'published', publishedRevision: revision, publishedAt: now, updatedAt: now })
  },

  discard(month: string) {
    const next = { ...store.get() }
    delete next[month]
    store.set(next)
  },

  /** Removes a deleted employee from every draft. */
  removeForEmployee(employeeId: string) {
    let changed = false
    const next: RosterDrafts = {}
    for (const [month, draft] of Object.entries(store.get())) {
      const entries = draft.entries.filter((e) => e.employeeId !== employeeId)
      changed ||= entries.length !== draft.entries.length
      next[month] = entries.length === draft.entries.length ? draft : { ...draft, entries }
    }
    if (changed) store.set(next)
  },

  reset: () => store.reset(),
}
