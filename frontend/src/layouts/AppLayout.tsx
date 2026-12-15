import { Box, Flex, Heading, Text } from '@chakra-ui/react'
import { Outlet, useLocation } from 'react-router'
import { ColorModeButton } from '@/components/ui/color-mode'
import { ResultHeaderForm } from '@/features/routing/components/ResultHeaderForm'

export function AppLayout() {
  const { pathname } = useLocation()
  const showHeaderForm = pathname.startsWith('/results')

  return (
    <Flex className="app-shell" direction="column" minH="100vh" bg="bg" color="fg">
      <Box as="header" className="app-header" bg="bg.panel">
        <Flex align="center" justify="space-between" gap="4" wrap="wrap">
          <Box>
            <Heading size="md" color="fg">
              Weather-Aware Truck Routing
            </Heading>
            <Text fontSize="sm" color="fg.muted">
              Safer routes from weather, load weight and travel time
            </Text>
          </Box>
          {showHeaderForm && <ResultHeaderForm />}
          <ColorModeButton />
        </Flex>
      </Box>
      <Box as="main" className="app-main" flex="1">
        <Outlet />
      </Box>
    </Flex>
  )
}
