import { Box, Flex, Heading, Text } from '@chakra-ui/react'
import { Outlet } from 'react-router'
import { ColorModeButton } from '@/components/ui/color-mode'

export function AppLayout() {
  return (
    <Flex className="app-shell" direction="column" minH="100vh">
      <Box as="header" className="app-header">
        <Flex align="center" justify="space-between" gap="4" wrap="wrap">
          <Box>
            <Heading size="md">Weather-Aware Truck Routing</Heading>
            <Text fontSize="sm" color="fg.muted">
              Safer routes from weather, load weight and travel time
            </Text>
          </Box>
          <ColorModeButton />
        </Flex>
      </Box>
      <Box as="main" className="app-main" flex="1">
        <Outlet />
      </Box>
    </Flex>
  )
}
