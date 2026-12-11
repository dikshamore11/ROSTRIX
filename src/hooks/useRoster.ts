import { useSyncExternalStore } from 'react'
import { rosterDraftService, type RosterDrafts } from '@/services/rosterDraftService'
import { rosterPlanService, type RosterPlans } from '@/services/rosterPlanService'

/** Live saved rosters (all months); re-renders on save in any tab. */
export function useRosterPlans(): RosterPlans {
  return useSyncExternalStore(rosterPlanService.subscribe, rosterPlanService.list)
}

/** Live generated roster drafts (all months). */
export function useRosterDrafts(): RosterDrafts {
  return useSyncExternalStore(rosterDraftService.subscribe, rosterDraftService.list)
}
