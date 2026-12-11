/**
 * Joins conditional class names, skipping falsy values.
 * @example cn('btn', isActive && 'nav-link-active')
 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ')
}
