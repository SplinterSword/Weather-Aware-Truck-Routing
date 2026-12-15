import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Box, Flex, Input, Spinner, Text } from '@chakra-ui/react'
import { useGeocodeSuggestions } from '../hooks/useGeocodeSuggestions'
import type { GeocodeSuggestion } from '../types'

interface LocationAutocompleteProps {
  value: string
  onChange: (value: string) => void
  placeholder: string
  ariaLabel: string
}

/**
 * Borderless location input with a type-ahead dropdown, sized for the
 * header search pill. Selecting a suggestion writes its label back.
 */
export function LocationAutocomplete({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: LocationAutocompleteProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const listId = useId()
  const { data: suggestions = [], isFetching } = useGeocodeSuggestions(value, open)

  const showList =
    open &&
    value.trim().length >= 3 &&
    (suggestions.length > 0 || isFetching)

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [])

  function select(suggestion: GeocodeSuggestion) {
    onChange(suggestion.label)
    setOpen(false)
    setActiveIndex(-1)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!showList || suggestions.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (index + 1) % suggestions.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) =>
        index <= 0 ? suggestions.length - 1 : index - 1,
      )
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault()
      select(suggestions[activeIndex])
    } else if (event.key === 'Escape') {
      setOpen(false)
      setActiveIndex(-1)
    }
  }

  return (
    <Box ref={containerRef} position="relative" flex="1" minW="6rem">
      <Input
        size="sm"
        aria-label={ariaLabel}
        role="combobox"
        aria-expanded={showList}
        aria-autocomplete="list"
        aria-controls={showList ? listId : undefined}
        aria-activedescendant={
          activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined
        }
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
          setOpen(true)
          setActiveIndex(-1)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        w="full"
        textAlign="center"
        bg="transparent"
        borderWidth="0"
        borderRadius="full"
        _focus={{ boxShadow: 'none', borderColor: 'transparent' }}
        _focusVisible={{ boxShadow: 'none', borderColor: 'transparent' }}
      />

      {showList && (
        <Box
          id={listId}
          role="listbox"
          aria-label={`${ariaLabel} suggestions`}
          position="absolute"
          top="calc(100% + 8px)"
          left="0"
          right="0"
          zIndex="50"
          minW="16rem"
          bg="bg.panel"
          color="fg"
          borderWidth="1px"
          borderColor="border"
          borderRadius="lg"
          boxShadow="lg"
          overflow="hidden"
        >
          {suggestions.length === 0 ? (
            <Flex align="center" gap="2" px="3" py="2">
              <Spinner size="xs" />
              <Text fontSize="sm" color="fg.muted">
                Searching…
              </Text>
            </Flex>
          ) : (
            suggestions.map((suggestion, index) => (
              <Box
                key={`${suggestion.label}-${index}`}
                id={`${listId}-option-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                px="3"
                py="2"
                cursor="pointer"
                bg={index === activeIndex ? 'bg.subtle' : 'transparent'}
                _hover={{ bg: 'bg.subtle' }}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => select(suggestion)}
              >
                <Text fontSize="sm" truncate>
                  {suggestion.label}
                </Text>
              </Box>
            ))
          )}
        </Box>
      )}
    </Box>
  )
}
