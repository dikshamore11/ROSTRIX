import { useSyncExternalStore } from 'react'
import { brandService } from '@/services/brandService'
import { processService } from '@/services/processService'
import type { Brand, Process } from '@/types/domain'

/** Live brand list; re-renders whenever the brand store changes (any tab). */
export function useBrands(): Brand[] {
  return useSyncExternalStore(brandService.subscribe, brandService.list)
}

export function useBrand(id: string | undefined): Brand | undefined {
  const brands = useBrands()
  return id ? brands.find((b) => b.id === id) : undefined
}

/** Live process catalogue (standard + custom). */
export function useProcesses(): Process[] {
  return useSyncExternalStore(processService.subscribe, processService.list)
}
