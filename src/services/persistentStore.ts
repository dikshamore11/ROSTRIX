/**
 * Minimal observable store persisted to localStorage.
 * Used by prototype services; with Supabase the same subscribe/getSnapshot
 * contract can be backed by a query cache + realtime channel instead.
 *
 * Reliability rules:
 *   • A failed write (quota exceeded, storage disabled) keeps the in-memory
 *     state and raises a `rostrix:storage` event so the UI can warn that the
 *     change will not survive a refresh.
 *   • Stored data that can't be parsed or fails validation is copied to
 *     `<key>:corrupt-backup` before the seed replaces it, so nothing is lost
 *     silently.
 *   • Other tabs' writes arrive through the `storage` event and replace the
 *     in-memory state (services re-render via `subscribe`).
 */
export interface PersistentStore<T> {
  get: () => T
  set: (next: T) => void
  subscribe: (listener: () => void) => () => void
  reset: () => void
}

export type StorageProblem = 'write_failed' | 'corrupt_data_recovered'

export interface StorageProblemDetail {
  key: string
  problem: StorageProblem
  message: string
}

export const STORAGE_EVENT = 'rostrix:storage'

/** Every store by key — lets the cloud sync read and replace datasets without knowing each service. */
const registry = new Map<string, PersistentStore<unknown>>()
export const registeredStore = <T>(key: string): PersistentStore<T> | undefined => registry.get(key) as PersistentStore<T> | undefined

function report(detail: StorageProblemDetail) {
  try {
    window.dispatchEvent(new CustomEvent<StorageProblemDetail>(STORAGE_EVENT, { detail }))
  } catch {
    /* non-browser environment */
  }
  console.warn(`[rostrix] ${detail.key}: ${detail.message}`)
}

/**
 * @param upgrade Optional migration / repair applied to valid stored data
 *   (e.g. back-fill fields added in a later release) before it is used.
 */
export function createPersistentStore<T>(key: string, seed: () => T, isValid: (value: unknown) => value is T, upgrade?: (value: T) => T): PersistentStore<T> {
  const listeners = new Set<() => void>()

  const read = (): T => {
    let raw: string | null = null
    try {
      raw = window.localStorage.getItem(key)
    } catch {
      /* storage unavailable — fall back to the seed (in memory only) */
    }
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw)
        if (isValid(parsed)) return upgrade ? upgrade(parsed) : parsed
      } catch {
        /* unparsable — handled below */
      }
      try {
        window.localStorage.setItem(`${key}:corrupt-backup`, raw)
      } catch {
        /* ignore — the warning below still fires */
      }
      report({ key, problem: 'corrupt_data_recovered', message: 'Stored data was unreadable and has been reset. A backup copy was kept.' })
    }
    const initial = seed()
    write(initial)
    return initial
  }

  const write = (value: T) => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch (err) {
      report({
        key,
        problem: 'write_failed',
        message: `Changes could not be saved to browser storage (${err instanceof Error ? err.name : 'unknown error'}) and will be lost on refresh.`,
      })
    }
  }

  let state = read()
  const emit = () => listeners.forEach((l) => l())

  // Keep multiple open tabs in sync.
  window.addEventListener('storage', (event) => {
    if (event.key !== key) return
    state = read()
    emit()
  })

  const store: PersistentStore<T> = {
    get: () => state,
    set: (next) => {
      state = next
      write(next)
      emit()
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    reset: () => {
      state = seed()
      write(state)
      emit()
    },
  }
  registry.set(key, store as PersistentStore<unknown>)
  return store
}
