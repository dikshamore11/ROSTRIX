/**
 * Email digest delivery.
 *
 * The browser never talks to an email provider and never holds a provider
 * key. Sending goes through a Supabase Edge Function (supabase/functions/
 * send-digest) that reads the provider key from server-side secrets and only
 * sends to an allow-listed recipient.
 *
 * Delivery counts as configured only when the app was built with
 *   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY and VITE_EMAIL_DIGEST_FUNCTION.
 * Otherwise every send is refused with EmailNotConfiguredError — the app
 * never reports an email as sent when it wasn't.
 */
import type { Employee, LeaveRequest } from '@/types/domain'
import { formatShortDate, toIsoDate } from '@/utils/date'
import { backendEnv, getSupabase } from './backend'

export type DigestFrequency = 'daily' | 'weekly'

export interface EmailDeliveryStatus {
  configured: boolean
  /** Human-readable provider path, e.g. "Supabase Edge Function “send-digest”". */
  provider: string | null
  message: string
  /** Build variables still missing (empty when configured). */
  missing: string[]
}

export function emailDeliveryStatus(): EmailDeliveryStatus {
  const env = backendEnv()
  const missing = [
    !env.url && 'VITE_SUPABASE_URL',
    !env.anonKey && 'VITE_SUPABASE_ANON_KEY',
    !env.emailFunction && 'VITE_EMAIL_DIGEST_FUNCTION',
  ].filter((v): v is string => Boolean(v))
  if (missing.length) {
    return {
      configured: false,
      provider: null,
      missing,
      message: 'Email delivery is not configured. Your digest preference is saved, but no emails are sent.',
    }
  }
  return {
    configured: true,
    provider: `Supabase Edge Function “${env.emailFunction}”`,
    missing: [],
    message: `Digests are sent through the Supabase Edge Function “${env.emailFunction}”.`,
  }
}

export class EmailNotConfiguredError extends Error {
  constructor() {
    super('Email delivery is not configured — nothing was sent.')
    this.name = 'EmailNotConfiguredError'
  }
}

export class EmailDeliveryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EmailDeliveryError'
  }
}

export interface DigestEmail {
  to: string
  subject: string
  text: string
}

export interface DigestInput {
  organisation: string
  recipient: string
  employees: Employee[]
  leaves: LeaveRequest[]
}

/** Builds the digest from live data (pure). */
export function buildDigestEmail(frequency: DigestFrequency, input: DigestInput, today = new Date()): DigestEmail {
  const iso = toIsoDate(today)
  const horizon = toIsoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + (frequency === 'daily' ? 1 : 7)))
  const names = new Map(input.employees.map((e) => [e.id, e.name]))
  const active = input.employees.filter((e) => e.status === 'active').length
  const onLeaveToday = input.leaves.filter((l) => l.status === 'approved' && l.startDate <= iso && l.endDate >= iso)
  const pending = input.leaves.filter((l) => l.status === 'pending')
  const upcoming = input.leaves.filter((l) => l.status === 'approved' && l.startDate > iso && l.startDate <= horizon).sort((a, b) => a.startDate.localeCompare(b.startDate))
  const period = frequency === 'daily' ? 'tomorrow' : 'the next 7 days'
  const lines = [
    `${input.organisation} — ${frequency === 'daily' ? 'Daily' : 'Weekly'} workforce digest for ${formatShortDate(iso)}`,
    '',
    `Active employees: ${active}`,
    `On approved leave today: ${onLeaveToday.length}`,
    `Leave requests awaiting a decision: ${pending.length}`,
    '',
    `Approved leave starting ${period}:`,
    ...(upcoming.length ? upcoming.map((l) => `  • ${names.get(l.employeeId) ?? l.employeeId}: ${formatShortDate(l.startDate)} – ${formatShortDate(l.endDate)}`) : ['  • None']),
    '',
    'Sent by ROSTRIX. Change or turn off this digest in Settings → Notifications.',
  ]
  return { to: input.recipient, subject: `${input.organisation}: ${frequency} workforce digest`, text: lines.join('\n') }
}

/**
 * Sends a digest through the server-side function. Rejects with
 * EmailNotConfiguredError when delivery isn't configured and with
 * EmailDeliveryError when the function or provider fails.
 */
export async function sendDigestEmail(email: DigestEmail): Promise<{ id: string | null }> {
  const status = emailDeliveryStatus()
  const sb = status.configured ? await getSupabase() : null
  if (!sb) throw new EmailNotConfiguredError()
  const { data, error } = await sb.functions.invoke<{ id?: string; error?: string }>(backendEnv().emailFunction!, { body: email })
  if (error) throw new EmailDeliveryError(`Email not sent: ${error.message}`)
  if (data?.error) throw new EmailDeliveryError(`Email not sent: ${data.error}`)
  return { id: data?.id ?? null }
}
