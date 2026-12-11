/**
 * Minimal browser surface for the services: an in-memory localStorage on a
 * `window` EventTarget, and a fixed "today" (15 Dec 2026) so availability
 * and holiday data are deterministic. Test month: January 2027
 * (1 Jan = Friday, Republic Day = Tuesday 26 Jan).
 */
import { setMaxListeners } from 'node:events'
import { vi } from 'vitest'

class MemoryStorage {
  private data = new Map<string, string>()
  /** When set, setItem throws (simulates a full / blocked storage). */
  failWrites = false
  get length() {
    return this.data.size
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null
  }
  getItem(k: string) {
    return this.data.has(k) ? this.data.get(k)! : null
  }
  setItem(k: string, v: string) {
    if (this.failWrites) {
      const err = new Error('The quota has been exceeded.')
      err.name = 'QuotaExceededError'
      throw err
    }
    this.data.set(k, String(v))
  }
  removeItem(k: string) {
    this.data.delete(k)
  }
  clear() {
    this.data.clear()
  }
}

if (typeof document === 'undefined') {
  // Node environment (service tests): minimal window + controllable storage.
  const target = new EventTarget() as EventTarget & { localStorage: MemoryStorage }
  target.localStorage = new MemoryStorage()
  // Each test re-imports the services (simulated refresh), adding store listeners.
  setMaxListeners(0, target)
  Object.defineProperty(globalThis, 'window', { value: target, configurable: true, writable: true })
  Object.defineProperty(globalThis, 'localStorage', { value: target.localStorage, configurable: true, writable: true })
} else {
  // jsdom environment (component tests): fill in browser APIs jsdom lacks.
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Element.prototype.scrollIntoView ??= () => {}
  window.print = () => {}
}

vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 9, 0, 0) })
