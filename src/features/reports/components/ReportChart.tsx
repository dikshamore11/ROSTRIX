import { BarChart3 } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState } from '@/components/ui/EmptyState'
import { axisTick, CHART_COLORS, tooltipContentStyle, tooltipLabelStyle } from '@/features/dashboard/chartTheme'
import type { ReportChart as Chart } from '@/services/reportService'

/** Breakdown chart for the generated report (horizontal bars). */
export function ReportChart({ chart }: { chart: Chart }) {
  const fmt = (v: unknown) => (chart.unit === '%' ? `${v}%` : `${v} ${chart.unit}`)
  return (
    <div className="rounded-2xl border border-border bg-linear-to-br from-white via-white to-violet-50/50 p-4">
      <p className="mb-3 text-sm font-semibold">{chart.title}</p>
      {chart.data.length === 0 ? (
        <EmptyState icon={BarChart3} title="Nothing to chart" description="No values for these filters." />
      ) : (
        <div style={{ height: Math.max(140, chart.data.length * 30 + 30) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart.data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} />
              <XAxis type="number" tick={axisTick} axisLine={false} tickLine={false} domain={chart.unit === '%' ? [0, 100] : [0, 'auto']} tickFormatter={(v) => (chart.unit === '%' ? `${v}%` : String(v))} />
              <YAxis type="category" dataKey="name" width={130} tick={axisTick} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipContentStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: '#f5f3ff' }} formatter={(v) => [fmt(v), chart.title]} />
              <Bar dataKey="value" radius={[0, 6, 6, 0]} maxBarSize={18}>
                {chart.data.map((d) => (
                  <Cell key={d.name} fill={d.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
