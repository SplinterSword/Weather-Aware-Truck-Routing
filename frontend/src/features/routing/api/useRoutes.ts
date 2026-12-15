import { useMutation } from '@tanstack/react-query'
import type { RouteRequest } from '../types'
import { fetchRoutes } from './client'

export function useRoutes() {
  return useMutation({
    mutationFn: (request: RouteRequest) => fetchRoutes(request),
  })
}
