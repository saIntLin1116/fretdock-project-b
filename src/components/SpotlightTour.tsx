import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, X } from 'lucide-react'
import { TRANSLATIONS, type Lang } from '../i18n'

interface SpotlightTourProps {
  lang: Lang
  mode: 'studio' | 'youtube' | 'ai-creation'
  step: number
  onStepChange: (step: number) => void
  onSwitchToYoutubeTour?: () => void
  onSwitchToAiTour?: () => void
  onClose: () => void
  onOpenGuide: () => void
}

interface TourStep {
  target: string
  title: string
  description: string
}

interface TourRect {
  top: number
  left: number
  width: number
  height: number
}

export function SpotlightTour({
  lang,
  mode,
  step,
  onStepChange,
  onSwitchToYoutubeTour,
  onSwitchToAiTour,
  onClose,
  onOpenGuide,
}: SpotlightTourProps) {
  const t = TRANSLATIONS[lang]
  const cardRef = useRef<HTMLDivElement | null>(null)
  const [targetRect, setTargetRect] = useState<TourRect | null>(null)
  const [cardPosition, setCardPosition] = useState({ left: 16, top: 16 })
  const steps: TourStep[] =
    mode === 'youtube'
      ? [
          { target: 'tour-yt-player', title: t.tourYtPlayerTitle, description: t.tourYtPlayerDesc },
          { target: 'tour-yt-ab', title: t.tourYtAbTitle, description: t.tourYtAbDesc },
          { target: 'tour-yt-chords', title: t.tourYtChordsTitle, description: t.tourYtChordsDesc },
        ]
      : mode === 'ai-creation'
        ? [
            {
              target: 'tour-ai-prompt',
              title: lang === 'zh' ? '1. 輸入靈感與情緒' : '1. Describe Your Song Idea',
              description:
                lang === 'zh'
                  ? '輸入一句歌曲想法或直接套用靈感範例，也可點選情緒標籤與「更多設定」指定調性、拍號或段落長度。'
                  : 'Type a short prompt or pick a starter idea, then fine-tune mood tags, key, time signature, or length in More settings.',
            },
            {
              target: 'tour-ai-style',
              title: lang === 'zh' ? '2. 選編曲風格並生成' : '2. Choose Style & Generate',
              description:
                lang === 'zh'
                  ? '挑選 5 種吉他編曲風格（滑鼠懸停或手機長按可看手感說明），按下生成即可產生主歌＋副歌兩段和弦進行。'
                  : 'Pick from 5 guitar styles (hover or long-press for feel details), then generate a complete Verse + Chorus progression.',
            },
            {
              target: 'tour-ai-result',
              title: lang === 'zh' ? '3. 試聽、看樂理並送進工作室' : '3. Preview, Inspect & Send to Studio',
              description:
                lang === 'zh'
                  ? '點選和弦可即時試聽並查看共同音與半音移動提示；滿意後一鍵送進編曲工作室調整指型、列印練習紙或匯出 MIDI。'
                  : 'Click chords to audition and inspect voice-leading cues, then send the arrangement to Studio, print a practice sheet, or export MIDI.',
            },
          ]
        : [
            { target: 'tour-header', title: t.tourHeaderTitle, description: t.tourHeaderDesc },
            { target: 'tour-key-explorer', title: t.tourKeyTitle, description: t.tourKeyDesc },
            { target: 'tour-fretboard', title: t.tourFretboardTitle, description: t.tourFretboardDesc },
            { target: 'tour-tuning-capo', title: t.tourTuningTitle, description: t.tourTuningDesc },
            { target: 'tour-substitutions', title: t.tourSubstitutionsTitle, description: t.tourSubstitutionsDesc },
            { target: 'tour-progression', title: t.tourProgressionTitle, description: t.tourProgressionDesc },
            { target: 'tour-ai-tools', title: t.tourAiTitle, description: t.tourAiDesc },
          ]
  const currentStep = Math.min(Math.max(step, 0), steps.length - 1)
  const item = steps[currentStep]

  useLayoutEffect(() => {
    let disposed = false
    let frame = 0
    let settleTimer = 0

    const updatePosition = () => {
      if (disposed) return
      const target = document.querySelector<HTMLElement>(`[data-tour="${item.target}"]`)
      const rect = target?.getBoundingClientRect()
      const measured = rect && rect.width > 0 && rect.height > 0
        ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
        : null
      setTargetRect(measured)

      const viewportWidth = window.innerWidth
      const viewportHeight = window.innerHeight
      const isMobile = viewportWidth < 640
      const margin = isMobile ? 10 : 16
      const card = cardRef.current
      const cardWidth = Math.min(card?.offsetWidth || (isMobile ? 360 : 400), viewportWidth - margin * 2)
      const cardHeight = card?.offsetHeight || (isMobile ? 190 : 260)
      const left = Math.max(margin, Math.min(
        measured && !isMobile ? measured.left + measured.width / 2 - cardWidth / 2 : (viewportWidth - cardWidth) / 2,
        viewportWidth - cardWidth - margin,
      ))
      let top = (viewportHeight - cardHeight) / 2
      if (measured) {
        const below = measured.top + measured.height + 12
        const above = measured.top - cardHeight - 12
        const spaceBelow = viewportHeight - (measured.top + measured.height) - margin
        const spaceAbove = measured.top - margin

        if (isMobile) {
          // On mobile portrait, dock cleanly at the bottom (or top if target is in lower half) so the highlighted box stays visible!
          const targetCenterY = measured.top + measured.height / 2
          if (targetCenterY <= viewportHeight * 0.52) {
            top = Math.max(below, viewportHeight - cardHeight - margin)
          } else {
            top = Math.min(above, margin)
          }
        } else if (below + cardHeight <= viewportHeight - margin) {
          top = below
        } else if (above >= margin) {
          top = above
        } else {
          // Pick whichever side has more room instead of covering the center of the target
          top = spaceBelow >= spaceAbove ? viewportHeight - cardHeight - margin : margin
        }
      }
      top = Math.max(margin, Math.min(top, viewportHeight - cardHeight - margin))
      setCardPosition({ left, top })
    }

    const scheduleUpdate = () => {
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(updatePosition)
    }

    const isMobile = window.innerWidth < 640
    const target = document.querySelector<HTMLElement>(`[data-tour="${item.target}"]`)
    if (target) {
      try {
        // On mobile, align target near top so the bottom-docked tour card never covers it
        target.scrollIntoView({ behavior: 'smooth', block: isMobile ? 'start' : 'center', inline: 'nearest' })
      } catch {
        target.scrollIntoView()
      }
    }
    updatePosition()
    settleTimer = window.setTimeout(updatePosition, 360)
    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    window.addEventListener('resize', scheduleUpdate)
    return () => {
      disposed = true
      window.clearTimeout(settleTimer)
      window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', scheduleUpdate)
      window.removeEventListener('resize', scheduleUpdate)
    }
  }, [item.target, item.title, item.description])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        event.stopPropagation()
        onStepChange(Math.max(0, currentStep - 1))
      } else if (event.key === 'ArrowRight' || event.key === 'Enter') {
        event.preventDefault()
        event.stopPropagation()
        if (currentStep === steps.length - 1) onClose()
        else onStepChange(currentStep + 1)
      } else if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [currentStep, onStepChange, onClose, steps.length])

  const closeAndOpenGuide = () => {
    onClose()
    onOpenGuide()
  }

  return (
    <div className="fixed inset-0 z-[100]" aria-modal="true" role="dialog" aria-label={t.tourDialogLabel}>
      <div className={`absolute inset-0 ${targetRect ? '' : 'bg-[#05060a]/75 backdrop-blur-[1px]'}`} />
      {targetRect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[101] rounded-xl border-2 border-amber-300 shadow-[0_0_0_2px_rgba(251,191,36,0.35),0_0_28px_8px_rgba(251,191,36,0.4),0_0_0_9999px_rgba(5,6,10,0.76)] transition-[top,left,width,height] duration-200"
          style={{ top: targetRect.top - 4, left: targetRect.left - 4, width: targetRect.width + 8, height: targetRect.height + 8 }}
        />
      )}
      <div
        ref={cardRef}
        className="fixed z-[102] max-h-[calc(100dvh-1.5rem)] w-[min(400px,calc(100vw-1.25rem))] overflow-y-auto rounded-2xl border border-amber-300/40 bg-[#131620]/95 p-3.5 shadow-[0_20px_70px_rgba(0,0,0,0.7)] backdrop-blur-md sm:p-5"
        style={{ left: cardPosition.left, top: cardPosition.top }}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div>
            <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300">{t.tourEyebrow}</p>
            <h2 className="mt-0.5 sm:mt-1 text-sm sm:text-base font-bold text-white">{item.title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t.tourClose} className="rounded-lg p-1 sm:p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 sm:mt-3 text-xs sm:text-sm leading-relaxed text-zinc-300">{item.description}</p>
        <div className="mt-3 sm:mt-4 flex items-center justify-between gap-3">
          <span className="text-[11px] sm:text-xs font-semibold tabular-nums text-zinc-400">{currentStep + 1} / {steps.length}</span>
          <div className="flex items-center gap-1.5" aria-label={t.tourProgressLabel}>
            {steps.map((tourStep, index) => (
              <span key={tourStep.target} className={`h-1.5 rounded-full transition-all ${index === currentStep ? 'w-5 bg-amber-300' : 'w-1.5 bg-zinc-600'}`} />
            ))}
          </div>
        </div>
        <div className="mt-3 sm:mt-4 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 border-t border-white/[0.08] pt-2.5 sm:pt-3">
          <button type="button" onClick={closeAndOpenGuide} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium text-amber-200 hover:bg-amber-400/10">
            <BookOpen className="h-3.5 w-3.5" />{t.tourFullGuide}
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-400 hover:bg-white/10 hover:text-zinc-100">{t.tourSkip}</button>
            <button type="button" disabled={currentStep === 0} onClick={() => onStepChange(currentStep - 1)} className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40">
              <ArrowLeft className="h-3.5 w-3.5" />{t.tourPrevious}
            </button>
            {mode === 'studio' && currentStep === steps.length - 1 && onSwitchToYoutubeTour && (
              <button
                type="button"
                onClick={onSwitchToYoutubeTour}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-400/45 bg-rose-500/15 px-2.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
              >
                {t.tourTryYoutube}
              </button>
            )}
            {mode !== 'ai-creation' && currentStep === steps.length - 1 && onSwitchToAiTour && (
              <button
                type="button"
                onClick={onSwitchToAiTour}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                {lang === 'zh' ? '看 AI 創作' : 'Try AI Creation'}
              </button>
            )}
            <button type="button" onClick={() => currentStep === steps.length - 1 ? onClose() : onStepChange(currentStep + 1)} className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-300">
              {currentStep === steps.length - 1 ? t.tourFinish : t.tourNext}<ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
