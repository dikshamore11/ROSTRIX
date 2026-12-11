import { useProcesses } from '@/hooks/useBrands'

/** Breadcrumb label for /processes/:processId — live process name. */
export function ProcessCrumb({ id }: { id?: string }) {
  const process = useProcesses().find((p) => p.id === id)
  return <>{process?.name ?? id ?? 'Process'}</>
}
