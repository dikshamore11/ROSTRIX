import { useBrand } from '@/hooks/useBrands'

/** Breadcrumb label for /brands/:brandId — live brand name. */
export function BrandCrumb({ id }: { id?: string }) {
  const brand = useBrand(id)
  return <>{brand?.name ?? id ?? 'Brand'}</>
}
