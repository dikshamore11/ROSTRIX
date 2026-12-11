import { useSyncExternalStore } from 'react'
import { podService } from '@/services/podService'
import type { Pod, PodActivity } from '@/types/domain'

/** Live pod list; re-renders whenever the pod store changes (any tab). */
export function usePods(): Pod[] {
  return useSyncExternalStore(podService.subscribe, podService.list)
}

/** Live pod activity log (all pods, newest first). */
export function usePodActivity(): PodActivity[] {
  return useSyncExternalStore(podService.activity.subscribe, podService.activity.list)
}
