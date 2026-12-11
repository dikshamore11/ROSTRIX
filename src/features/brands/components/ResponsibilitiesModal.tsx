import { LoaderCircle, Save, UserCog } from 'lucide-react'
import { useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { ToggleChips } from '@/features/employees/form/ToggleChips'
import { processesFor } from '@/lib/assignments'
import { AssignmentError, assignmentService } from '@/services/assignmentService'
import { findProcess } from '@/services/catalogService'
import type { Brand, Employee } from '@/types/domain'

interface Props {
  brand: Brand
  employee: Employee | null
  onClose: () => void
}

/** Edits which of the brand's processes one employee handles. */
export function ResponsibilitiesModal({ brand, employee, onClose }: Props) {
  if (!employee) return null
  return <Content key={employee.id} brand={brand} employee={employee} onClose={onClose} />
}

function Content({ brand, employee, onClose }: Props & { employee: Employee }) {
  const toast = useToast()
  const [value, setValue] = useState(() => processesFor(employee, brand.id))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    if (value.length === 0) return setError('Keep at least one process, or remove the employee from the brand instead.')
    setSaving(true)
    try {
      await assignmentService.setResponsibilities(brand.id, employee.id, value)
      toast({ title: 'Responsibilities updated', description: `${employee.name} now handles ${value.map((p) => findProcess(p)?.shortName).join(', ')} for ${brand.name}.`, tone: 'success' })
      onClose()
    } catch (err) {
      setError(err instanceof AssignmentError ? err.message : 'Could not save changes.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit responsibilities"
      description={`Processes ${employee.name.split(' ')[0]} handles for ${brand.name}.`}
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <UserCog className="size-5" />
        </span>
      }
      footer={
        <>
          {error && (
            <p className="mr-auto self-center text-xs font-medium text-danger" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />} Save
          </button>
        </>
      }
    >
      <div className="mb-4 flex items-center gap-3">
        <Avatar name={employee.name} size="md" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{employee.name}</p>
          <p className="truncate text-xs text-muted">
            {employee.id} · {employee.designation}
          </p>
        </div>
      </div>
      <ToggleChips
        label="Processes"
        columns="grid-cols-1 sm:grid-cols-2"
        options={brand.processes.map((r) => {
          const p = findProcess(r.processId)
          return {
            value: r.processId,
            label: p?.name ?? r.processId,
            hint: `${p?.shortName ?? ''} · min ${r.minStaff} on duty${employee.processIds.includes(r.processId) ? '' : ' · cross-skill'}`,
          }
        })}
        value={value}
        onChange={(v) => {
          setValue(v)
          setError(null)
        }}
      />
    </Modal>
  )
}
