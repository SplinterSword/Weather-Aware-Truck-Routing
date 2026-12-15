import type { SampleInterval } from '@/config/app'
import type { LngLat } from '@/types/geo'

export type RiskLevel = 'low' | 'moderate' | 'high' | 'severe' | 'no_travel'

export interface WeatherSample {
  wind_mph: number
  rain_in_hr: number
  snow_in_hr: number
}

export interface Checkpoint {
  mile: number
  lng: number
  lat: number
  eta: string
  weather: WeatherSample
  risk: RiskLevel
  reason: string
}

export interface RouteSummary {
  distance_mi: number
  duration_min: number
  average_risk: number
  risk_miles: Record<RiskLevel, number>
}

export interface RouteOption {
  id: string
  label: string
  summary: RouteSummary
  geometry: LngLat[]
  sampling: Record<SampleInterval, Checkpoint[]>
}

export interface ForecastCell {
  hour: number
  lng: number
  lat: number
  intensity: number
  risk: RiskLevel
}

export interface GeocodeSuggestion {
  label: string
  lng: number
  lat: number
}

export interface Waypoint {
  label: string
  lng: number
  lat: number
}

export interface RouteRequest {
  origin: string
  destination: string
  departure_at: string
  load_weight_lb: number
}

/** Locked API contract — see frontend/skill.md. */
export interface RouteForecast {
  route_id: string
  cells: ForecastCell[]
}

export interface RouteResponse {
  request_id: string
  origin: Waypoint
  destination: Waypoint
  departure_at: string
  load_weight_lb: number
  recommended_route_id: string
  recommendation_reason: string
  routes: RouteOption[]
  forecast: { routes: RouteForecast[] }
}

export type { SampleInterval }
