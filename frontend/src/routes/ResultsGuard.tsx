import { Navigate } from 'react-router'
import { RouteResultsPage } from '@/features/routing/components/RouteResultsPage'
import { useRouteResults } from '@/features/routing/state/routeResultsContext'

export function ResultsGuard() {
  const { response } = useRouteResults()
  if (!response) return <Navigate to="/" replace />
  return <RouteResultsPage />
}
