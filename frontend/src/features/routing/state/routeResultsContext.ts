import { createContext, useContext } from 'react'
import type { RouteRequest, RouteResponse } from '../types'

export interface RouteResultsState {
  request: RouteRequest | null
  response: RouteResponse | null
  setResults: (request: RouteRequest, response: RouteResponse) => void
  clearResults: () => void
}

export const RouteResultsContext = createContext<RouteResultsState | null>(null)

export function useRouteResults(): RouteResultsState {
  const context = useContext(RouteResultsContext)
  if (!context) throw new Error('useRouteResults must be used within RouteResultsProvider')
  return context
}
