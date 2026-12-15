import type { RiskLevel } from '../types'

export const RISK_COLORS: Record<RiskLevel, string> = {
  low: '#22c55e',
  moderate: '#eab308',
  high: '#f97316',
  severe: '#ef4444',
  no_travel: '#7f1d1d',
}

/**
 * Route line colors by route index. Deliberately avoids the risk palette
 * (green/amber/orange/red) so routes stay unambiguous next to checkpoints.
 */
export const ROUTE_COLORS = ['#2bb8ad', '#4f8ff7', '#a78bfa'] as const

export function routeColor(index: number): string {
  return ROUTE_COLORS[(index + ROUTE_COLORS.length) % ROUTE_COLORS.length]
}

export const RISK_LABELS: Record<RiskLevel, string> = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  severe: 'Severe',
  no_travel: 'No Travel',
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const mins = Math.round(minutes % 60)
  return hours ? `${hours}h ${mins}m` : `${mins}m`
}

export function formatEta(iso: string): string {
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
