import { LoaderCircle, Workflow } from 'lucide-react'
import { useState } from 'react'
import { Field } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { processService, ProcessValidationError } from '@/services/processService'
import type { Process } from '@/types/domain'
import { cn } from '@/utils/cn'

interface Props {
  open: boolean
  onClose: () => void
  onCreated: (process: Process) => void
}

/** Creates a manager-defined process (e.g. "Returns & Exchanges"). */
export function CustomProcessModal({ open, onClose, onCreated }: Props) {
  if (!open) return null
  return <CustomProcessForm onClose={onClose} onCreated={onCreated} />
}

function CustomProcessForm({ onClose, onCreated }: Omit<Props, 'open'>) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [description, setDescription] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [serverError, setServerError] = useState<{ field: 'name' | 'shortName'; message: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const nameError = !name.trim()
    ? 'Process name is required.'
    : name.trim().length < 3
      ? 'Enter at least 3 characters.'
      : processService.isNameTaken(name)
        ? 'A process with this name already exists.'
        : serverError?.field === 'name'
          ? serverError.message
          : undefined
  const codeError = !code.trim()
    ? 'Short code is required.'
    : !/^[A-Z]{2,5}$/.test(code.trim())
      ? 'Use 2–5 letters, e.g. COD.'
      : processService.isCodeTaken(code)
        ? 'This code is already used.'
        : serverError?.field === 'shortName'
          ? serverError.message
          : undefined

  const suggestCode = () => {
    if (code || !name.trim()) return
    const words = name.trim().split(/[\s&/-]+/).filter(Boolean)
    setCode((words.length > 1 ? words.map((w) => w[0]).join('') : name.trim().slice(0, 3)).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5))
  }

  const submit = async () => {
    setSubmitted(true)
    if (nameError || codeError) return
    setSaving(true)
    try {
      const process = await processService.createCustom({ name, shortName: code, description })
      toast({ title: 'Custom process created', description: `${process.name} (${process.shortName}) is now available to every brand.`, tone: 'success' })
      onCreated(process)
      onClose()
    } catch (err) {
      if (err instanceof ProcessValidationError && (err.field === 'name' || err.field === 'shortName')) setServerError({ field: err.field, message: err.message })
      else toast({ title: 'Could not create process', description: err instanceof Error ? err.message : 'Unexpected error', tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="New custom process"
      description="Add a process beyond CS, ACC, Retention and NDR — e.g. COD verification or social media care."
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <Workflow className="size-5" />
        </span>
      }
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="custom-process-form" className="btn btn-primary" disabled={saving}>
            {saving && <LoaderCircle className="size-4 animate-spin" />} Create process
          </button>
        </>
      }
    >
      <form
        id="custom-process-form"
        noValidate
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <Field label="Process name" htmlFor="cp-name" required error={submitted ? nameError : undefined} className="sm:col-span-2">
          <input
            id="cp-name"
            className={cn('input', submitted && nameError && 'input-invalid')}
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setServerError(null)
            }}
            onBlur={suggestCode}
            placeholder="e.g. COD Verification"
            autoFocus
          />
        </Field>
        <Field label="Short code" htmlFor="cp-code" required error={submitted ? codeError : undefined}>
          <input
            id="cp-code"
            className={cn('input font-mono uppercase', submitted && codeError && 'input-invalid')}
            value={code}
            maxLength={5}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase())
              setServerError(null)
            }}
            placeholder="COD"
          />
        </Field>
        <Field label="Description" htmlFor="cp-desc" hint="Optional · shown on brand process cards" className="sm:col-span-3">
          <textarea id="cp-desc" rows={2} maxLength={200} className="input min-h-16 py-2" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </form>
    </Modal>
  )
}
