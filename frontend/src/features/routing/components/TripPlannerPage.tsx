import { useRef, useState } from 'react'
import { Badge, Box, Button, Flex, Text } from '@chakra-ui/react'
import { AnimatePresence, motion } from 'framer-motion'
import { SAMPLE_INTERVALS, type SampleInterval } from '@/config/app'
import { useRouteResults } from '../state/routeResultsContext'
import { formatDuration, formatEta, RISK_COLORS, RISK_LABELS } from '../utils/format'
import type { RiskLevel } from '../types'
import { CheckpointList } from './CheckpointList'
import { FloatingPanel, type PanelOffset } from './FloatingPanel'
import { ForecastSlider } from './ForecastSlider'
import { MapLayerControl, type MapLayerId, type MapLayerVisibility } from './MapLayerControl'
import { RouteCard } from './RouteCard'
import { RouteMap } from './RouteMap'

type PanelId = 'recommendation' | 'routes' | 'checkpoints' | 'forecast'

const PANEL_LABELS: Record<PanelId, string> = {
  recommendation: 'Recommendation',
  routes: 'Routes',
  checkpoints: 'Checkpoints',
  forecast: 'Forecast',
}

const MotionButton = motion.create(Button)

const LEGEND_RISKS: RiskLevel[] = ['low', 'moderate', 'high', 'severe', 'no_travel']

function MapLegend() {
  return (
    <Box mt="3">
      <Flex gap="3" wrap="wrap" align="center">
        {LEGEND_RISKS.map((risk) => (
          <Flex key={risk} align="center" gap="1">
            <Box boxSize="2.5" borderRadius="full" style={{ backgroundColor: RISK_COLORS[risk] }} flexShrink="0" />
            <Text fontSize="xs" color="fg.muted">
              {RISK_LABELS[risk]}
            </Text>
          </Flex>
        ))}
      </Flex>
      <Flex align="center" gap="2" mt="2">
        <Text fontSize="xs" color="fg.muted">
          Low
        </Text>
        <Box
          flex="1"
          height="2"
          borderRadius="full"
          style={{
            background:
              'linear-gradient(90deg, rgba(20,184,166,0), rgba(20,184,166,0.65), rgba(234,179,8,0.85), rgba(249,115,22,0.95), rgba(239,68,68,1))',
          }}
        />
        <Text fontSize="xs" color="fg.muted">
          High
        </Text>
      </Flex>
      <Text fontSize="xs" color="fg.muted" mt="1">
        Heatmap intensity
      </Text>
    </Box>
  )
}

export function TripPlannerPage() {
  const { response, request } = useRouteResults()
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null)
  const [interval, setInterval] = useState<SampleInterval>(25)
  const [hour, setHour] = useState(0)
  const [openPanels, setOpenPanels] = useState<Record<PanelId, boolean>>({
    recommendation: false,
    routes: false,
    checkpoints: false,
    forecast: false,
  })
  const [visibleLayers, setVisibleLayers] = useState<MapLayerVisibility>({
    routes: true,
    checkpoints: true,
    heatmap: true,
  })
  const stageRef = useRef<HTMLDivElement | null>(null)
  const [panelOffsets, setPanelOffsets] = useState<Record<PanelId, PanelOffset>>({
    recommendation: { x: 0, y: 0 },
    routes: { x: 0, y: 0 },
    checkpoints: { x: 0, y: 0 },
    forecast: { x: 0, y: 0 },
  })
  const [activePanel, setActivePanel] = useState<PanelId | null>(null)

  const activeRouteId = response ? (selectedRouteId ?? response.recommended_route_id) : ''
  const selectedRoute = response?.routes.find((route) => route.id === activeRouteId) ?? response?.routes[0]
  const recommendedRoute =
    response?.routes.find((route) => route.id === response.recommended_route_id) ?? response?.routes[0]

  const setPanel = (id: PanelId, open: boolean) =>
    setOpenPanels((current) => ({ ...current, [id]: open }))

  const toggleLayer = (id: MapLayerId) =>
    setVisibleLayers((current) => ({ ...current, [id]: !current[id] }))

  return (
    <Box className="results-page">
      <Box className="map-stage" ref={stageRef}>
        <RouteMap
          routes={response?.routes ?? []}
          checkpoints={selectedRoute?.sampling[interval] ?? []}
          forecastCells={
            response?.forecast.routes.find((entry) => entry.route_id === activeRouteId)
              ?.cells ?? []
          }
          selectedRouteId={activeRouteId}
          recommendedRouteId={response?.recommended_route_id ?? ''}
          hour={hour}
          visibleLayers={visibleLayers}
          flySignal={response?.request_id ?? ''}
        />

        {response && <MapLayerControl visibleLayers={visibleLayers} onToggle={toggleLayer} />}

        {response && (
          <Flex className="panel-toggles no-scrollbar" gap="2" wrap="nowrap" justify="start">
            <AnimatePresence initial={false} mode="popLayout">
              {(Object.keys(PANEL_LABELS) as PanelId[])
                .filter((id) => !openPanels[id])
                .map((id) => (
                  <MotionButton
                    key={id}
                    size="sm"
                    variant="outline"
                    bg="bg.panel"
                    color="fg"
                    borderColor="border"
                    boxShadow="sm"
                    _hover={{ bg: 'bg.subtle' }}
                    initial={{ opacity: 0, x: -12, scale: 0.95 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: -12, scale: 0.95 }}
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.96 }}
                    transition={{ duration: 0.16 }}
                    onClick={() => setPanel(id, true)}
                  >
                    {PANEL_LABELS[id]}
                  </MotionButton>
                ))}
            </AnimatePresence>
          </Flex>
        )}

        <AnimatePresence initial={false}>
          {response && recommendedRoute && openPanels.recommendation && (
            <FloatingPanel
              key="recommendation"
              title="Recommendation"
              position="top-center"
              onClose={() => setPanel('recommendation', false)}
              constraintsRef={stageRef}
              offset={panelOffsets.recommendation}
              onDragEnd={(offset) =>
                setPanelOffsets((current) => ({ ...current, recommendation: offset }))
              }
              active={activePanel === 'recommendation'}
              onActivate={() => setActivePanel('recommendation')}
            >
              <Flex align="center" gap="2" wrap="wrap">
                <Badge colorPalette="brand">Recommended</Badge>
                <Text fontWeight="semibold">{recommendedRoute.label}</Text>
                <Text fontSize="sm" color="fg.muted">
                  {formatDuration(recommendedRoute.summary.duration_min)} ·{' '}
                  {recommendedRoute.summary.distance_mi} mi · {response.recommendation_reason}
                </Text>
              </Flex>
            </FloatingPanel>
          )}

          {response && openPanels.routes && (
            <FloatingPanel
              key="routes"
              title="Routes & sampling"
              position="top-left"
              onClose={() => setPanel('routes', false)}
              constraintsRef={stageRef}
              offset={panelOffsets.routes}
              onDragEnd={(offset) =>
                setPanelOffsets((current) => ({ ...current, routes: offset }))
              }
              active={activePanel === 'routes'}
              onActivate={() => setActivePanel('routes')}
            >
              <Text fontSize="sm" color="fg.muted" mb="3">
                {request?.origin} → {request?.destination} · departing{' '}
                {request ? formatEta(request.departure_at) : '—'} ·{' '}
                {response.load_weight_lb.toLocaleString()} lb
              </Text>

              <Flex direction="column" gap="2">
                {response.routes.map((route, index) => (
                  <RouteCard
                    key={route.id}
                    route={route}
                    index={index}
                    recommended={route.id === response.recommended_route_id}
                    selected={route.id === activeRouteId}
                    onSelect={() => setSelectedRouteId(route.id)}
                  />
                ))}
              </Flex>

              <Box mt="4">
                <Text fontWeight="semibold" mb="2" fontSize="sm">
                  Checkpoints every
                </Text>
                <Flex gap="2">
                  {SAMPLE_INTERVALS.map((value) => (
                    <Button
                      key={value}
                      size="sm"
                      variant={interval === value ? 'solid' : 'outline'}
                      colorPalette="brand"
                      onClick={() => setInterval(value)}
                    >
                      {value} mi
                    </Button>
                  ))}
                </Flex>
                <Box mt="3" fontSize="xs" color="fg.muted">
                  {response.routes.map((route) => (
                    <Flex key={route.id} justify="space-between" gap="2">
                      <Text>{route.label}</Text>
                      <Text>
                        {SAMPLE_INTERVALS.map(
                          (value) => `${value}mi: ${route.sampling[value].length}`,
                        ).join(' · ')}
                      </Text>
                    </Flex>
                  ))}
                </Box>
              </Box>
            </FloatingPanel>
          )}

          {response && selectedRoute && openPanels.checkpoints && (
            <FloatingPanel
              key="checkpoints"
              title={`${selectedRoute.label} checkpoints`}
              position="right"
              onClose={() => setPanel('checkpoints', false)}
              constraintsRef={stageRef}
              offset={panelOffsets.checkpoints}
              onDragEnd={(offset) =>
                setPanelOffsets((current) => ({ ...current, checkpoints: offset }))
              }
              active={activePanel === 'checkpoints'}
              onActivate={() => setActivePanel('checkpoints')}
            >
              <CheckpointList checkpoints={selectedRoute.sampling[interval]} />
            </FloatingPanel>
          )}

          {response && openPanels.forecast && (
            <FloatingPanel
              key="forecast"
              title="Weather forecast heatmap"
              position="bottom-center"
              onClose={() => setPanel('forecast', false)}
              constraintsRef={stageRef}
              offset={panelOffsets.forecast}
              onDragEnd={(offset) =>
                setPanelOffsets((current) => ({ ...current, forecast: offset }))
              }
              active={activePanel === 'forecast'}
              onActivate={() => setActivePanel('forecast')}
            >
              <ForecastSlider hour={hour} onChange={setHour} />
              <MapLegend />
            </FloatingPanel>
          )}
        </AnimatePresence>
      </Box>
    </Box>
  )
}
