import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { SectionCard } from '@/components/ui/SectionCard'
import type { ProcessDistributionRow } from '@/services/dashboardService'
import type { Pod } from '@/types/domain'
import { axisTick, CHART_COLORS, tooltipContentStyle, tooltipLabelStyle } from '../../chartTheme'

interface Props {
  data: ProcessDistributionRow[]
  pods: Pod[]
}

export function ProcessDistributionChart({ data, pods }: Props) {
  return (
    <SectionCard title="Process-wise distribution" description="Headcount per process, stacked by pod">
      <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-muted">
        {pods.map((pod) => (
          <span key={pod.id} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: pod.color }} aria-hidden="true" />
            Pod {pod.name}
          </span>
        ))}
      </div>
      <div className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
            <XAxis dataKey="process" tick={axisTick} axisLine={false} tickLine={false} interval={0} dy={6} />
            <YAxis tick={axisTick} axisLine={false} tickLine={false} allowDecimals={false} />
            <Tooltip
              cursor={{ fill: 'rgba(99, 102, 241, 0.06)' }}
              contentStyle={tooltipContentStyle}
              labelStyle={tooltipLabelStyle}
              formatter={(value, name) => [value, `Pod ${name}`]}
            />
            {pods.map((pod, i) => (
              <Bar
                key={pod.id}
                dataKey={pod.name}
                stackId="pods"
                fill={pod.color}
                maxBarSize={44}
                radius={i === pods.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </SectionCard>
  )
}
