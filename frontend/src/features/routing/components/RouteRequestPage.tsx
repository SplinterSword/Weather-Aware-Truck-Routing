import { useState, type FormEvent } from 'react'
import { Box, Button, Field, Flex, Heading, Input, NumberInput, Text } from '@chakra-ui/react'
import { useNavigate } from 'react-router'
import { toaster } from '@/components/ui/toast-instance'
import { DEFAULT_LOAD_WEIGHT_LB } from '@/config/app'
import { getErrorMessage } from '@/utils/error'
import { useRoutes } from '../api/useRoutes'
import { useRouteResults } from '../state/routeResultsContext'
import type { RouteRequest } from '../types'

function defaultDeparture(): string {
  const date = new Date()
  date.setHours(date.getHours() + 1, 0, 0, 0)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function RouteRequestPage() {
  const navigate = useNavigate()
  const { setResults } = useRouteResults()
  const mutation = useRoutes()

  const [origin, setOrigin] = useState('Chicago, IL')
  const [destination, setDestination] = useState('Dallas, TX')
  const [departureAt, setDepartureAt] = useState(defaultDeparture)
  const [loadWeight, setLoadWeight] = useState(String(DEFAULT_LOAD_WEIGHT_LB))

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const loadWeightLb = Number(loadWeight)
    const departure = new Date(departureAt)

    if (
      !origin.trim() ||
      !destination.trim() ||
      Number.isNaN(departure.getTime()) ||
      !Number.isFinite(loadWeightLb) ||
      loadWeightLb <= 0
    ) {
      toaster.create({
        title: 'Check your inputs',
        description: 'Enter an origin, destination, valid departure time and a positive load weight.',
        type: 'warning',
      })
      return
    }

    const request: RouteRequest = {
      origin: origin.trim(),
      destination: destination.trim(),
      departure_at: departure.toISOString(),
      load_weight_lb: loadWeightLb,
    }

    try {
      const response = await mutation.mutateAsync(request)
      setResults(request, response)
      navigate('/results')
    } catch (error) {
      toaster.create({
        title: 'Could not generate routes',
        description: getErrorMessage(error),
        type: 'error',
      })
    }
  }

  return (
    <Box className="request-page">
      <form onSubmit={handleSubmit} className="request-card">
        <Heading size="xl">Plan a safer trip</Heading>
        <Text color="fg.muted" mt="2">
          Compare three routes, checkpoint weather risk and a 0–48 hour forecast heatmap.
        </Text>

        <Flex direction="column" gap="5" mt="8">
          <Field.Root required>
            <Field.Label>Origin</Field.Label>
            <Input value={origin} onChange={(event) => setOrigin(event.target.value)} placeholder="Chicago, IL" />
          </Field.Root>

          <Field.Root required>
            <Field.Label>Destination</Field.Label>
            <Input
              value={destination}
              onChange={(event) => setDestination(event.target.value)}
              placeholder="Dallas, TX"
            />
          </Field.Root>

          <Field.Root required>
            <Field.Label>Departure date &amp; time</Field.Label>
            <Input type="datetime-local" value={departureAt} onChange={(event) => setDepartureAt(event.target.value)} />
          </Field.Root>

          <Field.Root required>
            <Field.Label>Load weight (lb)</Field.Label>
            <NumberInput.Root
              value={loadWeight}
              onValueChange={(details) => setLoadWeight(details.value)}
              min={1}
              step={1000}
            >
              <NumberInput.Input />
              <NumberInput.Control>
                <NumberInput.IncrementTrigger />
                <NumberInput.DecrementTrigger />
              </NumberInput.Control>
            </NumberInput.Root>
          </Field.Root>

          <Button type="submit" colorPalette="brand" loading={mutation.isPending} size="lg" mt="2">
            Generate routes
          </Button>
        </Flex>
      </form>
    </Box>
  )
}
