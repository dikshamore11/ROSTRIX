import { CalendarClock, CalendarOff, PartyPopper, ShieldOff, type LucideIcon } from 'lucide-react'
import type { BadgeTone } from '@/components/ui/Badge'
import type { AlertCategory, Severity } from '@/types/domain'

export const SEVERITY_META: Record<Severity, { label: string; tone: BadgeTone; accent: string }> = {
  critical: { label: 'Critical', tone: 'danger', accent: 'bg-rose-500' },
  high: { label: 'High', tone: 'warning', accent: 'bg-amber-500' },
  medium: { label: 'Medium', tone: 'info', accent: 'bg-sky-500' },
  low: { label: 'Low', tone: 'neutral', accent: 'bg-slate-300' },
}

export const CATEGORY_META: Record<AlertCategory, { icon: LucideIcon; className: string }> = {
  coverage: { icon: ShieldOff, className: 'bg-rose-50 text-rose-600' },
  leave: { icon: CalendarOff, className: 'bg-amber-50 text-amber-600' },
  conflict: { icon: CalendarClock, className: 'bg-sky-50 text-sky-600' },
  holiday: { icon: PartyPopper, className: 'bg-violet-50 text-violet-600' },
}
