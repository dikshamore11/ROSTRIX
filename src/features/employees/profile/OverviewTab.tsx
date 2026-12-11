import { Briefcase, CalendarDays, CalendarOff, Clock, Hash, Mail, MapPin, Phone, ShieldCheck, Boxes, UserRound, UserRoundCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { SectionCard } from '@/components/ui/SectionCard'
import { ROUTES } from '@/lib/navigation'
import { EMPLOYMENT_STATUS, formatShift, formatWeeklyOff } from '@/lib/workforce'
import { findPod } from '@/services/catalogService'
import type { MonthSummary } from '@/services/rosterService'
import type { Employee, LeaveRequest, RosterDay } from '@/types/domain'
import { parseIsoDate } from '@/utils/date'
import { InfoList } from './InfoList'
import { formatTenure } from './profileUtils'
import { AttendanceSummary, UpcomingLeavesList, WeekStrip } from './widgets'

interface Props {
  employee: Employee
  podLead?: Employee
  monthSummary: MonthSummary
  monthLabel: string
  week: RosterDay[]
  upcomingLeaves: LeaveRequest[]
  onShowAvailability: () => void
}

export function OverviewTab({ employee, podLead, monthSummary, monthLabel, week, upcomingLeaves, onShowAvailability }: Props) {
  const pod = findPod(employee.podId)

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        <SectionCard title="Personal information" description="Contact and identity details">
          <InfoList
            items={[
              { label: 'Full name', value: employee.name, icon: UserRound },
              { label: 'Employee ID', value: <span className="font-mono">{employee.id}</span>, icon: Hash },
              { label: 'Email', value: <a className="hover:text-brand-600" href={`mailto:${employee.email}`}>{employee.email}</a>, icon: Mail },
              { label: 'Phone', value: employee.phone, icon: Phone },
              { label: 'Location', value: employee.location || '—', icon: MapPin },
              {
                label: 'Joining date',
                value: `${parseIsoDate(employee.joiningDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })} · ${formatTenure(employee.joiningDate)}`,
                icon: CalendarDays,
              },
            ]}
          />
        </SectionCard>

        <SectionCard title="Role & team" description="Designation, pod and reporting line">
          <InfoList
            items={[
              { label: 'Designation', value: employee.designation, icon: Briefcase },
              { label: 'Employment status', value: EMPLOYMENT_STATUS[employee.status].label, icon: ShieldCheck },
              { label: 'Pod', value: pod ? `Pod ${pod.name}` : '—', icon: Boxes },
              {
                label: 'Pod lead',
                value:
                  employee.designation === 'Pod Lead' ? (
                    'Leads this pod'
                  ) : podLead ? (
                    <Link to={`${ROUTES.employees}/${podLead.id}`} className="text-brand-600 hover:underline">
                      {podLead.name}
                    </Link>
                  ) : (
                    <span className="text-warning">Unassigned</span>
                  ),
                icon: UserRoundCheck,
              },
              { label: 'Default shift', value: formatShift(employee.shift), icon: Clock },
              { label: 'Weekly off', value: formatWeeklyOff(employee.weeklyOff), icon: CalendarOff },
            ]}
          />
        </SectionCard>

        <SectionCard
          title="Roster overview"
          description="Next 7 days, derived from shift, weekly offs, leave and holidays"
          action={
            <button type="button" onClick={onShowAvailability} className="text-xs font-semibold text-brand-600 hover:underline">
              Full calendar
            </button>
          }
        >
          <WeekStrip days={week} />
        </SectionCard>
      </div>

      <div className="space-y-6">
        <SectionCard title="Monthly attendance" description="Current month to date">
          <AttendanceSummary summary={monthSummary} monthLabel={monthLabel} />
        </SectionCard>
        <SectionCard title="Upcoming leaves" description="Approved, pending and ongoing">
          <UpcomingLeavesList leaves={upcomingLeaves} />
        </SectionCard>
      </div>
    </div>
  )
}
