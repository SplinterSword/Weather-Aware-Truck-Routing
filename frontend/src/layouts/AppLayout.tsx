import { Box, Flex } from '@chakra-ui/react'
import { Outlet } from 'react-router'
import { ColorModeButton } from '@/components/ui/color-mode'
import { TripSearchBar } from '@/features/routing/components/TripSearchBar'

export function AppLayout() {
  return (
    <Flex className="app-shell" direction="column" minH="100vh" bg="bg" color="fg">
      <Box as="header" className="app-header" bg="bg.panel" position="relative">
        <Flex align="center" justify="space-between" gap="4" wrap="wrap">
          <TripSearchBar />
          <ColorModeButton />
        </Flex>
      </Box>
      <Box as="main" className="app-main" flex="1">
        <Outlet />
      </Box>
    </Flex>
  )
}
