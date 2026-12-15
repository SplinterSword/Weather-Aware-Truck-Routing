import { useState, type FormEvent } from 'react'
import { Button, IconButton, Input } from '@chakra-ui/react'
import { LuArrowRightLeft } from 'react-icons/lu'
import { toaster } from '@/components/ui/toast-instance'
import { getErrorMessage } from '@/utils/error'
import { useRoutes } from '../api/useRoutes'
import { useRouteResults } from '../state/routeResultsContext'
import type { RouteRequest } from '../types'

/**
 * Compact origin/destination changer shown in the header on the results page.
 * Departure time and load weight carry over from the current search.
 */
/** Remounts the inner form whenever a new search completes, syncing the inputs. */
export function ResultHeaderForm() {
  const { response } = useRouteResults()
  return <ResultHeaderFormInner key={response?.request_id ?? 'none'} />
}

function ResultHeaderFormInner() {
  const { request, setResults } = useRouteResults()
  const mutation = useRoutes()
  const [origin, setOrigin] = useState(request?.origin ?? '')
  const [destination, setDestination] = useState(request?.destination ?? '')

  if (!request) return null
  const currentRequest = request

  function swapLocations() {
    setOrigin(destination)
    setDestination(origin)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextOrigin = origin.trim()
    const nextDestination = destination.trim()

    if (!nextOrigin || !nextDestination) {
      toaster.create({
        title: 'Check your locations',
        description: 'Enter both an origin and a destination.',
        type: 'warning',
      })
      return
    }

    const nextRequest: RouteRequest = {
      origin: nextOrigin,
      destination: nextDestination,
      departure_at: currentRequest.departure_at,
      load_weight_lb: currentRequest.load_weight_lb,
    }

    try {
      const response = await mutation.mutateAsync(nextRequest)
      setResults(nextRequest, response)
      toaster.create({ title: 'Routes updated', type: 'success' })
    } catch (error) {
      toaster.create({
        title: 'Could not update routes',
        description: getErrorMessage(error),
        type: 'error',
      })
    }
  }

  return (
    <form onSubmit={handleSubmit} className="header-route-form">
      <Input
        size="sm"
        aria-label="Origin"
        value={origin}
        onChange={(event) => setOrigin(event.target.value)}
        placeholder="Origin"
        w="11rem"
        bg="bg.subtle"
      />
      <IconButton
        type="button"
        size="sm"
        variant="ghost"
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
        w="11rem"
        bg="bg.subtle"
      />
      <Button type="submit" size="sm" colorPalette="brand" loading={mutation.isPending}>
        Update routes
      </Button>
    </form>
  )
}
