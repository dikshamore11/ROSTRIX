import { parseIsoDate } from '@/utils/date'

/** Human tenure such as "3 yrs 4 mos", "5 mos", "12 days". */
export function formatTenure(joiningIso: string, now = new Date()): string {
  const joined = parseIsoDate(joiningIso)
  if (joined > now) return 'Joining soon'
  let months = (now.getFullYear() - joined.getFullYear()) * 12 + (now.getMonth() - joined.getMonth())
  if (now.getDate() < joined.getDate()) months--
  if (months < 1) {
    const days = Math.max(0, Math.floor((now.getTime() - joined.getTime()) / 86_400_000))
    return `${days} day${days === 1 ? '' : 's'}`
  }
  const years = Math.floor(months / 12)
  const rem = months % 12
  const parts = []
  if (years) parts.push(`${years} yr${years > 1 ? 's' : ''}`)
  if (rem) parts.push(`${rem} mo${rem > 1 ? 's' : ''}`)
  return parts.join(' ')
}
