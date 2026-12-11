import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { presetRange, rangeError, type AnalyticsFilters, type RangePreset } from '@/services/analyticsService'

const PRESETS: RangePreset[] = ['7d', '30d', '3m', 'custom']
const ISO = /^\d{4}-\d{2}-\d{2}$/

/** Analytics filters kept in the URL so views can be bookmarked and survive refresh. */
export function useAnalyticsFilters() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('range') as RangePreset | null
  const preset: RangePreset = raw && PRESETS.includes(raw) ? raw : '30d'

  const customFrom = params.get('from') ?? ''
  const customTo = params.get('to') ?? ''
  const customError = preset === 'custom' ? rangeError(customFrom, customTo) : null

  const filters: AnalyticsFilters = useMemo(() => {
    const valid = preset === 'custom' && !customError && ISO.test(customFrom) && ISO.test(customTo)
    const range = valid ? { from: customFrom, to: customTo } : presetRange(preset === 'custom' ? '30d' : preset)
    return { ...range, podId: params.get('pod') ?? '', brandId: params.get('brand') ?? '', processId: params.get('process') ?? '' }
  }, [preset, customError, customFrom, customTo, params])

  const update = useCallback(
    (patch: Record<string, string>) =>
      setParams(
        () => {
          // Read the live URL: router updates run in a transition, so `prev` can be stale
          // when several filters change in quick succession.
          const next = new URLSearchParams(window.location.search)
          for (const [k, v] of Object.entries(patch)) {
            if (v) next.set(k, v)
            else next.delete(k)
          }
          return next
        },
        { replace: true },
      ),
    [setParams],
  )

  const setPreset = (p: RangePreset) => {
    if (p === 'custom') {
      // Seed the custom inputs with the current range so the switch is seamless.
      update({ range: p, from: customFrom || filters.from, to: customTo || filters.to })
    } else update({ range: p === '30d' ? '' : p, from: '', to: '' })
  }

  const active = Boolean(filters.podId || filters.brandId || filters.processId || preset !== '30d')
  const reset = () => update({ range: '', from: '', to: '', pod: '', brand: '', process: '' })

  return { filters, preset, customFrom, customTo, customError, update, setPreset, reset, active }
}
