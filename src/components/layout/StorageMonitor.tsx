import { useEffect } from 'react'
import { useToast } from '@/components/ui/toast-context'
import { STORAGE_EVENT, type StorageProblemDetail } from '@/services/persistentStore'

/** Surfaces browser-storage problems (quota exceeded, corrupt data reset) as toasts. */
export function StorageMonitor() {
  const toast = useToast()
  useEffect(() => {
    let lastWriteWarning = 0
    const onProblem = (event: Event) => {
      const { problem, message } = (event as CustomEvent<StorageProblemDetail>).detail
      if (problem === 'write_failed') {
        // One warning per burst of failed writes.
        if (Date.now() - lastWriteWarning < 10_000) return
        lastWriteWarning = Date.now()
        toast({ title: 'Changes not saved to this browser', description: `${message} Free up browser storage or export your roster.`, tone: 'error' })
      } else {
        toast({ title: 'Stored data was reset', description: message, tone: 'warning' })
      }
    }
    window.addEventListener(STORAGE_EVENT, onProblem)
    return () => window.removeEventListener(STORAGE_EVENT, onProblem)
  }, [toast])
  return null
}
