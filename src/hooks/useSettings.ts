import { useSyncExternalStore } from 'react'
import { settingsService, type AppSettings } from '@/services/settingsService'

/** Live organisation settings (re-renders when they are saved, in any tab). */
export function useSettings(): AppSettings {
  return useSyncExternalStore(settingsService.subscribe, settingsService.get)
}
