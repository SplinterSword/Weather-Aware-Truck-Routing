import { SAMPLE_INTERVALS, type SampleInterval } from '@/config/app'
import type { LngLat } from '@/types/geo'
import type {
  Checkpoint,
  ForecastCell,
  RiskLevel,
  RouteOption,
  RouteRequest,
  RouteResponse,
  WeatherSample,
} from '../types'

const ROUTE_PATHS: LngLat[][] = [
  [
    [-87.6298, 41.8781],
    [-89.65, 39.8],
    [-90.2, 38.63],
    [-93.5, 35.5],
    [-96.797, 32.7767],
  ],
  [
    [-87.6298, 41.8781],
    [-86.16, 39.77],
    [-86.78, 36.16],
    [-91.5, 34.5],
    [-96.797, 32.7767],
  ],
  [
    [-87.6298, 41.8781],
    [-91.5, 42.0],
    [-93.62, 41.59],
    [-94.58, 39.1],
    [-96.797, 32.7767],
  ],
]

const ROUTE_LABELS = [
  'Route A — via I-55',
  'Route B — via I-65 / I-24',
  'Route C — via I-80 / I-35',
]

const ROUTE_DURATIONS_MIN = [860, 910, 945]

const EARTH_RADIUS_MI = 3958.8

const RISK_SEVERITY: Record<RiskLevel, number> = {
  low: 0,
  moderate: 1,
  high: 2,
  severe: 3,
  no_travel: 4,
}

const RISK_SCORE: Record<RiskLevel, number> = {
  low: 0,
  moderate: 0.33,
  high: 0.66,
  severe: 1,
  no_travel: 1,
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180
}

function distanceMiles(a: LngLat, b: LngLat): number {
  const dLat = toRadians(b[1] - a[1])
  const dLng = toRadians(b[0] - a[0])
  const lat1 = toRadians(a[1])
  const lat2 = toRadians(b[1])
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_MI * Math.asin(Math.min(1, Math.sqrt(h)))
}

function pathLength(path: LngLat[]): number {
  let total = 0
  for (let i = 1; i < path.length; i += 1) total += distanceMiles(path[i - 1], path[i])
  return total
}

function pointAtMile(path: LngLat[], mile: number): LngLat {
  let remaining = mile
  for (let i = 1; i < path.length; i += 1) {
    const start = path[i - 1]
    const end = path[i]
    const segment = distanceMiles(start, end)
    if (remaining <= segment || i === path.length - 1) {
      const t = segment === 0 ? 0 : Math.min(1, remaining / segment)
      return [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t]
    }
    remaining -= segment
  }
  return path[path.length - 1]
}

function addMinutes(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString()
}

function round(value: number, places = 2): number {
  const factor = 10 ** places
  return Math.round(value * factor) / factor
}

function weatherAt(mile: number, routeIndex: number): WeatherSample {
  const wave = Math.abs(Math.sin(mile / 90 + routeIndex * 1.7))
  return {
    wind_mph: Math.round(16 + 42 * wave),
    rain_in_hr: round(Math.max(0, wave - 0.42) * 2.4),
    snow_in_hr: round(Math.max(0, wave - 0.72) * 1.8),
  }
}

function maxRisk(a: RiskLevel, b: RiskLevel): RiskLevel {
  return RISK_SEVERITY[a] >= RISK_SEVERITY[b] ? a : b
}

function riskFor(weather: WeatherSample, loadWeightLb: number): RiskLevel {
  const { wind_mph: wind, rain_in_hr: rain, snow_in_hr: snow } = weather

  let risk: RiskLevel = 'low'
  if (wind >= 25) risk = 'moderate'
  if (wind >= 35) risk = 'high'
  if (wind >= 45) risk = 'severe'
  if (wind >= 55) risk = 'no_travel'

  if (rain >= 0.1) risk = maxRisk(risk, 'moderate')
  if (rain >= 0.25) risk = maxRisk(risk, 'high')
  if (rain >= 0.5) risk = maxRisk(risk, 'severe')
  if (rain > 1) risk = 'no_travel'

  if (snow >= 0.5) risk = maxRisk(risk, 'moderate')
  if (snow >= 1) risk = maxRisk(risk, 'high')
  if (snow >= 2) risk = maxRisk(risk, 'severe')
  if (snow > 3) risk = 'no_travel'

  if (wind >= 55 || (wind >= 45 && loadWeightLb > 30000)) return 'no_travel'
  if (wind >= 35 && wind <= 44 && loadWeightLb > 40000) return 'severe'
  return risk
}

function reasonFor(weather: WeatherSample, risk: RiskLevel): string {
  if (risk === 'no_travel') return 'Conditions exceed no-travel limits for this load'
  if (weather.wind_mph >= 35) return `Wind ${weather.wind_mph} mph`
  if (weather.rain_in_hr >= 0.25) return `Rain ${weather.rain_in_hr} in/hr`
  if (weather.snow_in_hr >= 0.5) return `Snow ${weather.snow_in_hr} in/hr`
  if (risk === 'moderate') return 'Elevated weather conditions'
  return 'Conditions within safe limits'
}

function buildCheckpoints(
  path: LngLat[],
  distance: number,
  durationMin: number,
  interval: SampleInterval,
  routeIndex: number,
  departure: string,
  loadWeightLb: number,
): Checkpoint[] {
  const checkpoints: Checkpoint[] = []
  for (let mile = interval; mile < distance; mile += interval) {
    const [lng, lat] = pointAtMile(path, mile)
    const weather = weatherAt(mile, routeIndex)
    const risk = riskFor(weather, loadWeightLb)
    checkpoints.push({
      mile: Math.round(mile),
      lng: round(lng, 4),
      lat: round(lat, 4),
      eta: addMinutes(departure, (mile / distance) * durationMin),
      weather,
      risk,
      reason: reasonFor(weather, risk),
    })
  }
  return checkpoints
}

function buildForecast(origin: LngLat, destination: LngLat): ForecastCell[] {
  const cells: ForecastCell[] = []
  for (let hour = 0; hour <= 48; hour += 1) {
    for (let i = 0; i < 20; i += 1) {
      const t = i / 19
      const intensity = round(0.12 + 0.86 * Math.abs(Math.sin(hour / 7 + i / 3)))
      const risk: RiskLevel =
        intensity >= 0.85 ? 'no_travel'
          : intensity >= 0.65 ? 'severe'
            : intensity >= 0.45 ? 'high'
              : intensity >= 0.25 ? 'moderate'
                : 'low'
      cells.push({
        hour,
        lng: round(origin[0] + (destination[0] - origin[0]) * t + Math.sin(hour / 5 + i) * 0.16, 4),
        lat: round(origin[1] + (destination[1] - origin[1]) * t + Math.cos(hour / 6 + i) * 0.14, 4),
        intensity,
        risk,
      })
    }
  }
  return cells
}

function buildRoute(
  index: number,
  request: RouteRequest,
  distance: number,
  durationMin: number,
): RouteOption {
  const path = ROUTE_PATHS[index]
  const sampling = {} as Record<SampleInterval, Checkpoint[]>
  for (const interval of SAMPLE_INTERVALS) {
    sampling[interval] = buildCheckpoints(
      path,
      distance,
      durationMin,
      interval,
      index,
      request.departure_at,
      request.load_weight_lb,
    )
  }

  const fineCheckpoints = sampling[10]
  const riskMiles: Record<RiskLevel, number> = {
    low: 0,
    moderate: 0,
    high: 0,
    severe: 0,
    no_travel: 0,
  }
  let riskTotal = 0
  for (const checkpoint of fineCheckpoints) {
    riskMiles[checkpoint.risk] += 10
    riskTotal += RISK_SCORE[checkpoint.risk]
  }

  return {
    id: `route-${String.fromCharCode(97 + index)}`,
    label: ROUTE_LABELS[index],
    summary: {
      distance_mi: Math.round(distance),
      duration_min: durationMin,
      average_risk: fineCheckpoints.length ? round(riskTotal / fineCheckpoints.length) : 0,
      risk_miles: riskMiles,
    },
    geometry: path,
    sampling,
  }
}

/** Deterministic fixture matching the locked RouteResponse contract. */
export function createMockResponse(request: RouteRequest): RouteResponse {
  const origin: LngLat = ROUTE_PATHS[0][0]
  const destination: LngLat = ROUTE_PATHS[0][ROUTE_PATHS[0].length - 1]

  const routes = ROUTE_PATHS.map((path, index) =>
    buildRoute(index, request, pathLength(path), ROUTE_DURATIONS_MIN[index]),
  )

  const ranked = [...routes].sort(
    (a, b) =>
      a.summary.risk_miles.no_travel - b.summary.risk_miles.no_travel ||
      a.summary.risk_miles.severe - b.summary.risk_miles.severe ||
      a.summary.risk_miles.high - b.summary.risk_miles.high ||
      a.summary.average_risk - b.summary.average_risk ||
      a.summary.duration_min - b.summary.duration_min,
  )

  return {
    request_id: `mock-${Date.now()}`,
    origin: { label: request.origin, lng: origin[0], lat: origin[1] },
    destination: { label: request.destination, lng: destination[0], lat: destination[1] },
    departure_at: request.departure_at,
    load_weight_lb: request.load_weight_lb,
    recommended_route_id: ranked[0].id,
    recommendation_reason:
      'Fewest no-travel and severe miles, then fewest high miles, lowest average risk and shortest travel time',
    routes,
    forecast: { cells: buildForecast(origin, destination) },
  }
}
