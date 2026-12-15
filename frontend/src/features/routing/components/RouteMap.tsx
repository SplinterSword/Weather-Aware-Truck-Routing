import { useEffect, useMemo, useRef, useState } from 'react'
import { Box, Button, Flex, Text } from '@chakra-ui/react'
import {
  Layer,
  Map,
  NavigationControl,
  Popup,
  Source,
  useMap,
} from '@vis.gl/react-maplibre'
import type {
  CircleLayerSpecification,
  HeatmapLayerSpecification,
  LineLayerSpecification,
  MapRef,
  SymbolLayerSpecification,
} from '@vis.gl/react-maplibre'
import type { Feature, FeatureCollection, LineString, Point } from 'geojson'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { LuMaximize2 } from 'react-icons/lu'
import { useColorMode } from '@/components/ui/use-color-mode'
import { MAP_STYLES } from '@/config/app'
import type { Bounds } from '@/types/geo'
import type { Checkpoint, RouteOption } from '../types'
import { formatEta, routeColor, RISK_COLORS, RISK_LABELS } from '../utils/format'
import type { MapLayerVisibility } from './MapLayerControl'

const routeCasingStyle: LineLayerSpecification = {
  id: 'route-casing',
  type: 'line',
  source: 'routes',
  layout: { 'line-join': 'round', 'line-cap': 'round' },
  paint: {
    'line-color': ['case', ['get', 'selected'], '#072b33', '#33515a'],
    'line-width': ['case', ['get', 'recommended'], 10, ['case', ['get', 'selected'], 8, 6]],
    'line-opacity': ['case', ['get', 'selected'], 0.85, 0.45],
  },
}

const routeLineStyle: LineLayerSpecification = {
  id: 'route-lines',
  type: 'line',
  source: 'routes',
  layout: { 'line-join': 'round', 'line-cap': 'round' },
  paint: {
    'line-color': ['get', 'color'],
    'line-width': ['case', ['get', 'recommended'], 6, ['case', ['get', 'selected'], 5, 3]],
    'line-opacity': ['case', ['get', 'selected'], 1, 0.45],
  },
}

const checkpointStyle: CircleLayerSpecification = {
  id: 'checkpoints-layer',
  type: 'circle',
  source: 'checkpoints',
  paint: {
    'circle-radius': ['case', ['==', ['get', 'mile'], ['get', 'hoveredMile']], 9, 6],
    'circle-color': ['get', 'color'],
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': ['case', ['==', ['get', 'mile'], ['get', 'hoveredMile']], 3.5, 2],
  },
}

const heatmapStyle: HeatmapLayerSpecification = {
  id: 'forecast-heat',
  type: 'heatmap',
  source: 'forecast',
  paint: {
    'heatmap-weight': ['get', 'intensity'],
    'heatmap-intensity': 1.6,
    'heatmap-radius': 34,
    'heatmap-opacity': 0.85,
    'heatmap-color': [
      'interpolate',
      ['linear'],
      ['heatmap-density'],
      0, 'rgba(20,184,166,0)',
      0.25, 'rgba(20,184,166,0.65)',
      0.5, 'rgba(234,179,8,0.85)',
      0.75, 'rgba(249,115,22,0.95)',
      1, 'rgba(239,68,68,1)',
    ],
  },
}

const waypointStyle: CircleLayerSpecification = {
  id: 'waypoints',
  type: 'circle',
  source: 'waypoints',
  paint: {
    'circle-radius': 8,
    'circle-color': '#2bb8ad',
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': 3,
  },
}

const USA_CENTER: [number, number] = [-100, 40]

/** On mount, flies to the user's geolocation once; falls back to the center of the USA. */
function InitialLocationFly({ hasRoutes }: { hasRoutes: boolean }) {
  const { current: map } = useMap()
  const flownRef = useRef(false)
  const hasRoutesRef = useRef(hasRoutes)

  useEffect(() => {
    hasRoutesRef.current = hasRoutes
  }, [hasRoutes])

  useEffect(() => {
    if (!map || flownRef.current) return
    flownRef.current = true

    const flyToFallback = () => {
      if (!hasRoutesRef.current) {
        map.flyTo({ center: USA_CENTER, zoom: 3, duration: 1600 })
      }
    }

    if (!('geolocation' in navigator)) {
      flyToFallback()
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!hasRoutesRef.current) {
          map.flyTo({
            center: [position.coords.longitude, position.coords.latitude],
            zoom: 6,
            duration: 1600,
          })
        }
      },
      () => flyToFallback(),
      { timeout: 5000, maximumAge: 600000 },
    )
  }, [map])

  return null
}

/** Animates to the route bounds whenever a new search completes (keyed by `signal`). */
function SearchFly({ bounds, signal }: { bounds: Bounds; signal: string }) {
  const { current: map } = useMap()
  const flownRef = useRef<string | null>(null)
  const [west, south, east, north] = bounds

  useEffect(() => {
    if (!map || !signal || flownRef.current === signal) return
    flownRef.current = signal
    map.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      { padding: 48, maxZoom: 9, duration: 1600 },
    )
  }, [map, signal, west, south, east, north])

  return null
}

interface RouteMapProps {
  routes: RouteOption[]
  checkpoints: Checkpoint[]
  forecastCells: { hour: number; lng: number; lat: number; intensity: number }[]
  selectedRouteId: string
  recommendedRouteId: string
  hour: number
  visibleLayers: MapLayerVisibility
  /** Changes on every completed search; triggers the animated route fit. */
  flySignal?: string
}

export function RouteMap({
  routes,
  checkpoints,
  forecastCells,
  selectedRouteId,
  recommendedRouteId,
  hour,
  visibleLayers,
  flySignal = '',
}: RouteMapProps) {
  const { colorMode } = useColorMode()
  const mapRef = useRef<MapRef | null>(null)
  const [popup, setPopup] = useState<{ lng: number; lat: number; checkpoint: Checkpoint } | null>(null)
  const [hoveredMile, setHoveredMile] = useState<number | null>(null)

  const isDark = colorMode === 'dark'

  const waypointLabelStyle = useMemo<SymbolLayerSpecification>(
    () => ({
      id: 'waypoint-labels',
      type: 'symbol',
      source: 'waypoints',
      layout: {
        'text-field': ['get', 'label'],
        'text-font': ['Noto Sans Regular'],
        'text-size': 13,
        'text-offset': [0, 1.4],
        'text-anchor': 'top',
      },
      paint: isDark
        ? {
            'text-color': '#e6f4f4',
            'text-halo-color': '#0d1116',
            'text-halo-width': 1.5,
          }
        : {
            'text-color': '#0f172a',
            'text-halo-color': '#ffffff',
            'text-halo-width': 1.5,
          },
    }),
    [isDark],
  )

  const routesData = useMemo<FeatureCollection<LineString>>(() => {
    const features = routes
      .map<Feature<LineString>>((route, index) => ({
        type: 'Feature',
        properties: {
          label: route.label,
          color: routeColor(index),
          recommended: route.id === recommendedRouteId,
          selected: route.id === selectedRouteId,
        },
        geometry: { type: 'LineString', coordinates: route.geometry },
      }))
      // MapLibre draws features in source order: unselected first, then
      // recommended, then selected last so the active route is never hidden
      // under another route's line where they overlap.
      .sort((a, b) => {
        const rank = (feature: Feature<LineString>) =>
          feature.properties?.selected ? 2 : feature.properties?.recommended ? 1 : 0
        return rank(a) - rank(b)
      })
    return { type: 'FeatureCollection', features }
  }, [routes, selectedRouteId, recommendedRouteId])

  const checkpointsData = useMemo<FeatureCollection<Point>>(
    () => ({
      type: 'FeatureCollection',
      features: checkpoints.map<Feature<Point>>((checkpoint) => ({
        type: 'Feature',
        properties: {
          mile: checkpoint.mile,
          hoveredMile,
          color: RISK_COLORS[checkpoint.risk],
        },
        geometry: { type: 'Point', coordinates: [checkpoint.lng, checkpoint.lat] },
      })),
    }),
    [checkpoints, hoveredMile],
  )

  const forecastData = useMemo<FeatureCollection<Point>>(
    () => ({
      type: 'FeatureCollection',
      features: forecastCells.map<Feature<Point>>((cell) => ({
        type: 'Feature',
        properties: { hour: cell.hour, intensity: cell.intensity },
        geometry: { type: 'Point', coordinates: [cell.lng, cell.lat] },
      })),
    }),
    [forecastCells],
  )

  const waypointsData = useMemo<FeatureCollection<Point>>(() => {
    const first = routes[0]
    if (!first) return { type: 'FeatureCollection', features: [] }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { label: 'Origin' },
          geometry: { type: 'Point', coordinates: first.geometry[0] },
        },
        {
          type: 'Feature',
          properties: { label: 'Destination' },
          geometry: { type: 'Point', coordinates: first.geometry[first.geometry.length - 1] },
        },
      ],
    }
  }, [routes])

  const bounds = useMemo<Bounds>(() => {
    const coordinates = routes.flatMap((route) => route.geometry)
    if (!coordinates.length) return [-98, 30, -86, 44]
    return [
      Math.min(...coordinates.map((coordinate) => coordinate[0])),
      Math.min(...coordinates.map((coordinate) => coordinate[1])),
      Math.max(...coordinates.map((coordinate) => coordinate[0])),
      Math.max(...coordinates.map((coordinate) => coordinate[1])),
    ]
  }, [routes])

  function fitRoutes() {
    const [west, south, east, north] = bounds
    mapRef.current?.getMap().fitBounds(
      [
        [west, south],
        [east, north],
      ],
      { padding: 48, maxZoom: 9, duration: 600 },
    )
  }

  return (
    <Box className="map-container">
      <Map
        ref={mapRef}
        mapLib={maplibregl}
        workerUrl={workerUrl}
        mapStyle={isDark ? MAP_STYLES.dark : MAP_STYLES.light}
        initialViewState={{ longitude: USA_CENTER[0], latitude: USA_CENTER[1], zoom: 2 }}
        interactiveLayerIds={visibleLayers.checkpoints ? ['checkpoints-layer'] : undefined}
        cursor={hoveredMile !== null || popup ? 'pointer' : 'auto'}
        onMouseMove={(event) => {
          const feature = event.features?.[0]
          setHoveredMile(feature ? Number(feature.properties?.mile) : null)
        }}
        onMouseLeave={() => setHoveredMile(null)}
        onClick={(event) => {
          const feature = event.features?.[0]
          if (!feature) {
            setPopup(null)
            return
          }
          const mile = Number(feature.properties?.mile)
          const checkpoint = checkpoints.find((item) => item.mile === mile)
          if (!checkpoint) return
          setPopup({ lng: checkpoint.lng, lat: checkpoint.lat, checkpoint })
        }}
      >
        <InitialLocationFly hasRoutes={routes.length > 0} />
        <SearchFly bounds={bounds} signal={flySignal} />
        <NavigationControl position="top-right" />

        {visibleLayers.heatmap && (
          <Source id="forecast" type="geojson" data={forecastData}>
            <Layer {...heatmapStyle} filter={['==', ['get', 'hour'], hour]} />
          </Source>
        )}

        {visibleLayers.routes && (
          <>
            <Source id="routes" type="geojson" data={routesData}>
              <Layer {...routeCasingStyle} />
              <Layer {...routeLineStyle} />
            </Source>

            <Source id="waypoints" type="geojson" data={waypointsData}>
              <Layer {...waypointStyle} />
              <Layer {...waypointLabelStyle} />
            </Source>
          </>
        )}

        {visibleLayers.checkpoints && (
          <Source id="checkpoints" type="geojson" data={checkpointsData}>
            <Layer {...checkpointStyle} />
          </Source>
        )}

        {popup && (
          <Popup
            longitude={popup.lng}
            latitude={popup.lat}
            closeButton
            closeOnClick={false}
            onClose={() => setPopup(null)}
          >
            <Flex direction="column" gap="1">
              <Text fontWeight="semibold">Mile {popup.checkpoint.mile}</Text>
              <Text fontSize="sm">ETA {formatEta(popup.checkpoint.eta)}</Text>
              <Text fontSize="sm">
                {RISK_LABELS[popup.checkpoint.risk]} · {popup.checkpoint.reason}
              </Text>
              <Text fontSize="xs">
                Wind {popup.checkpoint.weather.wind_mph} mph · Rain {popup.checkpoint.weather.rain_in_hr} in/hr · Snow{' '}
                {popup.checkpoint.weather.snow_in_hr} in/hr
              </Text>
            </Flex>
          </Popup>
        )}
      </Map>

      {routes.length > 0 && (
        <Button
          className="fit-routes"
          size="xs"
          variant="outline"
          bg="bg.panel"
          color="fg"
          borderColor="border"
          boxShadow="sm"
          _hover={{ bg: 'bg.subtle' }}
          onClick={fitRoutes}
        >
          <LuMaximize2 />
          Fit routes
        </Button>
      )}
    </Box>
  )
}
