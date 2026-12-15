import { useState } from 'react'
import { Badge, Box, Button, Flex, Text } from '@chakra-ui/react'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate } from 'react-router'
import { SAMPLE_INTERVALS, type SampleInterval } from '@/config/app'
import { useRouteResults } from '../state/routeResultsContext'
import { formatDuration, formatEta } from '../utils/format'
import { CheckpointList } from './CheckpointList'
import { FloatingPanel } from './FloatingPanel'
import { ForecastSlider } from './ForecastSlider'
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

export function RouteResultsPage() {
  const navigate = useNavigate()
  const { response, request, clearResults } = useRouteResults()
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null)
  const [interval, setInterval] = useState<SampleInterval>(25)
  const [hour, setHour] = useState(0)
  const [openPanels, setOpenPanels] = useState<Record<PanelId, boolean>>({
    recommendation: true,
    routes: true,
    checkpoints: true,
    forecast: true,
  })

  if (!response) return null

  const activeRouteId = selectedRouteId ?? response.recommended_route_id
  const selectedRoute =
    response.routes.find((route) => route.id === activeRouteId) ?? response.routes[0]
  const recommendedRoute =
    response.routes.find((route) => route.id === response.recommended_route_id) ?? response.routes[0]

  const setPanel = (id: PanelId, open: boolean) =>
    setOpenPanels((current) => ({ ...current, [id]: open }))

  return (
    <Box className="results-page">
      <Box className="map-stage">
        <RouteMap
          routes={response.routes}
          checkpoints={selectedRoute.sampling[interval]}
          forecastCells={response.forecast.cells}
          selectedRouteId={activeRouteId}
          recommendedRouteId={response.recommended_route_id}
          hour={hour}
        />

        <Flex className="panel-toggles" gap="2" wrap="wrap" justify="start">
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

        <AnimatePresence initial={false}>
          {openPanels.recommendation && (
            <FloatingPanel
              key="recommendation"
              title="Recommendation"
              position="top-center"
              onClose={() => setPanel('recommendation', false)}
            >
              <Flex align="center" gap="2" wrap="wrap">
                <Badge colorPalette="green">Recommended</Badge>
                <Text fontWeight="semibold">{recommendedRoute.label}</Text>
                <Text fontSize="sm" color="fg.muted">
                  {formatDuration(recommendedRoute.summary.duration_min)} ·{' '}
                  {recommendedRoute.summary.distance_mi} mi · {response.recommendation_reason}
                </Text>
              </Flex>
            </FloatingPanel>
          )}

          {openPanels.routes && (
            <FloatingPanel
              key="routes"
              title="Routes & sampling"
              position="top-left"
              onClose={() => setPanel('routes', false)}
            >
              <Text fontSize="sm" color="fg.muted" mb="3">
                {request?.origin} → {request?.destination} · departing{' '}
                {request ? formatEta(request.departure_at) : '—'} ·{' '}
                {response.load_weight_lb.toLocaleString()} lb
              </Text>

              <Flex direction="column" gap="2">
                {response.routes.map((route) => (
                  <RouteCard
                    key={route.id}
                    route={route}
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
                      colorPalette="blue"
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

              <Button
                variant="outline"
                size="sm"
                mt="4"
                onClick={() => {
                  clearResults()
                  navigate('/')
                }}
              >
                New search
              </Button>
            </FloatingPanel>
          )}

          {openPanels.checkpoints && (
            <FloatingPanel
              key="checkpoints"
              title={`${selectedRoute.label} checkpoints`}
              position="right"
              onClose={() => setPanel('checkpoints', false)}
            >
              <CheckpointList checkpoints={selectedRoute.sampling[interval]} />
            </FloatingPanel>
          )}

          {openPanels.forecast && (
            <FloatingPanel
              key="forecast"
              title="Weather forecast heatmap"
              position="bottom-center"
              onClose={() => setPanel('forecast', false)}
            >
              <ForecastSlider hour={hour} onChange={setHour} />
            </FloatingPanel>
          )}
        </AnimatePresence>
      </Box>
    </Box>
  )
}
