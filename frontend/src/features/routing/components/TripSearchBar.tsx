import { useState, type FormEvent } from 'react'
import { Button, Flex, IconButton, Input, InputGroup, Text } from '@chakra-ui/react'
import { AnimatePresence, motion } from 'framer-motion'
import { LuArrowRightLeft, LuSearch } from 'react-icons/lu'
import { toaster } from '@/components/ui/toast-instance'
import { DEFAULT_LOAD_WEIGHT_LB } from '@/config/app'
import { getErrorMessage } from '@/utils/error'
import { useRoutes } from '../api/useRoutes'
import { useRouteResults } from '../state/routeResultsContext'
import type { RouteRequest } from '../types'
import { formatEta } from '../utils/format'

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
  const [pickerOpen, setPickerOpen] = useState(false)
  const [draftDate, setDraftDate] = useState(() => departureAt.split('T')[0] ?? '')
  const [draftTime, setDraftTime] = useState(() => departureAt.split('T')[1]?.slice(0, 5) ?? '')

  const hadSearch = request !== null

  function togglePicker() {
    if (!pickerOpen) {
      setDraftDate(departureAt.split('T')[0] ?? '')
      setDraftTime(departureAt.split('T')[1]?.slice(0, 5) ?? '')
    }
    setPickerOpen((current) => !current)
  }

  function applyPicker() {
    if (!draftDate || !draftTime) {
      toaster.create({
        title: 'Pick a date and time',
        description: 'Choose both a departure date and a departure time.',
        type: 'warning',
      })
      return
    }
    setDepartureAt(`${draftDate}T${draftTime}`)
    setPickerOpen(false)
  }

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
        minW="20rem"
        maxW="72rem"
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
          textAlign="center"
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
          textAlign="center"
          bg="transparent"
          borderWidth="0"
          borderRadius="full"
          _focus={{ boxShadow: 'none', borderColor: 'transparent' }}
          _focusVisible={{ boxShadow: 'none', borderColor: 'transparent' }}
        />
        <Flex position="relative" flex="1" minW="8rem">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            flex="1"
            borderRadius="full"
            justifyContent="center"
            fontWeight="normal"
            color={departureAt ? 'fg' : 'fg.muted'}
            aria-label="Departure date and time"
            aria-expanded={pickerOpen}
            onClick={togglePicker}
            _hover={{ bg: 'transparent' }}
          >
            {departureAt ? formatEta(departureAt) : 'Departure time'}
          </Button>

          {pickerOpen && (
            <Flex
              position="fixed"
              inset="0"
              zIndex={40}
              aria-hidden="true"
              onClick={() => setPickerOpen(false)}
            />
          )}
          <AnimatePresence initial={false}>
            {pickerOpen && (
              <motion.div
                key="departure-picker"
                className="departure-picker-panel"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
              >
                <Flex
                  direction="column"
                  gap="3"
                  bg="bg.panel"
                  color="fg"
                  borderWidth="1px"
                  borderColor="border"
                  borderRadius="lg"
                  boxShadow="xl"
                  p="4"
                >
                  <Flex direction="column" gap="1">
                    <Text fontSize="xs" fontWeight="semibold" color="fg.muted">
                      Date
                    </Text>
                    <Input
                      size="sm"
                      type="date"
                      aria-label="Departure date"
                      value={draftDate}
                      onChange={(event) => setDraftDate(event.target.value)}
                      bg="bg.subtle"
                    />
                  </Flex>
                  <Flex direction="column" gap="1">
                    <Text fontSize="xs" fontWeight="semibold" color="fg.muted">
                      Time
                    </Text>
                    <Input
                      size="sm"
                      type="time"
                      aria-label="Departure time"
                      value={draftTime}
                      onChange={(event) => setDraftTime(event.target.value)}
                      bg="bg.subtle"
                    />
                  </Flex>
                  <Flex justify="flex-end" gap="2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      color="fg"
                      onClick={() => setPickerOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="button" size="sm" colorPalette="brand" onClick={applyPicker}>
                      Apply
                    </Button>
                  </Flex>
                </Flex>
              </motion.div>
            )}
          </AnimatePresence>
        </Flex>
        <InputGroup flex="1" minW="6rem" endElement={<Text fontSize="xs" color="fg.muted">lb</Text>}>
          <Input
            size="sm"
            type="number"
            min="1"
            step="any"
            aria-label="Load weight (lb)"
            placeholder="Load"
            value={loadWeight}
            onChange={(event) => setLoadWeight(event.target.value)}
            w="full"
            textAlign="center"
            bg="transparent"
            borderWidth="0"
            borderRadius="full"
            _focus={{ boxShadow: 'none', borderColor: 'transparent' }}
            _focusVisible={{ boxShadow: 'none', borderColor: 'transparent' }}
          />
        </InputGroup>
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
    </form>
  )
}
