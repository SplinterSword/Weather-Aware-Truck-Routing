import axios from 'axios'
import { API_BASE_URL } from '@/config/app'
import type { RouteRequest, RouteResponse } from '../types'
import { createMockResponse } from './mock'

const http = axios.create({
  baseURL: API_BASE_URL || undefined,
  timeout: 15000,
})

export async function fetchRoutes(request: RouteRequest): Promise<RouteResponse> {
  if (!API_BASE_URL) {
    await new Promise((resolve) => setTimeout(resolve, 650))
    return createMockResponse(request)
  }

  const { data } = await http.post<RouteResponse>('/api/routes', request)
  return data
}
