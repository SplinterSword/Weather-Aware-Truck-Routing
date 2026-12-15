export const API_BASE_URL = import.meta.env.VITE_API_URL ?? ''

export const MAP_STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const

export const SAMPLE_INTERVALS = [10, 25, 50] as const
export type SampleInterval = (typeof SAMPLE_INTERVALS)[number]

export const FORECAST_MAX_HOUR = 48

export const DEFAULT_LOAD_WEIGHT_LB = 38000
