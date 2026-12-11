import { PencilLine, Workflow } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { BrandStack } from '@/features/processes/components/BrandStack'
import { ProcessTile } from '@/features/processes/components/ProcessTile'
import { ROUTES } from '@/lib/navigation'
import { PROCESS_HEALTH, type BrandCoverage, type ProcessHealth } from '@/services/coverageService'
import type { PodOverview } from '@/services/podMetrics'
import type { Process } from '@/types/domain'

interface Props {
  overview: PodOverview
  processes: Process[]
  coverageMap: Map<string, BrandCoverage>
  onEdit: () => void
}

const TH = 'px-3 py-3 font-medium whitespace-nowrap'
const SEVERITY: ProcessHealth[] = ['unstaffed', 'understaffed', 'at_risk', 'healthy']

export function ProcessesTab({ overview: o, processes, coverageMap, onEdit }: Props) {
  const active = o.members.filter((e) => e.status !== 'inactive')
  const rows = o.processIds
    .map((id) => processes.find((p) => p.id === id))
    .filter((p): p is Process => !!p)
    .map((process) => {
      const brands = o.brands.filter((b) => b.processes.some((r) => r.processId === process.id))
      const tracked = brands.filter((b) => coverageMap.get(b.id)?.tracked)
      const healths = tracked.map((b) => coverageMap.get(b.id)!.processes.find((c) => c.processId === process.id)?.health).filter((h): h is ProcessHealth => !!h)
      const worst = SEVERITY.find((s) => healths.includes(s))
      return {
        process,
        brands,
        viaBrands: brands.length > 0,
        trained: active.filter((e) => e.processIds.includes(process.id)).length,
        assigned: active.filter((e) => e.assignments.some((a) => a.processIds.includes(process.id))).length,
        required: tracked.reduce((s, b) => s + (b.processes.find((r) => r.processId === process.id)?.minStaff ?? 0), 0),
        worst: process.status === 'active' ? worst : undefined,
      }
    })

  return (
    <section className="card overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="section-title">Processes</h2>
          <p className="section-subtitle">Processes the team supports, who is trained and who is assigned.</p>
        </div>
        <button type="button" className="btn btn-secondary h-9" onClick={onEdit}>
          <PencilLine className="size-4" /> Edit processes
        </button>
      </header>
      {rows.length === 0 ? (
        <EmptyState icon={Workflow} title="No processes" description="Add supported processes or allocate brands to this pod." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-xs text-muted">
                <th scope="col" className={`${TH} pl-5`}>Process</th>
                <th scope="col" className={TH}>Pod brands running it</th>
                <th scope="col" className={TH}>Required / day</th>
                <th scope="col" className={TH}>Trained members</th>
                <th scope="col" className={TH}>Assigned members</th>
                <th scope="col" className={`${TH} pr-5`}>Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.process.id}>
                  <td className="py-3 pr-3 pl-5">
                    <Link to={`${ROUTES.processes}/${r.process.id}`} className="flex items-center gap-3 hover:text-brand-700">
                      <ProcessTile process={r.process} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{r.process.name}</span>
                        <span className="block text-[11px] text-muted">{r.viaBrands ? 'Run by pod brands' : 'Supported capability'}{r.process.status === 'inactive' && ' · Inactive'}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-3">
                    <BrandStack brands={r.brands} max={3} />
                  </td>
                  <td className="px-3 py-3 tabular-nums">{r.required || '—'}</td>
                  <td className="px-3 py-3 tabular-nums">{r.trained}</td>
                  <td className="px-3 py-3 tabular-nums">
                    <span className={r.viaBrands && r.assigned === 0 ? 'font-medium text-danger' : ''}>{r.assigned}</span>
                  </td>
                  <td className="py-3 pr-5 pl-3">{r.worst ? <Badge tone={PROCESS_HEALTH[r.worst].tone}>{PROCESS_HEALTH[r.worst].label}</Badge> : <span className="text-xs text-muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
