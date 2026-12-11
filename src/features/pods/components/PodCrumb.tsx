import { usePods } from '@/hooks/usePods'

/** Breadcrumb label for /pods/:podId — live pod name. */
export function PodCrumb({ id }: { id?: string }) {
  const pod = usePods().find((p) => p.id === id)
  return <>{pod ? `Pod ${pod.name}` : (id ?? 'Pod')}</>
}
