import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { SectionCard } from '@/components/ui/SectionCard'
import { ROUTES } from '@/lib/navigation'
import type { PodAllocation } from '@/services/dashboardService'
import { cn } from '@/utils/cn'
import { tooltipContentStyle } from '../../chartTheme'

interface Props {
  data: PodAllocation[]
}

export function WorkforceAllocationChart({ data }: Props) {
  const navigate = useNavigate()
  const [active, setActive] = useState<string | null>(null)
  const total = data.reduce((sum, d) => sum + d.value, 0)
  const highlighted = data.find((d) => d.podId === active)

  return (
    <SectionCard title="Workforce allocation" description="Employees distributed across pods">
      <div className="flex flex-col items-center gap-6 sm:flex-row lg:flex-col 2xl:flex-row">
        <div className="relative size-48 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                innerRadius="68%"
                outerRadius="100%"
                paddingAngle={3}
                cornerRadius={6}
                stroke="none"
                onMouseEnter={(_, index) => setActive(data[index]?.podId ?? null)}
                onMouseLeave={() => setActive(null)}
              >
                {data.map((d) => (
                  <Cell key={d.podId} fill={d.color} opacity={active && active !== d.podId ? 0.35 : 1} className="transition-opacity" />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipContentStyle} formatter={(value, name) => [`${value} employees`, `Pod ${name}`]} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
            <div>
              <p className="text-3xl font-semibold tabular-nums">{highlighted?.value ?? total}</p>
              <p className="text-xs text-muted">{highlighted ? `Pod ${highlighted.name}` : 'Total employees'}</p>
            </div>
          </div>
        </div>

        <ul className="grid w-full grid-cols-2 gap-1 sm:grid-cols-1">
          {data.map((d) => (
            <li key={d.podId}>
              <button
                type="button"
                onMouseEnter={() => setActive(d.podId)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(d.podId)}
                onBlur={() => setActive(null)}
                onClick={() => navigate(ROUTES.pods)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-surface-muted',
                  active === d.podId && 'bg-surface-muted',
                )}
              >
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: d.color }} aria-hidden="true" />
                <span className="flex-1 truncate text-sm font-medium">{d.name}</span>
                <span className="text-sm tabular-nums">{d.value}</span>
                <span className="w-9 text-right text-xs text-muted tabular-nums">{Math.round((d.value / total) * 100)}%</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </SectionCard>
  )
}
