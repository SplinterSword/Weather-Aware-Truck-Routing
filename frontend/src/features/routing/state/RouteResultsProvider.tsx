import { useMemo, useState, type ReactNode } from 'react'
import type { RouteRequest, RouteResponse } from '../types'
import { RouteResultsContext, type RouteResultsState } from './routeResultsContext'

export function RouteResultsProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<RouteRequest | null>(null)
  const [response, setResponse] = useState<RouteResponse | null>(null)

  const value = useMemo<RouteResultsState>(
    () => ({
      request,
      response,
      setResults: (nextRequest: RouteRequest, nextResponse: RouteResponse) => {
        setRequest(nextRequest)
        setResponse(nextResponse)
      },
      clearResults: () => {
        setRequest(null)
        setResponse(null)
      },
    }),
    [request, response],
  )

  return <RouteResultsContext.Provider value={value}>{children}</RouteResultsContext.Provider>
}
