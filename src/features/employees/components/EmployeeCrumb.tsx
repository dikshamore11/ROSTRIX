import { useEmployee } from '@/hooks/useEmployees'

/** Breadcrumb label for /employees/:employeeId — stays in sync with edits. */
export function EmployeeCrumb({ id }: { id?: string }) {
  const employee = useEmployee(id)
  return <>{employee?.name ?? id ?? 'Employee'}</>
}
