import { CalendarDays } from 'lucide-react'
import { describeSchedule } from '@/lib/brands'
import { findPod } from '@/services/catalogService'
import type { Brand } from '@/types/domain'
import type { BrandRow } from '../directory'
import { BrandActions } from './BrandActions'
import { BrandLogo } from './BrandLogo'
import { BrandStatusBadge } from './BrandStatusBadge'
import { CoverageMeter } from './CoverageMeter'
import { ProcessBadge } from './ProcessBadge'
import { StaffStack } from './StaffStack'

interface Props {
  rows: BrandRow[]
  onView: (b: Brand) => void
  onEdit: (b: Brand) => void
  onDelete: (b: Brand) => void
}

export function BrandGrid({ rows, onView, onEdit, onDelete }: Props) {
  return (
    <ul className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map(({ brand, coverage, staff }) => (
        <li key={brand.id}>
          <article
            onClick={() => onView(brand)}
            className="card card-interactive flex h-full cursor-pointer flex-col p-4"
            aria-label={brand.name}
          >
            <div className="flex items-start gap-3">
              <BrandLogo brand={brand} size="lg" />
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-semibold">{brand.name}</h3>
                <p className="truncate text-xs text-muted">
                  <span className="font-mono">{brand.id}</span> · {brand.industry}
                </p>
                <div className="mt-1.5">
                  <BrandStatusBadge status={brand.status} />
                </div>
              </div>
              <BrandActions brand={brand} onView={onView} onEdit={onEdit} onDelete={onDelete} className="-mt-1 -mr-1" />
            </div>
            <p className="mt-3 line-clamp-2 text-xs text-muted">{brand.description || 'No description yet.'}</p>
            <div className="mt-3 flex flex-wrap gap-1">
              {brand.processes.map((r) => (
                <ProcessBadge key={r.processId} processId={r.processId} />
              ))}
            </div>
            <div className="mt-auto space-y-3 pt-4">
              <div className="flex items-center justify-between gap-2 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-3.5" aria-hidden="true" /> {describeSchedule(brand.schedule)}
                </span>
                <span>Pod {findPod(brand.podId)?.name}</span>
              </div>
              <StaffStack staff={staff} max={5} />
              <CoverageMeter percent={coverage.percent} />
            </div>
          </article>
        </li>
      ))}
    </ul>
  )
}
