import { Database, DatabaseBackup, Download, FileX, RotateCcw, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useToast } from '@/components/ui/toast-context'
import type { ConfirmRequest } from '@/features/brands/components/ConfirmDialog'
import { useRosterDrafts } from '@/hooks/useRoster'
import { rosterDraftService } from '@/services/rosterDraftService'
import { clearAppData, createBackup, parseBackup, restoreBackup, settingsService, storageUsage } from '@/services/settingsService'
import { formatMonthKey } from '@/utils/date'
import { SettingsGroup } from './shared'

const LABELS: Record<string, string> = {
  employees: 'Employees',
  brands: 'Brands',
  processes: 'Processes',
  pods: 'Pods',
  'pod-activity': 'Pod activity',
  leaves: 'Leave requests',
  'leave-types': 'Leave types',
  roster: 'Published rosters',
  'roster-drafts': 'Roster drafts',
  settings: 'Settings',
  'report-history': 'Report history',
  'sidebar-collapsed': 'Sidebar preference',
}

const labelOf = (key: string) => LABELS[key.replace(/^rostrix:/, '').replace(/:v\d+$/, '')] ?? key.replace(/^rostrix:/, '')
const kb = (bytes: number) => (bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(bytes < 10_240 ? 1 : 0)} KB`)
/** Typical browser localStorage quota (~5 MB of UTF-16). */
const QUOTA = 5 * 1024 * 1024

interface Props {
  onConfirm: (request: ConfirmRequest) => void
}

export function DataSection({ onConfirm }: Props) {
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const drafts = useRosterDrafts()
  // Recomputed on every render (drafts/settings changes re-render this section).
  const usage = storageUsage()
  const [, refresh] = useState(0)
  const openDrafts = Object.values(drafts).filter((d) => d.status === 'draft')
  const usedPct = Math.min(100, (usage.total / QUOTA) * 100)

  const exportBackup = () => {
    const backup = createBackup()
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = Object.assign(document.createElement('a'), { href: url, download: `rostrix-backup-${backup.exportedAt.slice(0, 10)}.json` })
    document.body.append(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast({ title: 'Backup downloaded', description: `${Object.keys(backup.data).length} data sets saved to a JSON file.`, tone: 'success' })
  }

  const importBackup = async (file: File) => {
    try {
      const backup = parseBackup(await file.text())
      onConfirm({
        title: 'Restore this backup?',
        description: `Everything in ROSTRIX will be replaced with the backup from ${new Date(backup.exportedAt).toLocaleString('en-IN')}. This can’t be undone.`,
        confirmLabel: 'Restore backup',
        onConfirm: async () => {
          restoreBackup(backup)
          window.location.reload()
        },
      })
    } catch (err) {
      toast({ title: 'Backup not restored', description: err instanceof Error ? err.message : 'The file could not be read.', tone: 'error' })
    }
  }

  return (
    <div className="space-y-5">
      <SettingsGroup icon={Database} title="Storage" description="ROSTRIX keeps all data in this browser. Use backups to move it or keep a copy.">
        <div className="mb-4">
          <div className="mb-1.5 flex items-center justify-between text-sm">
            <span className="font-medium">{kb(usage.total)} used</span>
            <span className="text-xs text-muted">of ~5 MB browser storage</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-muted" role="progressbar" aria-valuenow={Math.round(usedPct)} aria-valuemin={0} aria-valuemax={100} aria-label="Storage used">
            <div className="h-full rounded-full bg-linear-to-r from-brand-500 to-violet-500" style={{ width: `${Math.max(usedPct, 1)}%` }} />
          </div>
        </div>
        <ul className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {usage.keys.map((k) => (
            <li key={k.key} className="flex items-center justify-between gap-3">
              <span className="truncate text-muted">{labelOf(k.key)}</span>
              <span className="shrink-0 tabular-nums">{kb(k.bytes)}</span>
            </li>
          ))}
        </ul>
      </SettingsGroup>

      <SettingsGroup icon={DatabaseBackup} title="Backup & restore" description="Download everything as a JSON file, or restore a previous backup.">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-secondary" onClick={exportBackup}>
            <Download className="size-4" />
            Download backup
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => fileRef.current?.click()}>
            <Upload className="size-4" />
            Restore from file…
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-label="Backup file"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void importBackup(file)
            }}
          />
        </div>
      </SettingsGroup>

      <SettingsGroup icon={FileX} title="Danger zone" description="These actions can’t be undone. Consider downloading a backup first." className="border-rose-200">
        <div className="divide-y divide-border">
          <DangerRow
            title="Discard unpublished roster drafts"
            description={
              openDrafts.length
                ? `${openDrafts.length} draft${openDrafts.length === 1 ? '' : 's'}: ${openDrafts.map((d) => formatMonthKey(d.month)).join(', ')}. Published rosters are kept.`
                : 'There are no unpublished drafts.'
            }
            label="Discard drafts"
            disabled={openDrafts.length === 0}
            onClick={() =>
              onConfirm({
                title: 'Discard all roster drafts?',
                description: `${openDrafts.length} unpublished draft${openDrafts.length === 1 ? '' : 's'} will be deleted. Published rosters are not affected.`,
                confirmLabel: 'Discard drafts',
                onConfirm: async () => {
                  for (const d of openDrafts) rosterDraftService.discard(d.month)
                  toast({ title: 'Drafts discarded', tone: 'success' })
                },
              })
            }
          />
          <DangerRow
            title="Restore default settings"
            description="Resets organisation, profile, notification, appearance and roster settings. Your data is kept."
            label="Restore defaults"
            onClick={() =>
              onConfirm({
                title: 'Restore default settings?',
                description: 'Every setting returns to its default value. Employees, brands, leave and rosters are not changed.',
                confirmLabel: 'Restore defaults',
                onConfirm: async () => {
                  settingsService.resetSection('all')
                  refresh((n) => n + 1)
                  toast({ title: 'Settings restored to defaults', tone: 'success' })
                },
              })
            }
          />
          <DangerRow
            title="Reset demo data"
            description="Deletes all employees, brands, processes, pods, leave, rosters, report history and settings, then reloads the original demo data."
            label="Reset demo data"
            onClick={() =>
              onConfirm({
                title: 'Reset all demo data?',
                description: 'All changes you have made in ROSTRIX will be permanently deleted and the original demo data will be loaded.',
                confirmLabel: 'Reset everything',
                onConfirm: async () => {
                  clearAppData()
                  window.location.reload()
                },
              })
            }
          />
        </div>
      </SettingsGroup>
    </div>
  )
}

function DangerRow({ title, description, label, onClick, disabled }: { title: string; description: string; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted">{description}</p>
      </div>
      <button type="button" className="btn btn-danger shrink-0" onClick={onClick} disabled={disabled}>
        <RotateCcw className="size-4" />
        {label}
      </button>
    </div>
  )
}
