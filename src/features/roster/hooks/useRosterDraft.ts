import { useCallback } from 'react'
import { useRosterPlans } from '@/hooks/useRoster'
import { rosterPlanService } from '@/services/rosterPlanService'
import type { RosterEntry } from '@/types/domain'
import { useEntryEdits } from './useEntryEdits'

export type { RosterChange } from './useEntryEdits'

const EMPTY: RosterEntry[] = []

/**
 * Unsaved edits to one month's published roster. Changes accumulate in memory
 * until `save()` persists them via rosterPlanService; `discard()` reverts to
 * the last save. Saving checks the revision the edits started from, so a
 * save made in another tab is never overwritten silently.
 */
export function useRosterDraft(month: string) {
  const plans = useRosterPlans()
  const record = plans[month]
  const edits = useEntryEdits(month, record?.entries ?? EMPTY, record?.revision ?? null)
  const { entries, discard, base } = edits

  /**
   * Throws RosterConflictError when the month was saved elsewhere since
   * editing started; `force` overwrites that newer save.
   */
  const save = useCallback(
    (force = false) => {
      const saved = rosterPlanService.saveMonth(month, entries, force ? {} : { expectedRevision: typeof base === 'number' ? base : null })
      discard()
      return saved
    },
    [month, entries, discard, base],
  )

  return { ...edits, record, save }
}
