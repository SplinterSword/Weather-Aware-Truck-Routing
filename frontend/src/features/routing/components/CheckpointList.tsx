import { Badge, Box, Flex, Text } from '@chakra-ui/react'
import type { Checkpoint } from '../types'
import { formatEta, RISK_COLORS, RISK_LABELS } from '../utils/format'

export function CheckpointList({ checkpoints }: { checkpoints: Checkpoint[] }) {
  if (!checkpoints.length) {
    return <Text color="fg.muted">No checkpoints for this sampling interval.</Text>
  }

  return (
    <Box className="checkpoint-list">
      {checkpoints.map((checkpoint) => (
        <Flex
          key={`${checkpoint.mile}-${checkpoint.eta}`}
          align="center"
          justify="space-between"
          gap="3"
          py="2"
          borderBottomWidth="1px"
        >
          <Box>
            <Text fontSize="sm" fontWeight="medium">
              Mile {checkpoint.mile} · {formatEta(checkpoint.eta)}
            </Text>
            <Text fontSize="xs" color="fg.muted">
              Wind {checkpoint.weather.wind_mph} mph · Rain {checkpoint.weather.rain_in_hr} in/hr · Snow{' '}
              {checkpoint.weather.snow_in_hr} in/hr · {checkpoint.reason}
            </Text>
          </Box>
          <Badge style={{ backgroundColor: RISK_COLORS[checkpoint.risk], color: 'white' }} flexShrink="0">
            {RISK_LABELS[checkpoint.risk]}
          </Badge>
        </Flex>
      ))}
    </Box>
  )
}
