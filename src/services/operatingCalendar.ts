/**
 * Brand / process operating calendars. Pure helpers shared by coverage
 * forecasting, roster validation and roster coverage (kept free of roster
 * imports so the roster plan store can use them without import cycles).
 */
import { WEEKDAY_BY_JS_DAY } from '@/lib/workforce'
import type { Brand, BrandProcessRule, OperatingSchedule } from '@/types/domain'
import { toIsoDate } from '@/utils/date'
import { findHoliday } from './catalogService'

/** The process's own calendar, or the brand calendar it inherits. */
export const effectiveSchedule = (brand: Brand, rule: BrandProcessRule): OperatingSchedule => rule.schedule ?? brand.schedule

/** True if the schedule operates on `date` (weekday + public-holiday policy). */
export function isOperatingDay(schedule: OperatingSchedule, date: Date): boolean {
  if (!schedule.days.includes(WEEKDAY_BY_JS_DAY[date.getDay()])) return false
  return schedule.holidayPolicy === 'open' || !findHoliday(toIsoDate(date))
}
