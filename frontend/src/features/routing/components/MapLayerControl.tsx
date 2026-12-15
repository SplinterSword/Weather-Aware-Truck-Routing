import { Box, Button, Flex, Text } from '@chakra-ui/react'
import { LuCloudSun, LuLayers, LuMapPin, LuRoute } from 'react-icons/lu'

export type MapLayerId = 'routes' | 'checkpoints' | 'heatmap'

export interface MapLayerVisibility {
  routes: boolean
  checkpoints: boolean
  heatmap: boolean
}

const LAYER_META: { id: MapLayerId; label: string; icon: typeof LuRoute }[] = [
  { id: 'routes', label: 'Routes', icon: LuRoute },
  { id: 'checkpoints', label: 'Checkpoints', icon: LuMapPin },
  { id: 'heatmap', label: 'Heatmap', icon: LuCloudSun },
]

interface MapLayerControlProps {
  visibleLayers: MapLayerVisibility
  onToggle: (id: MapLayerId) => void
}

/** Grouped map-layer switches, kept separate from the floating-panel toggles. */
export function MapLayerControl({ visibleLayers, onToggle }: MapLayerControlProps) {
  return (
    <Box
      className="layer-control"
      bg="bg.panel"
      color="fg"
      borderWidth="1px"
      borderColor="border"
      borderRadius="lg"
      boxShadow="lg"
      p="3"
    >
      <Flex align="center" gap="2" mb="2">
        <LuLayers />
        <Text fontSize="sm" fontWeight="semibold">
          Map layers
        </Text>
      </Flex>
      <Flex direction="column" gap="1">
        {LAYER_META.map((layer) => {
          const Icon = layer.icon
          const active = visibleLayers[layer.id]
          return (
            <Button
              key={layer.id}
              type="button"
              size="sm"
              variant="ghost"
              aria-pressed={active}
              justifyContent="space-between"
              color="fg"
              _hover={{ bg: 'bg.subtle' }}
              onClick={() => onToggle(layer.id)}
            >
              <Flex align="center" gap="2">
                <Icon />
                <Text fontSize="sm">{layer.label}</Text>
              </Flex>
              <Flex align="center" gap="2">
                <Box
                  boxSize="2"
                  borderRadius="full"
                  bg={active ? 'brand.solid' : 'border'}
                  flexShrink="0"
                />
                <Text fontSize="xs" color="fg.muted">
                  {active ? 'On' : 'Off'}
                </Text>
              </Flex>
            </Button>
          )
        })}
      </Flex>
    </Box>
  )
}
