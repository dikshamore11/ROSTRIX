import { useCallback, useEffect, useMemo, useState } from 'react'
import { entryKey } from '@/lib/roster'
import type { RosterEntry } from '@/types/domain'

/** A change to one employee/day: a new entry, or `null` to remove the entry. */
export interface RosterChange {
  employeeId: string
  date: string
  entry: RosterEntry | null
}

const same = (a: RosterEntry | undefined, b: RosterEntry | undefined) =>
  a === b ||
  (!!a && !!b && a.kind === b.kind && a.brandId === b.brandId && a.processId === b.processId && a.shift === b.shift && (a.note ?? '') === (b.note ?? ''))

/** Identifies the saved version edits started from (a revision number or timestamp; `null` = nothing saved). */
export type BaseToken = string | number | null

/**
 * Unsaved edits on top of a saved list of roster entries. Edits belong to
 * `scopeKey` (e.g. a month): when the key changes the edits no longer apply.
 * Keys are employee|date, so a day can never hold two entries. Persisting is
 * left to the caller.
 *
 * `baseToken` identifies the saved version. The token at the first edit is
 * remembered as `base`; if the saved version changes while edits are pending
 * (another tab saved), `stale` turns true so the caller can ask before
 * overwriting — and pass `base` to the service's conflict check.
 */
export function useEntryEdits(scopeKey: string, savedEntries: RosterEntry[], baseToken: BaseToken = null) {
  const [draft, setDraft] = useState<{ key: string; base: BaseToken; map: Map<string, RosterEntry> } | null>(null)
  const active = draft?.key === scopeKey ? draft : null

  const entries = useMemo(() => (active ? [...active.map.values()] : savedEntries), [active, savedEntries])

  const changeCount = useMemo(() => {
    if (!active) return 0
    const saved = new Map(savedEntries.map((e) => [entryKey(e.employeeId, e.date), e]))
    let n = 0
    for (const [k, e] of active.map) if (!same(e, saved.get(k))) n++
    for (const k of saved.keys()) if (!active.map.has(k)) n++
    return n
  }, [active, savedEntries])

  const apply = useCallback(
    (changes: RosterChange[]) => {
      setDraft((prev) => {
        const base = prev?.key === scopeKey ? prev.map : new Map(savedEntries.map((e) => [entryKey(e.employeeId, e.date), e]))
        const map = new Map(base)
        for (const c of changes) {
          const key = entryKey(c.employeeId, c.date)
          if (c.entry) map.set(key, c.entry)
          else map.delete(key)
        }
        return { key: scopeKey, base: prev?.key === scopeKey ? prev.base : baseToken, map }
      })
    },
    [scopeKey, savedEntries, baseToken],
  )

  const replaceAll = useCallback(
    (next: RosterEntry[]) =>
      setDraft((prev) => ({
        key: scopeKey,
        base: prev?.key === scopeKey ? prev.base : baseToken,
        map: new Map(next.map((e) => [entryKey(e.employeeId, e.date), e])),
      })),
    [scopeKey, baseToken],
  )

  const discard = useCallback(() => setDraft(null), [])

  const dirty = changeCount > 0
  /** The saved version changed (e.g. in another tab) after editing started. */
  const stale = dirty && !!active && active.base !== baseToken
  const base = active ? active.base : baseToken

  // Warn before closing the tab with unsaved roster changes.
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  return { entries, dirty, changeCount, apply, replaceAll, discard, stale, base }
}
