import { useQuery } from '@tanstack/react-query'
import { fetchGeocodeSuggestions } from '../api/client'
import { useDebouncedValue } from './useDebouncedValue'

const MIN_QUERY_LENGTH = 3
const DEBOUNCE_MS = 300

/** Debounced type-ahead suggestions for a location input. */
export function useGeocodeSuggestions(query: string, enabled = true) {
  const debounced = useDebouncedValue(query.trim(), DEBOUNCE_MS)

  return useQuery({
    queryKey: ['geocode-suggestions', debounced],
    queryFn: () => fetchGeocodeSuggestions(debounced),
    enabled: enabled && debounced.length >= MIN_QUERY_LENGTH,
    staleTime: 5 * 60_000,
    retry: false,
  })
}
