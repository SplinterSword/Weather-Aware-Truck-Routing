import { Badge, Box, Flex, HStack, Text } from '@chakra-ui/react'
import type { RouteOption } from '../types'
import { formatDuration, routeColor, RISK_COLORS, RISK_LABELS } from '../utils/format'

interface RouteCardProps {
  route: RouteOption
  /** Position in the routes list; determines the map line color. */
  index: number
  recommended: boolean
  selected: boolean
  onSelect: () => void
}

export function RouteCard({ route, index, recommended, selected, onSelect }: RouteCardProps) {
  // 10 mi is the finest interval, so it is the source of truth for whether
  // weather was sampled at all (routes shorter than 10 mi have no checkpoints).
  const hasCheckpoints = route.sampling['10'].length > 0
  const concerns = (['no_travel', 'severe', 'high'] as const).filter(
    (level) => route.summary.risk_miles[level] > 0,
  )

  return (
    <Box
      as="button"
      onClick={onSelect}
      w="full"
      textAlign="left"
      p="4"
      borderRadius="lg"
      borderWidth="2px"
      borderColor={selected ? 'blue.solid' : 'border'}
      bg={selected ? 'bg.subtle' : 'transparent'}
      cursor="pointer"
      _hover={{ borderColor: 'blue.solid' }}
    >
      <Flex justify="space-between" align="center" gap="2">
        <Flex align="center" gap="2">
          <Box
            boxSize="2.5"
            borderRadius="full"
            flexShrink="0"
            style={{ backgroundColor: routeColor(index) }}
          />
          <Text fontWeight="semibold">{route.label}</Text>
        </Flex>
        {recommended && <Badge colorPalette="brand">Recommended</Badge>}
      </Flex>
      <Text fontSize="sm" color="fg.muted" mt="1">
        {route.summary.distance_mi} mi · {formatDuration(route.summary.duration_min)} · avg risk{' '}
        {hasCheckpoints ? route.summary.average_risk.toFixed(2) : '—'}
      </Text>
      <HStack mt="3" gap="2" flexWrap="wrap">
        {!hasCheckpoints ? (
          <Badge colorPalette="gray">No checkpoints (route under 10 mi)</Badge>
        ) : concerns.length === 0 ? (
          <Badge colorPalette="green">No high-risk weather</Badge>
        ) : (
          concerns.map((level) => (
            <Badge key={level} style={{ backgroundColor: RISK_COLORS[level], color: 'white' }}>
              {RISK_LABELS[level]}: {route.summary.risk_miles[level]} mi
            </Badge>
          ))
        )}
      </HStack>
    </Box>
  )
}
