import type { ReactNode } from 'react'
import { Box, Flex, IconButton, Text } from '@chakra-ui/react'
import { motion } from 'framer-motion'
import { LuX } from 'react-icons/lu'

export type FloatingPanelPosition = 'top-left' | 'top-center' | 'right' | 'bottom-center'

const MotionBox = motion.create(Box)

const PANEL_OFFSETS: Record<FloatingPanelPosition, { x: number; y: number }> = {
  'top-left': { x: -16, y: 0 },
  'top-center': { x: 0, y: -16 },
  right: { x: 16, y: 0 },
  'bottom-center': { x: 0, y: 16 },
}

interface FloatingPanelProps {
  title: string
  position: FloatingPanelPosition
  onClose: () => void
  children: ReactNode
}

/** A closable, animated map-style overlay panel shared by the results page. */
export function FloatingPanel({ title, position, onClose, children }: FloatingPanelProps) {
  const offset = PANEL_OFFSETS[position]

  return (
    <MotionBox
      className={`floating-panel floating-panel--${position}`}
      initial={{ opacity: 0, x: offset.x, y: offset.y, scale: 0.97 }}
      animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: offset.x, y: offset.y, scale: 0.97 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      bg="bg.subtle"
      borderWidth="1px"
      borderColor="border"
      borderRadius="lg"
      boxShadow="lg"
      overflow="hidden"
    >
      <Flex className="floating-panel__header" align="center" justify="space-between" gap="3">
        <Text fontWeight="semibold" fontSize="sm">
          {title}
        </Text>
        <IconButton aria-label={`Close ${title}`} size="xs" variant="ghost" onClick={onClose}>
          <LuX />
        </IconButton>
      </Flex>
      <Box className="floating-panel__body no-scrollbar">{children}</Box>
    </MotionBox>
  )
}
