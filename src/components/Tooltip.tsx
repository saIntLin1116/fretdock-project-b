import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'

export interface TooltipProps {
  title: string
  desc?: string
  shortcut?: string
  side?: 'top' | 'bottom'
  delayMs?: number
  children: ReactNode
}

interface TooltipCoords {
  top: number
  left: number
  placement: 'top' | 'bottom'
}

export function Tooltip({
  title,
  desc,
  shortcut,
  side = 'top',
  delayMs = 150,
  children,
}: TooltipProps) {
  const triggerRef = useRef<HTMLSpanElement | null>(null)
  const timerRef = useRef<number | null>(null)
  const touchTimerRef = useRef<number | null>(null)
  const autoHideRef = useRef<number | null>(null)
  const longPressTriggeredRef = useRef(false)
  const [visible, setVisible] = useState(false)
  const [coords, setCoords] = useState<TooltipCoords | null>(null)

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (touchTimerRef.current !== null) {
      window.clearTimeout(touchTimerRef.current)
      touchTimerRef.current = null
    }
    if (autoHideRef.current !== null) {
      window.clearTimeout(autoHideRef.current)
      autoHideRef.current = null
    }
  }, [])

  const computeCoords = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const approxWidth = 236
    const approxHeight = desc ? 68 : 34
    const margin = 10

    let placement: 'top' | 'bottom' = side
    if (side === 'top' && rect.top < approxHeight + margin + 8) {
      placement = 'bottom'
    } else if (
      side === 'bottom' &&
      window.innerHeight - rect.bottom < approxHeight + margin + 8
    ) {
      placement = 'top'
    }

    const rawLeft = rect.left + rect.width / 2
    const halfW = approxWidth / 2
    const clampedLeft = Math.max(
      halfW + 8,
      Math.min(window.innerWidth - halfW - 8, rawLeft),
    )
    const top = placement === 'top' ? rect.top - 8 : rect.bottom + 8

    setCoords({ top, left: clampedLeft, placement })
  }, [desc, side])

  const handleEnter = () => {
    clearTimer()
    timerRef.current = window.setTimeout(() => {
      computeCoords()
      setVisible(true)
    }, delayMs)
  }

  const handleLeave = () => {
    clearTimer()
    setVisible(false)
  }

  // Mobile long-press support: hold ~420ms to show tooltip without firing button click
  const handleTouchStart = () => {
    clearTimer()
    longPressTriggeredRef.current = false
    touchTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true
      computeCoords()
      setVisible(true)
      autoHideRef.current = window.setTimeout(() => {
        setVisible(false)
      }, 2800)
    }, 420)
  }

  const handleTouchMove = () => {
    if (touchTimerRef.current !== null) {
      window.clearTimeout(touchTimerRef.current)
      touchTimerRef.current = null
    }
  }

  const handleTouchEnd = () => {
    if (touchTimerRef.current !== null) {
      window.clearTimeout(touchTimerRef.current)
      touchTimerRef.current = null
    }
  }

  const handleClickCapture = (e: React.MouseEvent) => {
    if (longPressTriggeredRef.current) {
      e.preventDefault()
      e.stopPropagation()
      longPressTriggeredRef.current = false
    }
  }

  useEffect(() => {
    return () => clearTimer()
  }, [clearTimer])

  return (
    <span
      ref={triggerRef}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onMouseDown={handleLeave}
      onFocus={handleEnter}
      onBlur={handleLeave}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleLeave}
      onClickCapture={handleClickCapture}
      onContextMenu={(e) => {
        if (longPressTriggeredRef.current) e.preventDefault()
      }}
      className="inline-flex items-center"
    >
      {children}
      {visible &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              transform:
                coords.placement === 'top'
                  ? 'translate(-50%, -100%)'
                  : 'translate(-50%, 0)',
            }}
            className="pointer-events-none z-[120] w-max max-w-[240px] rounded-xl border border-amber-400/35 bg-[#151924]/95 px-2.5 py-2 text-left shadow-[0_12px_36px_-10px_rgba(0,0,0,0.85)] backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-amber-200">
                {title}
              </span>
              {shortcut && (
                <span className="rounded border border-white/15 bg-white/[0.06] px-1 py-0.5 font-mono text-[9.5px] font-semibold text-zinc-300">
                  {shortcut}
                </span>
              )}
            </div>
            {desc && (
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-zinc-300">
                {desc}
              </p>
            )}
          </div>,
          document.body,
        )}
    </span>
  )
}
