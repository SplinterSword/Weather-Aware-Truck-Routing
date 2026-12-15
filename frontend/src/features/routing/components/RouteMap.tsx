import { useEffect, useMemo, useState } from 'react'
import { Box, Flex, Text } from '@chakra-ui/react'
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
  SymbolLayerSpecification,
} from '@vis.gl/react-maplibre'
import type { Feature, FeatureCollection, LineString, Point } from 'geojson'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { MAP_STYLE_URL } from '@/config/app'
import type { Bounds } from '@/types/geo'
import type { Checkpoint, RouteOption } from '../types'
import { formatEta, RISK_COLORS, RISK_LABELS } from '../utils/format'

const routeLineStyle: LineLayerSpecification = {
  id: 'route-lines',
  type: 'line',
  source: 'routes',
  layout: { 'line-join': 'round', 'line-cap': 'round' },
  paint: {
    'line-color': ['get', 'color'],
    'line-width': ['case', ['get', 'recommended'], 6, 3],
    'line-opacity': ['case', ['get', 'selected'], 1, 0.5],
  },
}

const checkpointStyle: CircleLayerSpecification = {
  id: 'checkpoints-layer',
  type: 'circle',
  source: 'checkpoints',
  paint: {
    'circle-radius': 6,
    'circle-color': ['get', 'color'],
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': 2,
  },
}

const heatmapStyle: HeatmapLayerSpecification = {
  id: 'forecast-heat',
  type: 'heatmap',
  source: 'forecast',
  paint: {
    'heatmap-weight': ['get', 'intensity'],
    'heatmap-intensity': 1.2,
    'heatmap-radius': 28,
    'heatmap-opacity': 0.7,
    'heatmap-color': [
      'interpolate',
      ['linear'],
      ['heatmap-density'],
      0, 'rgba(34,197,94,0)',
      0.25, 'rgba(34,197,94,0.55)',
      0.5, 'rgba(234,179,8,0.75)',
      0.75, 'rgba(249,115,22,0.85)',
      1, 'rgba(239,68,68,0.95)',
    ],
  },
}

const waypointStyle: CircleLayerSpecification = {
  id: 'waypoints',
  type: 'circle',
  source: 'waypoints',
  paint: {
    'circle-radius': 8,
    'circle-color': '#1d4ed8',
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': 3,
  },
}

const waypointLabelStyle: SymbolLayerSpecification = {
  id: 'waypoint-labels',
  type: 'symbol',
  source: 'waypoints',
  layout: {
    'text-field': ['get', 'label'],
    'text-size': 13,
    'text-offset': [0, 1.4],
    'text-anchor': 'top',
  },
  paint: {
    'text-color': '#0f172a',
    'text-halo-color': '#ffffff',
    'text-halo-width': 1.5,
  },
}

function FitBounds({ bounds }: { bounds: Bounds }) {
  const { current: map } = useMap()
  const [west, south, east, north] = bounds

  useEffect(() => {
    if (!map) return
    map.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      { padding: 48, maxZoom: 9, duration: 0 },
    )
  }, [map, west, south, east, north])

  return null
}

interface RouteMapProps {
  routes: RouteOption[]
  checkpoints: Checkpoint[]
  forecastCells: { hour: number; lng: number; lat: number; intensity: number }[]
  selectedRouteId: string
  recommendedRouteId: string
  hour: number
}

export function RouteMap({
  routes,
  checkpoints,
  forecastCells,
  selectedRouteId,
  recommendedRouteId,
  hour,
}: RouteMapProps) {
  const [popup, setPopup] = useState<{ lng: number; lat: number; checkpoint: Checkpoint } | null>(null)

  const routesData = useMemo<FeatureCollection<LineString>>(
    () => ({
      type: 'FeatureCollection',
      features: routes.map<Feature<LineString>>((route) => ({
        type: 'Feature',
        properties: {
          label: route.label,
          color: route.id === selectedRouteId ? '#2563eb' : '#94a3b8',
          recommended: route.id === recommendedRouteId,
          selected: route.id === selectedRouteId,
        },
        geometry: { type: 'LineString', coordinates: route.geometry },
      })),
    }),
    [routes, selectedRouteId, recommendedRouteId],
  )

  const checkpointsData = useMemo<FeatureCollection<Point>>(
    () => ({
      type: 'FeatureCollection',
      features: checkpoints.map<Feature<Point>>((checkpoint) => ({
        type: 'Feature',
        properties: {
          mile: checkpoint.mile,
          color: RISK_COLORS[checkpoint.risk],
        },
        geometry: { type: 'Point', coordinates: [checkpoint.lng, checkpoint.lat] },
      })),
    }),
    [checkpoints],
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

  return (
    <Box className="map-container">
      <Map
        mapLib={maplibregl}
        workerUrl={workerUrl}
        mapStyle={MAP_STYLE_URL}
        initialViewState={{ longitude: -92, latitude: 37, zoom: 4 }}
        interactiveLayerIds={['checkpoints-layer']}
        cursor={popup ? 'pointer' : 'auto'}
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
        <FitBounds bounds={bounds} />
        <NavigationControl position="top-right" />

        <Source id="forecast" type="geojson" data={forecastData}>
          <Layer {...heatmapStyle} filter={['==', ['get', 'hour'], hour]} />
        </Source>

        <Source id="routes" type="geojson" data={routesData}>
          <Layer {...routeLineStyle} />
        </Source>

        <Source id="waypoints" type="geojson" data={waypointsData}>
          <Layer {...waypointStyle} />
          <Layer {...waypointLabelStyle} />
        </Source>

        <Source id="checkpoints" type="geojson" data={checkpointsData}>
          <Layer {...checkpointStyle} />
        </Source>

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
    </Box>
  )
}
