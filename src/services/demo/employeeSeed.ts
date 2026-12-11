/**
 * DEMO SEED — fictional employees used to initialise the local employee store.
 * All names, emails (example domain) and phone numbers are fictional.
 */
import { EMAIL_DOMAIN } from '@/lib/workforce'
import type { BrandAssignment, Designation, Employee, EmploymentStatus, ShiftId, Weekday } from '@/types/domain'
import { addDays, toIsoDate } from '@/utils/date'

type SeedRow = {
  name: string
  designation: Designation
  pod: 'aurora' | 'nova' | 'zenith' | 'vertex'
  /** Trained processes (keys), primary first. */
  processes: string[]
  /** Brand assignments: space-separated `brand=proc+proc` entries. */
  work: string
  shift: ShiftId
  off: Weekday[]
  /** ISO date, or a negative number meaning "N days ago". */
  joined: string | number
  location: string
  status?: EmploymentStatus
}

const POD_LEADS: Record<SeedRow['pod'], string> = {
  aurora: 'EMP-1001',
  nova: 'EMP-1010',
  zenith: 'EMP-1018',
  vertex: 'EMP-1026',
}

const ROWS: SeedRow[] = [
  // ── Pod Aurora ───────────────────────────────────────────────────────────
  { name: 'Priya Sharma', designation: 'Pod Lead', pod: 'aurora', processes: ['cs', 'retention'], work: 'lumora=cs+retention', shift: 'general', off: ['sun'], joined: '2019-06-17', location: 'Pune' },
  { name: 'Aarav Patel', designation: 'Senior Associate', pod: 'aurora', processes: ['cs', 'acc'], work: 'lumora=cs+acc brewvara=acc', shift: 'morning', off: ['mon'], joined: '2021-02-08', location: 'Pune' },
  { name: 'Neha Gupta', designation: 'Associate', pod: 'aurora', processes: ['cs'], work: 'lumora=cs bloomkin=cs', shift: 'morning', off: ['tue'], joined: '2022-09-19', location: 'Pune' },
  { name: 'Rohan Das', designation: 'Associate', pod: 'aurora', processes: ['cs', 'ndr'], work: 'brewvara=cs+ndr', shift: 'evening', off: ['thu'], joined: '2023-01-09', location: 'Kolkata' },
  { name: 'Sneha Reddy', designation: 'Subject Matter Expert', pod: 'aurora', processes: ['cs', 'retention', 'ndr'], work: 'lumora=retention bloomkin=cs+ndr', shift: 'general', off: ['sat'], joined: '2020-11-23', location: 'Hyderabad' },
  { name: 'Vikram Singh', designation: 'Senior Associate', pod: 'aurora', processes: ['ndr', 'returns'], work: 'bloomkin=ndr+returns brewvara=ndr', shift: 'evening', off: ['wed'], joined: '2021-07-05', location: 'Pune' },
  { name: 'Ishita Bose', designation: 'Associate', pod: 'aurora', processes: ['cs', 'returns'], work: 'bloomkin=cs+returns brewvara=cs', shift: 'general', off: ['fri'], joined: '2023-05-15', location: 'Kolkata' },
  { name: 'Arjun Nair', designation: 'Quality Analyst', pod: 'aurora', processes: ['cs', 'acc'], work: 'lumora=cs+acc brewvara=acc', shift: 'general', off: ['sun'], joined: '2022-03-14', location: 'Kochi' },
  { name: 'Kavya Menon', designation: 'Trainee', pod: 'aurora', processes: ['cs'], work: 'bloomkin=cs', shift: 'night', off: ['mon'], joined: -6, location: 'Remote' },
  // ── Pod Nova ─────────────────────────────────────────────────────────────
  { name: 'Rahul Verma', designation: 'Pod Lead', pod: 'nova', processes: ['cs', 'acc'], work: 'threadloom=cs+acc', shift: 'general', off: ['sun'], joined: '2018-10-01', location: 'Bengaluru' },
  { name: 'Meera Joshi', designation: 'Subject Matter Expert', pod: 'nova', processes: ['cs', 'retention'], work: 'nestora=cs+retention saanvika=retention', shift: 'morning', off: ['tue'], joined: '2020-04-20', location: 'Bengaluru' },
  { name: 'Aditya Kulkarni', designation: 'Associate', pod: 'nova', processes: ['cs'], work: 'threadloom=cs saanvika=cs', shift: 'morning', off: ['wed'], joined: '2022-12-05', location: 'Pune' },
  { name: 'Pooja Pillai', designation: 'Associate', pod: 'nova', processes: ['acc', 'cs'], work: 'threadloom=acc+cs', shift: 'evening', off: ['thu'], joined: '2023-03-27', location: 'Bengaluru' },
  { name: 'Siddharth Rao', designation: 'Associate', pod: 'nova', processes: ['cs', 'ndr'], work: 'nestora=ndr', shift: 'evening', off: ['wed'], joined: '2022-06-13', location: 'Bengaluru', status: 'on_leave' },
  { name: 'Tanvi Desai', designation: 'Senior Associate', pod: 'nova', processes: ['returns', 'cs'], work: 'threadloom=returns nestora=cs', shift: 'general', off: ['sat'], joined: '2021-09-06', location: 'Ahmedabad' },
  { name: 'Nikhil Chauhan', designation: 'Associate', pod: 'nova', processes: ['ndr'], work: 'nestora=ndr', shift: 'general', off: ['fri'], joined: '2023-08-21', location: 'Jaipur' },
  { name: 'Riya Kapoor', designation: 'Associate', pod: 'nova', processes: ['cs', 'retention'], work: 'saanvika=cs+retention nestora=retention', shift: 'night', off: ['mon'], joined: '2024-01-15', location: 'Delhi' },
  // ── Pod Zenith ───────────────────────────────────────────────────────────
  { name: 'Ananya Iyer', designation: 'Pod Lead', pod: 'zenith', processes: ['cs', 'retention'], work: 'vanaveda=cs+retention', shift: 'general', off: ['sun'], joined: '2019-02-11', location: 'Chennai' },
  { name: 'Kabir Malhotra', designation: 'Senior Associate', pod: 'zenith', processes: ['cs', 'acc'], work: 'tailtide=cs+acc', shift: 'morning', off: ['sat'], joined: '2021-11-29', location: 'Chandigarh' },
  { name: 'Divya Krishnan', designation: 'Quality Analyst', pod: 'zenith', processes: ['cs', 'ndr'], work: 'tailtide=ndr crumbwell=cs', shift: 'morning', off: ['tue'], joined: '2022-08-08', location: 'Chennai' },
  { name: 'Harsh Agarwal', designation: 'Associate', pod: 'zenith', processes: ['cs'], work: 'tailtide=cs vanaveda=cs', shift: 'evening', off: ['wed'], joined: '2023-02-13', location: 'Indore' },
  { name: 'Simran Kaur', designation: 'Associate', pod: 'zenith', processes: ['acc'], work: 'tailtide=acc', shift: 'evening', off: ['thu'], joined: '2023-10-02', location: 'Chandigarh' },
  { name: 'Yash Thakur', designation: 'Associate', pod: 'zenith', processes: ['ndr', 'cs'], work: 'tailtide=ndr crumbwell=ndr', shift: 'general', off: ['fri'], joined: '2022-05-23', location: 'Nagpur' },
  { name: 'Aditi Banerjee', designation: 'Trainee', pod: 'zenith', processes: ['retention'], work: 'vanaveda=retention', shift: 'general', off: ['mon'], joined: -13, location: 'Kolkata' },
  { name: 'Manav Saxena', designation: 'Associate', pod: 'zenith', processes: ['cs'], work: 'vanaveda=cs', shift: 'night', off: ['tue'], joined: '2024-04-08', location: 'Lucknow' },
  // ── Pod Vertex ───────────────────────────────────────────────────────────
  { name: 'Karan Mehta', designation: 'Pod Lead', pod: 'vertex', processes: ['cs', 'ndr'], work: 'voltrix=cs+ndr', shift: 'general', off: ['sun'], joined: '2018-07-16', location: 'Mumbai' },
  { name: 'Shruti Mishra', designation: 'Subject Matter Expert', pod: 'vertex', processes: ['cs', 'returns'], work: 'voltrix=cs+returns', shift: 'morning', off: ['sat'], joined: '2020-01-06', location: 'Mumbai' },
  { name: 'Varun Bhatt', designation: 'Associate', pod: 'vertex', processes: ['cs', 'acc'], work: 'strideloop=cs+acc', shift: 'morning', off: ['wed'], joined: '2022-10-17', location: 'Surat' },
  { name: 'Nisha Jain', designation: 'Associate', pod: 'vertex', processes: ['cs'], work: 'voltrix=cs', shift: 'general', off: ['thu'], joined: '2023-06-05', location: 'Mumbai', status: 'on_leave' },
  { name: 'Omkar Patil', designation: 'Senior Associate', pod: 'vertex', processes: ['ndr', 'returns'], work: 'voltrix=ndr+returns', shift: 'evening', off: ['fri'], joined: '2021-03-22', location: 'Mumbai' },
  { name: 'Lakshmi Subramanian', designation: 'Quality Analyst', pod: 'vertex', processes: ['cs', 'acc'], work: 'strideloop=acc mirelle=cs+acc', shift: 'general', off: ['mon'], joined: '2022-01-31', location: 'Chennai' },
  { name: 'Farhan Qureshi', designation: 'Trainee', pod: 'vertex', processes: ['cs'], work: 'voltrix=cs', shift: 'night', off: ['tue'], joined: -20, location: 'Hyderabad' },
  // ── Former employees ─────────────────────────────────────────────────────
  { name: 'Gaurav Sethi', designation: 'Associate', pod: 'nova', processes: ['cs'], work: '', shift: 'evening', off: ['sat'], joined: '2021-05-10', location: 'Delhi', status: 'inactive' },
  { name: 'Deepika Rao', designation: 'Associate', pod: 'vertex', processes: ['ndr'], work: '', shift: 'morning', off: ['sun'], joined: '2022-02-14', location: 'Mumbai', status: 'inactive' },
]

const emailFor = (name: string) =>
  `${name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z\s]/g, '')
    .trim()
    .split(/\s+/)
    .join('.')}@${EMAIL_DOMAIN}`

/** Deterministic fictional mobile number. */
const phoneFor = (index: number) => {
  const n = String(9_812_340_000 + index * 7_919).slice(0, 10)
  return `+91 ${n.slice(0, 5)} ${n.slice(5)}`
}

const BRAND_IDS: Record<string, string> = {
  lumora: 'BR-101', brewvara: 'BR-102', threadloom: 'BR-103', nestora: 'BR-104', tailtide: 'BR-105', vanaveda: 'BR-106',
  bloomkin: 'BR-107', voltrix: 'BR-108', saanvika: 'BR-109', strideloop: 'BR-110', crumbwell: 'BR-111', mirelle: 'BR-112',
}

const parseWork = (work: string): BrandAssignment[] =>
  work
    .split(/\s+/)
    .filter(Boolean)
    .map((entry) => {
      const [brand, processes] = entry.split('=')
      return { brandId: BRAND_IDS[brand], processIds: processes.split('+').map((p) => `proc-${p}`) }
    })

export function buildEmployeeSeed(): Employee[] {
  const now = new Date().toISOString()
  return ROWS.map((row, index) => {
    const id = `EMP-${1001 + index}`
    return {
      id,
      name: row.name,
      email: emailFor(row.name),
      phone: phoneFor(index),
      designation: row.designation,
      podId: `pod-${row.pod}`,
      podLeadId: row.designation === 'Pod Lead' ? null : POD_LEADS[row.pod],
      joiningDate: typeof row.joined === 'number' ? toIsoDate(addDays(new Date(), row.joined)) : row.joined,
      status: row.status ?? 'active',
      processIds: row.processes.map((p) => `proc-${p}`),
      assignments: parseWork(row.work),
      weeklyOff: row.off,
      shift: row.shift,
      location: row.location,
      createdAt: now,
      updatedAt: now,
    }
  })
}
