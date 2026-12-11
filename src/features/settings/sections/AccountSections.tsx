import { Building, CircleUser } from 'lucide-react'
import { Field } from '@/components/ui/Field'
import { Select } from '@/components/ui/Select'
import { initialsOf, LANDING_PAGES, type LandingPage } from '@/services/settingsService'
import { cn } from '@/utils/cn'
import { SettingsGroup, type SectionProps } from './shared'

const TIMEZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York', 'UTC']
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD']

interface TextFieldProps {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  error?: string
  required?: boolean
  type?: string
  hint?: string
  placeholder?: string
  className?: string
}

function TextField({ id, label, value, onChange, error, required, type = 'text', hint, placeholder, className }: TextFieldProps) {
  return (
    <Field label={label} htmlFor={id} required={required} error={error} hint={hint} className={className}>
      <input
        id={id}
        type={type}
        className={cn('input', error && 'input-invalid')}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
    </Field>
  )
}

export function OrganisationSection({ value, onChange, errors }: SectionProps<'organisation'>) {
  const e = (k: string) => errors[`organisation.${k}`]
  return (
    <SettingsGroup icon={Building} title="Organisation profile" description="Shown in the user menu, report letterheads and exported files.">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="org-name" label="Display name" required value={value.name} onChange={(name) => onChange({ name })} error={e('name')} />
        <TextField id="org-legal" label="Legal name" required value={value.legalName} onChange={(legalName) => onChange({ legalName })} error={e('legalName')} />
        <TextField id="org-industry" label="Industry" value={value.industry} onChange={(industry) => onChange({ industry })} />
        <TextField id="org-email" label="Contact email" type="email" required value={value.email} onChange={(email) => onChange({ email })} error={e('email')} />
        <TextField id="org-phone" label="Phone" type="tel" value={value.phone} onChange={(phone) => onChange({ phone })} error={e('phone')} />
        <TextField id="org-website" label="Website" type="url" placeholder="https://" value={value.website} onChange={(website) => onChange({ website })} error={e('website')} />
        <Field label="Address" htmlFor="org-address" error={e('address')} className="sm:col-span-2">
          <textarea id="org-address" rows={2} className={cn('input h-auto py-2', e('address') && 'input-invalid')} value={value.address} onChange={(ev) => onChange({ address: ev.target.value })} />
        </Field>
        <Field label="Time zone" htmlFor="org-tz">
          <Select id="org-tz" value={value.timezone} onChange={(ev) => onChange({ timezone: ev.target.value })}>
            {TIMEZONES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
        <Field label="Currency" htmlFor="org-currency">
          <Select id="org-currency" value={value.currency} onChange={(ev) => onChange({ currency: ev.target.value })}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
      </div>
    </SettingsGroup>
  )
}

export function ProfileSection({ value, onChange, errors }: SectionProps<'profile'>) {
  const e = (k: string) => errors[`profile.${k}`]
  return (
    <SettingsGroup icon={CircleUser} title="Your profile" description="Your name appears in the greeting, the user menu and as the approver on leave decisions.">
      <div className="mb-6 flex items-center gap-4 rounded-2xl bg-linear-to-r from-brand-50 via-violet-50 to-sky-50 p-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-brand-500 to-violet-500 text-lg font-semibold text-white shadow-md shadow-brand-600/25">
          {initialsOf(value.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{value.name.trim() || 'Your name'}</p>
          <p className="truncate text-sm text-muted">
            {value.jobTitle.trim() || 'Job title'} · {value.email.trim() || 'email'}
          </p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="profile-name" label="Full name" required value={value.name} onChange={(name) => onChange({ name })} error={e('name')} />
        <TextField id="profile-title" label="Job title" required value={value.jobTitle} onChange={(jobTitle) => onChange({ jobTitle })} error={e('jobTitle')} />
        <TextField id="profile-email" label="Email" type="email" required value={value.email} onChange={(email) => onChange({ email })} error={e('email')} />
        <TextField id="profile-phone" label="Phone" type="tel" value={value.phone} onChange={(phone) => onChange({ phone })} error={e('phone')} />
        <Field label="Start page" htmlFor="profile-landing" hint="Opened when you launch ROSTRIX from its home address." className="sm:col-span-2">
          <Select id="profile-landing" value={value.landingPage} onChange={(ev) => onChange({ landingPage: ev.target.value as LandingPage })}>
            {LANDING_PAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </SettingsGroup>
  )
}
