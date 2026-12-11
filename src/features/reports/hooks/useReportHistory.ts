import { useEffect, useSyncExternalStore } from 'react'
import { historyStorage } from '@/services/reportHistoryCloud'
import { reportHistoryService } from '@/services/reportService'

/** Report history (local cache), refreshed from the central database when configured. */
export function useReportHistory() {
  useEffect(() => {
    void reportHistoryService.sync()
  }, [])
  return useSyncExternalStore(reportHistoryService.subscribe, reportHistoryService.get)
}

/** Where report history is stored right now (browser only / cloud / signed out / error). */
export function useHistoryStorage() {
  return useSyncExternalStore(historyStorage.subscribe, historyStorage.get)
}
