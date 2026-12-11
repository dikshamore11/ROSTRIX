import { Link } from 'react-router-dom'
import { ROUTES } from '@/lib/navigation'

export function NotFoundPage() {
  return (
    <div className="page items-center py-24 text-center">
      <p className="badge badge-neutral">404</p>
      <h1 className="page-title">Page not found</h1>
      <p className="text-muted">The page you are looking for does not exist.</p>
      <Link to={ROUTES.dashboard} className="btn btn-primary">
        Back to dashboard
      </Link>
    </div>
  )
}
