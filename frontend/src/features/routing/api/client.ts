import axios from 'axios'
import { API_BASE_URL } from '@/config/app'
import type { GeocodeSuggestion, RouteRequest, RouteResponse } from '../types'

const http = axios.create({
  baseURL: API_BASE_URL || undefined,
  timeout: 15000,
})

export async function fetchRoutes(request: RouteRequest): Promise<RouteResponse> {
  if (!API_BASE_URL) {
    throw new Error('Backend URL is not configured. Set VITE_API_URL.')
  }

  const { data } = await http.post<RouteResponse>('/api/routes', request)
  return data
}

export async function fetchGeocodeSuggestions(
  query: string,
): Promise<GeocodeSuggestion[]> {
  if (!API_BASE_URL) {
    throw new Error('Backend URL is not configured. Set VITE_API_URL.')
  }

  const { data } = await http.get<GeocodeSuggestion[]>('/api/geocode', {
    params: { q: query },
  })
  return data
}
