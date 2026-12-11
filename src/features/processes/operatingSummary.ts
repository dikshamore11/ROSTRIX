import { describeSchedule } from '@/lib/brands'
import type { ProcessBrandCoverage } from '@/services/coverageService'

/** "365 days" when every brand uses the same calendar, otherwise "Varies · N calendars". */
export function summariseOperatingDays(links: ProcessBrandCoverage[]): { label: string; detail: string } {
  if (links.length === 0) return { label: '—', detail: 'Not run for any brand' }
  const byLabel = new Map<string, string[]>()
  for (const l of links) {
    const label = describeSchedule(l.coverage.schedule)
    byLabel.set(label, [...(byLabel.get(label) ?? []), l.brand.name])
  }
  const detail = [...byLabel].map(([label, brands]) => `${label}: ${brands.join(', ')}`).join('\n')
  return byLabel.size === 1 ? { label: [...byLabel.keys()][0], detail } : { label: `Varies · ${byLabel.size} calendars`, detail }
}
