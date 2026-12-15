import { useState, type FormEvent } from 'react'
import { Box, Button, Flex, IconButton, Input, InputGroup, Text } from '@chakra-ui/react'
import { LuArrowRightLeft, LuSearch } from 'react-icons/lu'
import { toaster } from '@/components/ui/toast-instance'
import { DEFAULT_LOAD_WEIGHT_LB } from '@/config/app'
import { getErrorMessage } from '@/utils/error'
import { useRoutes } from '../api/useRoutes'
import { useRouteResults } from '../state/routeResultsContext'
import type { RouteRequest } from '../types'

function toLocalInputValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function defaultDeparture(): string {
  const date = new Date()
  date.setHours(date.getHours() + 1, 0, 0, 0)
  return toLocalInputValue(date)
}

/** Remounts the inner form whenever a new search completes, syncing the fields. */
export function TripSearchBar() {
  const { response } = useRouteResults()
  return <TripSearchBarInner key={response?.request_id ?? 'none'} />
}

function TripSearchBarInner() {
  const { request, setResults } = useRouteResults()
  const mutation = useRoutes()
  const [origin, setOrigin] = useState(request?.origin ?? 'Chicago, IL')
  const [destination, setDestination] = useState(request?.destination ?? 'Dallas, TX')
  const [departureAt, setDepartureAt] = useState(() =>
    request ? toLocalInputValue(new Date(request.departure_at)) : defaultDeparture(),
  )
  const [loadWeight, setLoadWeight] = useState(() =>
    String(request?.load_weight_lb ?? DEFAULT_LOAD_WEIGHT_LB),
  )

  const hadSearch = request !== null

  function swapLocations() {
    setOrigin(destination)
    setDestination(origin)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextOrigin = origin.trim()
    const nextDestination = destination.trim()
    const departure = new Date(departureAt)
    const loadWeightLb = Number(loadWeight)

    if (
      !nextOrigin ||
      !nextDestination ||
      Number.isNaN(departure.getTime()) ||
      !Number.isFinite(loadWeightLb) ||
      loadWeightLb <= 0
    ) {
      toaster.create({
        title: 'Check your inputs',
        description:
          'Enter an origin, destination, valid departure time and a positive load weight.',
        type: 'warning',
      })
      return
    }

    const nextRequest: RouteRequest = {
      origin: nextOrigin,
      destination: nextDestination,
      departure_at: departure.toISOString(),
      load_weight_lb: loadWeightLb,
    }

    try {
      const response = await mutation.mutateAsync(nextRequest)
      setResults(nextRequest, response)
      toaster.create({
        title: hadSearch ? 'Routes updated' : 'Routes ready',
        type: 'success',
      })
    } catch (error) {
      toaster.create({
        title: 'Could not generate routes',
        description: getErrorMessage(error),
        type: 'error',
      })
    }
  }

  return (
    <form onSubmit={handleSubmit} className="trip-search-bar">
      <Flex
        className="trip-search-pill"
        align="center"
        gap="1"
        flex="1"
        minW="16rem"
        maxW="34rem"
        bg="bg.subtle"
        borderWidth="1px"
        borderColor="border"
        borderRadius="full"
        p="1"
      >
        <Input
          size="sm"
          aria-label="Origin"
          value={origin}
          onChange={(event) => setOrigin(event.target.value)}
          placeholder="Origin"
          flex="1"
          minW="6rem"
          bg="transparent"
          borderWidth="0"
          borderRadius="full"
          _focus={{ boxShadow: 'none', borderColor: 'transparent' }}
          _focusVisible={{ boxShadow: 'none', borderColor: 'transparent' }}
        />
        <IconButton
          type="button"
          size="sm"
          variant="ghost"
          borderRadius="full"
          flexShrink="0"
          aria-label="Swap origin and destination"
          color="fg"
          onClick={swapLocations}
        >
          <LuArrowRightLeft />
        </IconButton>
        <Input
          size="sm"
          aria-label="Destination"
          value={destination}
          onChange={(event) => setDestination(event.target.value)}
          placeholder="Destination"
          flex="1"
          minW="6rem"
          bg="transparent"
          borderWidth="0"
          borderRadius="full"
          _focus={{ boxShadow: 'none', borderColor: 'transparent' }}
          _focusVisible={{ boxShadow: 'none', borderColor: 'transparent' }}
        />
        <Button
          type="submit"
          size="sm"
          colorPalette="brand"
          borderRadius="full"
          flexShrink="0"
          px="3"
          aria-label="Search routes"
          loading={mutation.isPending}
        >
          <LuSearch />
        </Button>
      </Flex>

      <Box className="trip-search-divider" aria-hidden="true" />

      <Flex align="flex-end" gap="3" flexWrap="wrap">
        <Flex direction="column" gap="1">
          <Text
            fontSize="10px"
            fontWeight="semibold"
            letterSpacing="0.08em"
            textTransform="uppercase"
            color="fg.muted"
            lineHeight="1"
          >
            Departure
          </Text>
          <Input
            size="sm"
            type="datetime-local"
            aria-label="Departure date and time"
            value={departureAt}
            onChange={(event) => setDepartureAt(event.target.value)}
            w="12.5rem"
            bg="bg.subtle"
          />
        </Flex>
        <Flex direction="column" gap="1">
          <Text
            fontSize="10px"
            fontWeight="semibold"
            letterSpacing="0.08em"
            textTransform="uppercase"
            color="fg.muted"
            lineHeight="1"
          >
            Load
          </Text>
          <InputGroup endElement={<Text fontSize="xs" color="fg.muted">lb</Text>}>
            <Input
              size="sm"
              type="number"
              min="1"
              step="any"
              aria-label="Load weight (lb)"
              value={loadWeight}
              onChange={(event) => setLoadWeight(event.target.value)}
              w="8.5rem"
              bg="bg.subtle"
            />
          </InputGroup>
        </Flex>
      </Flex>
    </form>
  )
}
