import { Box, Flex, Slider, Text } from '@chakra-ui/react'
import { FORECAST_MAX_HOUR } from '@/config/app'

interface ForecastSliderProps {
  hour: number
  onChange: (hour: number) => void
}

export function ForecastSlider({ hour, onChange }: ForecastSliderProps) {
  return (
    <Box className="forecast-slider">
      <Flex justify="space-between" align="baseline" mb="2">
        <Text fontWeight="semibold" fontSize="sm">
          Weather forecast heatmap
        </Text>
        <Text fontSize="sm" color="fg.muted">
          +{hour}h from departure
        </Text>
      </Flex>
      <Slider.Root
        value={[hour]}
        min={0}
        max={FORECAST_MAX_HOUR}
        step={1}
        onValueChange={(details) => onChange(details.value[0])}
      >
        <Slider.Control>
          <Slider.Track>
            <Slider.Range />
          </Slider.Track>
          <Slider.Thumb index={0}>
            <Slider.HiddenInput />
          </Slider.Thumb>
        </Slider.Control>
      </Slider.Root>
    </Box>
  )
}
