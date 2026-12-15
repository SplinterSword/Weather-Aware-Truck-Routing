import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router/dom'
import { Toaster } from '@/components/ui/toaster'
import { RouteResultsProvider } from '@/features/routing/state/RouteResultsProvider'
import { router } from '@/routes'

const queryClient = new QueryClient()

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouteResultsProvider>
        <Toaster />
        <RouterProvider router={router} />
      </RouteResultsProvider>
    </QueryClientProvider>
  )
}
