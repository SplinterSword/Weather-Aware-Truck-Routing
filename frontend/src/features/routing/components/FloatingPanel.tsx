import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Box, Flex, IconButton, Text } from '@chakra-ui/react'
import { motion, useDragControls, useMotionValue } from 'framer-motion'
import { LuX } from 'react-icons/lu'

export type FloatingPanelPosition = 'top-left' | 'top-center' | 'right' | 'bottom-center'

export interface PanelOffset {
  x: number
  y: number
}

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
  /** Element the panel cannot be dragged outside of (the map stage). */
  constraintsRef?: RefObject<HTMLElement | null>
  /** Persisted drag offset from a previous mount; applied once via the outer element. */
  offset?: PanelOffset
  onDragEnd?: (offset: PanelOffset) => void
  active?: boolean
  onActivate?: () => void
}

/** A closable, animated, draggable map-style overlay panel. Drag from the header. */
export function FloatingPanel({
  title,
  position,
  onClose,
  children,
  constraintsRef,
  offset = { x: 0, y: 0 },
  onDragEnd,
  active = false,
  onActivate,
}: FloatingPanelProps) {
  const dragControls = useDragControls()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const hasDraggedRef = useRef(false)
  const reportTimerRef = useRef<number | null>(null)
  // Capture the persisted offset once so later prop updates don't double-apply
  // while this mount's own drag transforms are in flight.
  const [mountOffset] = useState<PanelOffset>(offset)
  const enterOffset = PANEL_OFFSETS[position]

  // Report the settled transform (after constraint spring-back) so the persisted
  // offset always describes a resting, in-bounds position — never raw pointer deltas.
  useEffect(() => {
    const scheduleReport = () => {
      if (reportTimerRef.current !== null) window.clearTimeout(reportTimerRef.current)
      reportTimerRef.current = window.setTimeout(() => {
        if (hasDraggedRef.current) onDragEnd?.({ x: x.get(), y: y.get() })
      }, 150)
    }
    const track = () => {
      if (hasDraggedRef.current) scheduleReport()
    }
    const unsubscribeX = x.on('change', track)
    const unsubscribeY = y.on('change', track)
    return () => {
      unsubscribeX()
      unsubscribeY()
      if (reportTimerRef.current !== null) window.clearTimeout(reportTimerRef.current)
    }
  }, [x, y, onDragEnd])

  return (
    <Box
      className={`floating-panel floating-panel--${position}`}
      style={{
        transform: `translate(${mountOffset.x}px, ${mountOffset.y}px)`,
        zIndex: active ? 30 : 10,
      }}
    >
      <MotionBox
        style={{ x, y }}
        initial={{ opacity: 0, x: enterOffset.x, y: enterOffset.y, scale: 0.97 }}
        animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
        exit={{ opacity: 0, scale: 0.97 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        drag
        dragListener={false}
        dragControls={dragControls}
        dragConstraints={constraintsRef}
        dragElastic={0.15}
        dragMomentum={false}
        whileDrag={{ scale: 1.02 }}
        onDragEnd={() => {
          hasDraggedRef.current = true
          if (reportTimerRef.current !== null) window.clearTimeout(reportTimerRef.current)
          reportTimerRef.current = window.setTimeout(() => {
            onDragEnd?.({ x: x.get(), y: y.get() })
          }, 150)
        }}
        bg="bg.subtle"
        borderWidth="1px"
        borderColor="border"
        borderRadius="lg"
        boxShadow="lg"
        overflow="hidden"
      >
        <Flex
          className="floating-panel__header"
          align="center"
          justify="space-between"
          gap="3"
          onPointerDown={(event) => {
            onActivate?.()
            dragControls.start(event.nativeEvent)
          }}
        >
          <Text fontWeight="semibold" fontSize="sm">
            {title}
          </Text>
          <IconButton aria-label={`Close ${title}`} size="xs" variant="ghost" onClick={onClose}>
            <LuX />
          </IconButton>
        </Flex>
        <Box className="floating-panel__body no-scrollbar">{children}</Box>
      </MotionBox>
    </Box>
  )
}
