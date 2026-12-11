import { useCallback, useSyncExternalStore } from 'react'

/** Live `window.matchMedia` result, e.g. `useMediaQuery('(max-width: 639px)')`. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query)
      mql.addEventListener('change', onChange)
      return () => mql.removeEventListener('change', onChange)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}

/** Phones (below Tailwind's `sm` breakpoint). */
export const useIsMobile = () => useMediaQuery('(max-width: 639px)')
