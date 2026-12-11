import { Bell, BellOff, Check, Mail, MailWarning, Palette, Send, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Field } from '@/components/ui/Field'
import { Select } from '@/components/ui/Select'
import { Switch } from '@/components/ui/Switch'
import { useToast } from '@/components/ui/toast-context'
import { useEmployees } from '@/hooks/useEmployees'
import { useLeaves } from '@/hooks/useLeaves'
import { buildDigestEmail, emailDeliveryStatus, sendDigestEmail } from '@/services/emailService'
import { ACCENTS, NOTIFICATION_CATEGORIES, settingsService, type AccentId, type NotificationCategory, type NotificationSettings } from '@/services/settingsService'
import { cn } from '@/utils/cn'
import { SettingsGroup, type SectionProps } from './shared'

export function NotificationsSection({ value, onChange }: SectionProps<'notifications'>) {
  return (
    <SettingsGroup icon={Bell} title="Notifications" description="Choose which updates appear in the notification bell.">
      <Switch
        label="Pause all notifications"
        description="Hides the bell badge and every notification until you turn this off."
        checked={value.paused}
        onChange={(paused) => onChange({ paused })}
        className="mb-2 border border-border"
      />
      <div className={cn('divide-y divide-border transition-opacity', value.paused && 'pointer-events-none opacity-50')} aria-disabled={value.paused || undefined}>
        {(Object.keys(NOTIFICATION_CATEGORIES) as NotificationCategory[]).map((c) => (
          <Switch
            key={c}
            label={NOTIFICATION_CATEGORIES[c].label}
            description={NOTIFICATION_CATEGORIES[c].description}
            checked={value.categories[c]}
            disabled={value.paused}
            onChange={(on) => onChange({ categories: { ...value.categories, [c]: on } })}
          />
        ))}
      </div>
      <Field label="Email digest" htmlFor="notif-digest" hint="Your preference is saved either way; see delivery status below." className="mt-5 max-w-xs">
        <Select id="notif-digest" value={value.emailDigest} onChange={(e) => onChange({ emailDigest: e.target.value as NotificationSettings['emailDigest'] })}>
          <option value="off">Off</option>
          <option value="daily">Daily summary</option>
          <option value="weekly">Weekly summary</option>
        </Select>
      </Field>
      <DigestDelivery frequency={value.emailDigest} />
      {value.paused && (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
          <BellOff className="size-4" aria-hidden="true" />
          Notifications are paused.
        </p>
      )}
    </SettingsGroup>
  )
}

/** Truthful email delivery status, plus an on-demand send when a provider is configured. */
function DigestDelivery({ frequency }: { frequency: NotificationSettings['emailDigest'] }) {
  const toast = useToast()
  const employees = useEmployees()
  const leaves = useLeaves()
  const [sending, setSending] = useState(false)
  const status = emailDeliveryStatus()
  const saved = settingsService.get()

  const send = async () => {
    setSending(true)
    try {
      const email = buildDigestEmail(frequency === 'daily' ? 'daily' : 'weekly', { organisation: saved.organisation.name, recipient: saved.profile.email, employees, leaves })
      await sendDigestEmail(email)
      toast({ title: 'Digest sent', description: `Sent to ${email.to} by ${status.provider}.`, tone: 'success' })
    } catch (err) {
      toast({ title: 'Digest not sent', description: err instanceof Error ? err.message : 'Unexpected error.', tone: 'error' })
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      role="status"
      aria-label="Email delivery status"
      className={cn('mt-4 rounded-xl border p-3 text-xs', status.configured ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900')}
    >
      <p className="flex items-center gap-2 font-semibold">
        {status.configured ? <Mail className="size-4" aria-hidden="true" /> : <MailWarning className="size-4" aria-hidden="true" />}
        {status.configured ? 'Email delivery configured' : 'Email delivery not configured'}
      </p>
      <p className="mt-1">{status.message}</p>
      {!status.configured && <p className="mt-1 opacity-80">An administrator must deploy the email function and set: {status.missing.join(', ')} (see docs/INTEGRATIONS.md).</p>}
      {status.configured && <p className="mt-1 opacity-80">Scheduled sending needs a server-side schedule; use “Send digest now” to email the current summary to {saved.profile.email}.</p>}
      <button
        type="button"
        className="btn btn-secondary mt-3 h-8 px-3 text-xs"
        onClick={send}
        disabled={!status.configured || sending || frequency === 'off'}
        title={!status.configured ? 'Email delivery is not configured' : frequency === 'off' ? 'Choose a daily or weekly digest first' : undefined}
      >
        <Send className="size-3.5" aria-hidden="true" />
        {sending ? 'Sending…' : 'Send digest now'}
      </button>
    </div>
  )
}

export function AppearanceSection({ value, onChange }: SectionProps<'appearance'>) {
  // Live preview of the accent while editing; the saved accent is restored on leave/cancel.
  useEffect(() => {
    document.documentElement.style.setProperty('--brand-hue', String(ACCENTS[value.accent].hue))
  }, [value.accent])
  useEffect(
    () => () => {
      document.documentElement.style.setProperty('--brand-hue', String(ACCENTS[settingsService.get().appearance.accent].hue))
    },
    [],
  )

  return (
    <SettingsGroup icon={Palette} title="Appearance" description="Personalise the accent colour. Changes preview instantly and apply when saved.">
      <p className="label">Accent colour</p>
      <div role="radiogroup" aria-label="Accent colour" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {(Object.keys(ACCENTS) as AccentId[]).map((id) => {
          const a = ACCENTS[id]
          const on = value.accent === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange({ accent: id })}
              className={cn('group rounded-2xl border bg-white p-3 text-left transition-all hover:-translate-y-0.5 hover:shadow-md', on ? 'border-transparent ring-2 ring-offset-2' : 'border-border')}
              style={on ? ({ '--tw-ring-color': a.swatch } as React.CSSProperties) : undefined}
            >
              <span className="relative block h-12 rounded-xl" style={{ background: `linear-gradient(135deg, ${a.swatch}22, ${a.swatch})` }}>
                {on && (
                  <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-white shadow-sm">
                    <Check className="size-3" style={{ color: a.swatch }} />
                  </span>
                )}
              </span>
              <span className="mt-2 block text-xs font-medium">{a.label}</span>
            </button>
          )
        })}
      </div>

      <div className="mt-6 rounded-2xl border border-border bg-surface-muted/50 p-4">
        <p className="mb-3 text-xs font-semibold tracking-wide text-muted uppercase">Preview</p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary" tabIndex={-1}>
            Primary action
          </button>
          <span className="badge badge-brand">Brand badge</span>
          <span className="chip chip-active">Active filter</span>
          <span className="h-2 w-28 overflow-hidden rounded-full bg-brand-100">
            <span className="block h-full w-2/3 rounded-full bg-brand-500" />
          </span>
        </div>
      </div>

      <div className="mt-6 space-y-1">
        <div className="flex items-start gap-3 rounded-xl p-3">
          <Sun className="mt-0.5 size-4 text-amber-500" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium">Light theme</p>
            <p className="text-xs text-muted">ROSTRIX uses a bright, high-contrast light theme designed for long scheduling sessions.</p>
          </div>
        </div>
        <Switch
          label="Reduce motion"
          description="Minimises animations and transitions across the app."
          checked={value.reduceMotion}
          onChange={(reduceMotion) => onChange({ reduceMotion })}
        />
      </div>
    </SettingsGroup>
  )
}
