import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { currentMonthKey, MONTH_KEY_RE } from '@/lib/roster'
import { EMPTY_ROSTER_FILTERS, ROSTER_STATUS_OPTIONS, type RosterFilters, type RosterStatusFilter } from '../model'

export type RosterView = 'calendar' | 'employees' | 'brands' | 'pods' | 'processes' | 'coverage'
export const ROSTER_VIEWS: RosterView[] = ['calendar', 'employees', 'brands', 'pods', 'processes', 'coverage']

/** Month, view and filters live in the URL so roster views are shareable. */
export function useRosterState() {
  const [params, setParams] = useSearchParams()

  const monthParam = params.get('month') ?? ''
  const month = MONTH_KEY_RE.test(monthParam) ? monthParam : currentMonthKey()
  const viewParam = params.get('view') as RosterView
  const view: RosterView = ROSTER_VIEWS.includes(viewParam) ? viewParam : 'calendar'

  const filters: RosterFilters = useMemo(() => {
    const status = params.get('status')
    const date = params.get('date') ?? ''
    return {
      q: params.get('q') ?? '',
      pod: params.get('pod') ?? '',
      brand: params.get('brand') ?? '',
      process: params.get('process') ?? '',
      date: date.startsWith(`${month}-`) ? date : '',
      status: ROSTER_STATUS_OPTIONS.some((o) => o.value === status) ? (status as RosterStatusFilter) : '',
    }
  }, [params, month])

  // `flush` applies the change synchronously instead of as a router transition:
  // month changes re-render the whole roster, and during a pending transition
  // the old month stays on screen, so a quick second click (e.g. Year then
  // Month) was computed from the stale month and landed on the wrong one.
  const update = useCallback(
    (changes: Record<string, string>, flush = false) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(changes)) {
            if (v) next.set(k, v)
            else next.delete(k)
          }
          return next
        },
        { replace: true, flushSync: flush },
      )
    },
    [setParams],
  )

  const keys = Object.keys(EMPTY_ROSTER_FILTERS) as Array<keyof RosterFilters>
  return {
    month,
    view,
    filters,
    update,
    setMonth: (m: string) => update({ month: m === currentMonthKey() ? '' : m, date: '' }, true),
    setView: (v: RosterView) => update({ view: v === 'calendar' ? '' : v }),
    setFilter: (key: keyof RosterFilters, value: string) => update({ [key]: value }),
    clearFilters: () => update(Object.fromEntries(keys.map((k) => [k, '']))),
    activeFilterCount: keys.filter((k) => filters[k]).length,
  }
}
