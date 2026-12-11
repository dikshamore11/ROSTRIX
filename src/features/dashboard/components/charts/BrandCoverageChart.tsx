import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { FilterChips } from '@/components/ui/FilterChips'
import { SectionCard } from '@/components/ui/SectionCard'
import type { BrandCoveragePoint } from '@/services/dashboardService'
import { axisTick, CHART_COLORS, coverageColor, tooltipContentStyle, tooltipLabelStyle } from '../../chartTheme'

type Filter = 'all' | 'below'

interface Props {
  data: BrandCoveragePoint[]
  monthLabel: string
}

export function BrandCoverageChart({ data, monthLabel }: Props) {
  const [filter, setFilter] = useState<Filter>('all')
  const below = data.filter((b) => b.coverage < b.targetCoverage)
  const rows = filter === 'all' ? data : below
  const target = data[0]?.targetCoverage ?? 95

  return (
    <SectionCard
      title="Brand coverage performance"
      description={`Forecast staffing vs requirement · next 14 days · ${monthLabel}`}
      action={
        <FilterChips<Filter>
          label="Brand filter"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All', count: data.length },
            { value: 'below', label: 'Below target', count: below.length },
          ]}
        />
      }
    >
      <div className="mb-2 flex flex-wrap items-center gap-4 text-xs text-muted">
        <Legend color={CHART_COLORS.brand} label="On target" />
        <Legend color={CHART_COLORS.warning} label="Within 10%" />
        <Legend color={CHART_COLORS.danger} label="Critical" />
        <span className="flex items-center gap-1.5">
          <span className="h-3 border-l-2 border-dashed border-slate-400" /> Target {target}%
        </span>
      </div>
      <div style={{ height: Math.max(rows.length * 30 + 40, 160) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }} barCategoryGap={6}>
            <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} />
            <XAxis type="number" domain={[0, 100]} tick={axisTick} axisLine={false} tickLine={false} unit="%" />
            <YAxis type="category" dataKey="name" width={128} tick={{ ...axisTick, fill: '#4b5168' }} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: 'rgba(99, 102, 241, 0.06)' }}
              contentStyle={tooltipContentStyle}
              labelStyle={tooltipLabelStyle}
              formatter={(value) => [`${value}%`, 'Coverage']}
            />
            <ReferenceLine x={target} stroke="#94a3b8" strokeDasharray="4 4" />
            <Bar dataKey="coverage" radius={[0, 6, 6, 0]} maxBarSize={18}>
              {rows.map((b) => (
                <Cell key={b.id} fill={coverageColor(b.coverage, b.targetCoverage)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </SectionCard>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="size-2.5 rounded-sm" style={{ backgroundColor: color }} /> {label}
    </span>
  )
}
