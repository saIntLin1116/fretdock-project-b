import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Note } from 'tonal'
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eraser,
  Layers,
  Lock,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Unlock,
  Volume2,
} from 'lucide-react'
import { TRANSLATIONS, type Lang } from '../i18n'
import type { InteractiveNoteHandle } from '../lib/audio'
import { setChordDragData } from '../lib/dnd'
import { Tooltip } from './Tooltip'
import { VerticalChordBox } from './VerticalChordBox'
import {
  GUITAR_TUNINGS,
  ROOT_KEYS,
  detectChordsFromFrets,
  getChordInfo,
  spellMidiNote,
  toggleChordMajorMinor,
  type CapoSuggestion,
  type DiatonicChord,
  type RootKey,
  type TuningId,
} from '../lib/musicTheory'
import {
  SCALE_DEFINITIONS,
  buildScaleMapData,
  getCagedBoxRanges,
  getRecommendedScalesForChord,
  getScaleDef,
  type ScaleId,
} from '../lib/scales'
import {
  buildCustomVoicing,
  formatCustomChordFallbackLabel,
  formatPositionLock,
  getCustomFretsNoteNames,
  getPositionLockRanges,
  parsePositionLock,
  togglePositionLockPreset,
  type GuitarVoicing,
  type PositionLockPreset,
  type SinglePositionLockPreset,
  type StringSetFilter,
  type VoicingFilter,
} from '../lib/voicings'

export type FretboardViewMode = 'voicing' | 'allTones' | 'scale' | 'reverse'
export type FretboardLabelMode = 'note' | 'degree'

interface FretboardProps {
  lang: Lang
  tourStep?: number | null
  rootKey: RootKey
  soundingChordSymbol: string
  shapeChordSymbol: string
  shapeChordNotes: string[]
  shapeChordChromas: number[]
  shapeChordDegreeLabels: string[]
  diatonicChords: DiatonicChord[]
  soundingScaleChromas: number[]
  shapeScaleChromas: number[]
  shapeScaleNotes: string[]
  preferFlats: boolean
  capo: number
  capoSuggestions: CapoSuggestion[]
  tuningId: TuningId
  voicings: GuitarVoicing[]
  voicingIndex: number
  hasExactMatchInPosition: boolean
  viewMode: FretboardViewMode
  voicingFilter: VoicingFilter
  stringSetFilter: StringSetFilter
  positionLock: PositionLockPreset
  labelMode: FretboardLabelMode
  showScaleOverlay: boolean
  onChangeCapo: (capo: number) => void
  onChangeTuning: (tuning: TuningId) => void
  onChangeViewMode: (mode: FretboardViewMode) => void
  onChangeVoicingFilter: (filter: VoicingFilter) => void
  onChangeStringSet: (set: StringSetFilter) => void
  onChangePositionLock: (preset: PositionLockPreset) => void
  onChangeLabelMode: (mode: FretboardLabelMode) => void
  onToggleScaleOverlay: () => void
  onChangeVoicingIndex: (idx: number) => void
  onSwitchToSevenths: () => void
  isFavorited: boolean
  onToggleFavorite: () => void
  onToggleMajorMinor: () => void
  onAddChord: (
    symbol: string,
    roman?: string,
    customFrets?: (number | null)[],
  ) => void
  isReverseFavorited?: (frets: (number | null)[], symbol?: string) => boolean
  onToggleReverseFavorite?: (
    symbol: string,
    frets: (number | null)[],
    isUnnamed: boolean,
  ) => void
  onStrum: () => void
  onArpeggio: () => void
  onStrumMidiNotes: (midiNotes: number[]) => void
  onArpeggioMidiNotes: (midiNotes: number[]) => void
  onPlayNote: (soundingMidi: number) => void
  onStartInteractiveNote: (soundingMidi: number) => InteractiveNoteHandle | null
  canDragEditVoicing?: boolean
  selectedSlotId?: string | null
  customVoicing?: GuitarVoicing | null
  onDragEditVoicing?: (
    newFrets: (number | null)[],
    detectedSymbol: string,
    detectedRoman?: string,
  ) => void
  onRenameCustomVoicing?: (symbol: string, roman?: string) => void
  onResetCustomVoicing?: () => void
  onDragEditActiveChange?: (active: boolean) => void
}

const INLAY_FRETS = new Set([3, 5, 7, 9, 15, 17, 19, 21, 24])

export function Fretboard({
  lang,
  tourStep = null,
  rootKey,
  soundingChordSymbol,
  shapeChordSymbol,
  shapeChordNotes,
  shapeChordChromas,
  shapeChordDegreeLabels,
  diatonicChords,
  soundingScaleChromas,
  shapeScaleChromas,
  shapeScaleNotes,
  preferFlats,
  capo,
  capoSuggestions,
  tuningId,
  voicings,
  voicingIndex,
  hasExactMatchInPosition,
  viewMode,
  voicingFilter,
  stringSetFilter,
  positionLock,
  labelMode,
  showScaleOverlay,
  onChangeCapo,
  onChangeTuning,
  onChangeViewMode,
  onChangeVoicingFilter,
  onChangeStringSet,
  onChangePositionLock,
  onChangeLabelMode,
  onToggleScaleOverlay,
  onChangeVoicingIndex,
  onSwitchToSevenths,
  isFavorited,
  onToggleFavorite,
  onToggleMajorMinor,
  onAddChord,
  isReverseFavorited,
  onToggleReverseFavorite,
  onStrum,
  onArpeggio,
  onStrumMidiNotes,
  onArpeggioMidiNotes,
  onPlayNote,
  onStartInteractiveNote,
  canDragEditVoicing = false,
  selectedSlotId = null,
  customVoicing = null,
  onDragEditVoicing,
  onRenameCustomVoicing,
  onResetCustomVoicing,
  onDragEditActiveChange,
}: FretboardProps) {
  const t = TRANSLATIONS[lang]
  const [pulsingKey, setPulsingKey] = useState<string | null>(null)
  const [showCompactTools, setShowCompactTools] = useState(false)
  const [showTuningCapoTools, setShowTuningCapoTools] = useState(false)
  const [capoPitchMode, setCapoPitchMode] = useState<'shape' | 'sounding'>('shape')

  useEffect(() => {
    if (tourStep === 2 || tourStep === 3) setShowCompactTools(true)
    if (tourStep === 3) setShowTuningCapoTools(true)
  }, [tourStep])
  // PRO Scale Map state
  const [scaleRoot, setScaleRoot] = useState<RootKey>(rootKey)
  const [scaleId, setScaleId] = useState<ScaleId>('minor_pentatonic')
  const [followChordScale, setFollowChordScale] = useState(true)
  const [highlightChordInScale, setHighlightChordInScale] = useState<boolean>(true)
  const [fretCount, setFretCount] = useState<15 | 22 | 24>(15)
  const activePointersRef = useRef(
    new Map<number, {
      stringIdx: number
      fret: number
      downAt: number
      slid: boolean
      handle: InteractiveNoteHandle | null
    }>(),
  )
  const [activeFretKeys, setActiveFretKeys] = useState<Set<string>>(() => new Set())
  const [hoveredCell, setHoveredCell] = useState<{
    stringIdx: number
    fret: number
  } | null>(null)
  const [activeCagedBox, setActiveCagedBox] = useState<1 | 2 | 3 | 4 | 5 | null>(null)
  const previousGlobalRoot = useRef(rootKey)
  const chordScaleRecommendations = useMemo(
    () => getRecommendedScalesForChord(soundingChordSymbol),
    [soundingChordSymbol],
  )

  // Keep a manually selected scale root in sync with global key changes.
  useEffect(() => {
    if (previousGlobalRoot.current !== rootKey) {
      previousGlobalRoot.current = rootKey
      if (!followChordScale) setScaleRoot(rootKey)
    }
  }, [rootKey, followChordScale])

  // Following is enabled by default; entering Scale Map or changing chord applies its first suggestion.
  useEffect(() => {
    if (!followChordScale || viewMode !== 'scale' || !chordScaleRecommendations) return
    setScaleRoot(chordScaleRecommendations.root)
    setScaleId(chordScaleRecommendations.scales[0].id)
  }, [followChordScale, viewMode, chordScaleRecommendations])

  const applyChordScaleRecommendation = () => {
    if (!chordScaleRecommendations) return
    setScaleRoot(chordScaleRecommendations.root)
    setScaleId(chordScaleRecommendations.scales[0].id)
  }

  // Reverse Chord Finder state: 6 strings (index 0 = low 6th string .. index 5 = high 1st string)
  const [reverseFrets, setReverseFrets] = useState<(number | null)[]>([
    null,
    null,
    null,
    null,
    null,
    null,
  ])

  const tuning = GUITAR_TUNINGS[tuningId]
  const baseVoicing = customVoicing ?? voicings[voicingIndex] ?? null
  const isReverseMode = viewMode === 'reverse'
  const isScaleMode = viewMode === 'scale'

  // Drag-to-edit voicing note state (supports single note or Shift/Cmd multi-selected group)
  const [selectedVoicingStrings, setSelectedVoicingStrings] = useState<number[]>([])
  const [dragEdit, setDragEdit] = useState<{
    pointerId: number
    originStringIdx: number
    originFret: number
    targetStringIdx: number
    targetFret: number
    movingStrings: number[]
    baseFrets: (number | null)[]
    moved: boolean
  } | null>(null)
  const dragNoteHandleRef = useRef<InteractiveNoteHandle | null>(null)
  const lastVoicingDotTapRef = useRef<{
    stringIdx: number
    fret: number
    at: number
  } | null>(null)
  const lastMutedGhostTapRef = useRef<{
    stringIdx: number
    fret: number
    at: number
  } | null>(null)
  const [mutedGhostFrets, setMutedGhostFrets] = useState<(number | null)[]>([
    null,
    null,
    null,
    null,
    null,
    null,
  ])

  useEffect(() => {
    setMutedGhostFrets([null, null, null, null, null, null])
    setSelectedVoicingStrings([])
    lastVoicingDotTapRef.current = null
    lastMutedGhostTapRef.current = null
  }, [selectedSlotId])

  useEffect(() => {
    if (!customVoicing) {
      setMutedGhostFrets([null, null, null, null, null, null])
    }
  }, [customVoicing])

  useEffect(() => {
    onDragEditActiveChange?.(dragEdit !== null)
  }, [dragEdit, onDragEditActiveChange])

  useEffect(() => {
    if (viewMode !== 'voicing') {
      setSelectedVoicingStrings([])
    }
  }, [viewMode])

  const computeDraggedGroup = (
    baseFrets: (number | null)[],
    movingStrings: number[],
    originStringIdx: number,
    originFret: number,
    targetStringIdx: number,
    targetFret: number,
  ): {
    frets: (number | null)[]
    movedTargets: { stringIdx: number; fret: number }[]
  } => {
    const validMoving = movingStrings.filter(
      (s) => s >= 0 && s < 6 && baseFrets[s] !== null,
    )
    if (validMoving.length === 0) {
      return { frets: [...baseFrets], movedTargets: [] }
    }

    const rawDeltaFret = targetFret - originFret
    const rawDeltaString = targetStringIdx - originStringIdx

    // Clamp group delta so every selected note stays inside [0, totalFrets] and [0, 5]
    let minDeltaFret = -Infinity
    let maxDeltaFret = Infinity
    let minDeltaString = -Infinity
    let maxDeltaString = Infinity
    for (const s of validMoving) {
      const f = baseFrets[s] as number
      minDeltaFret = Math.max(minDeltaFret, -f)
      maxDeltaFret = Math.min(maxDeltaFret, fretCount - f)
      minDeltaString = Math.max(minDeltaString, -s)
      maxDeltaString = Math.min(maxDeltaString, 5 - s)
    }
    const deltaFret = Math.max(minDeltaFret, Math.min(maxDeltaFret, rawDeltaFret))
    const deltaString = Math.max(
      minDeltaString,
      Math.min(maxDeltaString, rawDeltaString),
    )

    const next = [...baseFrets]
    for (const s of validMoving) {
      next[s] = null
    }
    const movedTargets: { stringIdx: number; fret: number }[] = []
    for (const s of validMoving) {
      const ns = s + deltaString
      const nf = (baseFrets[s] as number) + deltaFret
      next[ns] = nf
      movedTargets.push({ stringIdx: ns, fret: nf })
    }
    return { frets: next, movedTargets }
  }

  const previewDragResult = useMemo(() => {
    if (!dragEdit) return null
    return computeDraggedGroup(
      dragEdit.baseFrets,
      dragEdit.movingStrings,
      dragEdit.originStringIdx,
      dragEdit.originFret,
      dragEdit.targetStringIdx,
      dragEdit.targetFret,
    )
  }, [dragEdit, fretCount])

  const previewDragFrets = previewDragResult?.frets ?? null

  const activeVoicing = useMemo(() => {
    if (previewDragFrets) return buildCustomVoicing(previewDragFrets, tuningId)
    return baseVoicing
  }, [previewDragFrets, baseVoicing, tuningId])

  const customOrDragFrets = previewDragFrets ?? customVoicing?.frets ?? null
  const dragDetectedChords = useMemo(
    () =>
      customOrDragFrets
        ? detectChordsFromFrets(
            customOrDragFrets,
            tuning.midi,
            capo,
            diatonicChords,
            preferFlats,
          )
        : [],
    [customOrDragFrets, tuning.midi, capo, diatonicChords, preferFlats],
  )

  const scaleMap = useMemo(
    () => buildScaleMapData(scaleRoot, scaleId, capo, preferFlats),
    [scaleRoot, scaleId, capo, preferFlats],
  )

  const cagedBoxes = useMemo(
    () => getCagedBoxRanges(scaleMap.shapeRootChroma, tuning.midi[0]),
    [scaleMap.shapeRootChroma, tuning.midi],
  )

  const detectedChords = useMemo(
    () =>
      isReverseMode
        ? detectChordsFromFrets(
            reverseFrets,
            tuning.midi,
            capo,
            diatonicChords,
            preferFlats,
          )
        : [],
    [isReverseMode, reverseFrets, tuning.midi, capo, diatonicChords, preferFlats],
  )

  const reverseSoundingMidis = useMemo(() => {
    const list: number[] = []
    reverseFrets.forEach((f, idx) => {
      if (f !== null) list.push(tuning.midi[idx] + f + capo)
    })
    return list.sort((a, b) => a - b)
  }, [reverseFrets, tuning.midi, capo])

  const isDrop2TriadEmpty =
    viewMode === 'voicing' &&
    (voicingFilter === 'drop2' || voicingFilter === 'drop2Rootless') &&
    shapeChordChromas.length < 4

  const effectiveViewMode: FretboardViewMode =
    viewMode === 'voicing' && !activeVoicing ? 'allTones' : viewMode

  const totalFrets = fretCount

  const selectedCagedBox =
    isScaleMode && activeCagedBox !== null
      ? cagedBoxes.find((b) => b.box === activeCagedBox) ?? null
      : null

  const selectedPositionPresets = parsePositionLock(positionLock)
  const lockedRanges: [number, number][] = selectedCagedBox
    ? [[selectedCagedBox.minFret, selectedCagedBox.maxFret]]
    : !isReverseMode
      ? getPositionLockRanges(positionLock)
      : []
  const isLocked = lockedRanges.length > 0
  const isFretInLockedRanges = (fret: number) =>
    lockedRanges.some(([min, max]) => fret >= min && fret <= max)

  const rootChroma = shapeChordChromas[0] ?? -1

  const isOutsideTensionChroma = (shapeChroma: number) => {
    const soundingChroma = (((shapeChroma + capo) % 12) + 12) % 12
    return !soundingScaleChromas.includes(soundingChroma)
  }

  // Compact SVG Layout constants (expands cleanly for 22-fret Scale Map)
  const width = totalFrets >= 24 ? 1480 : totalFrets > 15 ? 1360 : 1040
  const height = 208
  const leftPad = 58
  const rightPad = 20
  const topPad = 34
  const bottomPad = 24
  const nutWidth = 7
  const boardWidth = width - leftPad - rightPad
  const fretWidth = boardWidth / totalFrets
  const stringSpacing = (height - topPad - bottomPad) / 5

  // Standard TAB orientation: String 1 (high, index 5) at top, String 6 (low, index 0) at bottom
  const getStringY = (stringIdx: number) => topPad + (5 - stringIdx) * stringSpacing
  const getFretX = (fret: number) => leftPad + fret * fretWidth
  const getDotX = (fret: number) =>
    fret === 0 ? leftPad - 18 : leftPad + (fret - 0.5) * fretWidth

  const handleFretClick = (stringIdx: number, fret: number, shapeMidi: number) => {
    if (isReverseMode) {
      setReverseFrets((prev) => {
        const next = [...prev]
        next[stringIdx] = prev[stringIdx] === fret ? null : fret
        return next
      })
      onPlayNote(shapeMidi + capo)
      return
    }

    const key = `${stringIdx}-${fret}`
    setPulsingKey(key)
    onPlayNote(shapeMidi + capo)
    window.setTimeout(() => {
      setPulsingKey((prev) => (prev === key ? null : prev))
    }, 320)
  }

  const syncActiveFretKeys = () => {
    setActiveFretKeys(
      new Set(
        [...activePointersRef.current.values()].map(({ stringIdx, fret }) => `${stringIdx}-${fret}`),
      ),
    )
  }

  const getFretboardCell = (event: PointerEvent<SVGSVGElement>) => {
    const svg = event.currentTarget
    const matrix = svg.getScreenCTM()
    if (!matrix) return null
    const point = svg.createSVGPoint()
    point.x = event.clientX
    point.y = event.clientY
    const { x, y } = point.matrixTransform(matrix.inverse())
    if (x < leftPad - 32 || x > width - rightPad || y < topPad - stringSpacing / 2 || y > height - bottomPad + stringSpacing / 2) {
      return null
    }
    const stringIdx = Math.max(0, Math.min(5, 5 - Math.round((y - topPad) / stringSpacing)))
    const fret = x < leftPad ? 0 : Math.max(1, Math.min(totalFrets, Math.floor((x - leftPad) / fretWidth) + 1))
    return { stringIdx, fret }
  }

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (isReverseMode || event.button !== 0) return
    const cell = getFretboardCell(event)
    if (!cell) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)

    // Double-tapping a dimmed muted ghost dot restores that string back into the chord
    if (
      canDragEditVoicing &&
      !isScaleMode &&
      effectiveViewMode === 'voicing' &&
      baseVoicing &&
      baseVoicing.frets[cell.stringIdx] === null &&
      mutedGhostFrets[cell.stringIdx] === cell.fret &&
      onDragEditVoicing
    ) {
      const now = performance.now()
      const prevTap = lastMutedGhostTapRef.current
      if (
        prevTap &&
        prevTap.stringIdx === cell.stringIdx &&
        prevTap.fret === cell.fret &&
        now - prevTap.at <= 340
      ) {
        lastMutedGhostTapRef.current = null
        const restoredFrets = [...baseVoicing.frets]
        restoredFrets[cell.stringIdx] = cell.fret
        setMutedGhostFrets((prev) => {
          const next = [...prev]
          next[cell.stringIdx] = null
          return next
        })
        const detected = detectChordsFromFrets(
          restoredFrets,
          tuning.midi,
          capo,
          diatonicChords,
          preferFlats,
        )
        const top = detected[0]
        const nextSymbol =
          top?.symbol ??
          formatCustomChordFallbackLabel(
            restoredFrets,
            tuningId,
            capo,
            preferFlats,
          )
        onDragEditVoicing(restoredFrets, nextSymbol, top?.romanInKey ?? undefined)
        return
      }
      lastMutedGhostTapRef.current = {
        stringIdx: cell.stringIdx,
        fret: cell.fret,
        at: now,
      }
      // Still allow single-tap preview sound on the first tap
    }

    // In Voicing mode, Shift/Cmd/Ctrl+Click toggles multi-selection; dragging moves single dot or whole selected group
    if (
      canDragEditVoicing &&
      !isScaleMode &&
      effectiveViewMode === 'voicing' &&
      baseVoicing &&
      baseVoicing.frets[cell.stringIdx] === cell.fret
    ) {
      if (event.shiftKey || event.metaKey || event.ctrlKey) {
        onPlayNote(tuning.midi[cell.stringIdx] + cell.fret + capo)
        setSelectedVoicingStrings((prev) =>
          prev.includes(cell.stringIdx)
            ? prev.filter((s) => s !== cell.stringIdx)
            : [...prev, cell.stringIdx],
        )
        return
      }

      const activeSelected = selectedVoicingStrings.filter(
        (s) => baseVoicing.frets[s] !== null,
      )
      const isDraggingGroup =
        activeSelected.length > 1 && activeSelected.includes(cell.stringIdx)
      const movingStrings = isDraggingGroup ? activeSelected : [cell.stringIdx]
      if (!isDraggingGroup && selectedVoicingStrings.length > 0) {
        setSelectedVoicingStrings([])
      }

      dragNoteHandleRef.current?.stop(false)
      dragNoteHandleRef.current = onStartInteractiveNote(
        tuning.midi[cell.stringIdx] + cell.fret + capo,
      )
      setDragEdit({
        pointerId: event.pointerId,
        originStringIdx: cell.stringIdx,
        originFret: cell.fret,
        targetStringIdx: cell.stringIdx,
        targetFret: cell.fret,
        movingStrings,
        baseFrets: [...baseVoicing.frets],
        moved: false,
      })
      return
    }

    if (selectedVoicingStrings.length > 0 && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
      setSelectedVoicingStrings([])
    }

    const handle = onStartInteractiveNote(tuning.midi[cell.stringIdx] + cell.fret + capo)
    activePointersRef.current.set(event.pointerId, {
      ...cell,
      downAt: performance.now(),
      slid: false,
      handle,
    })
    syncActiveFretKeys()
  }

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const hoverTarget =
      event.pointerType === 'mouse' || event.pointerType === 'pen'
        ? getFretboardCell(event)
        : null
    if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
      setHoveredCell((prev) => {
        if (!hoverTarget) return prev ? null : prev
        if (
          prev &&
          prev.stringIdx === hoverTarget.stringIdx &&
          prev.fret === hoverTarget.fret
        ) {
          return prev
        }
        return hoverTarget
      })
    }

    if (isReverseMode) return

    if (dragEdit && dragEdit.pointerId === event.pointerId) {
      const cell = getFretboardCell(event)
      if (
        !cell ||
        (cell.stringIdx === dragEdit.targetStringIdx &&
          cell.fret === dragEdit.targetFret)
      ) {
        return
      }
      const nextMidi = tuning.midi[cell.stringIdx] + cell.fret + capo
      if (cell.stringIdx === dragEdit.targetStringIdx) {
        dragNoteHandleRef.current?.slideTo(nextMidi, 0.06)
      } else {
        dragNoteHandleRef.current?.stop(false)
        dragNoteHandleRef.current = onStartInteractiveNote(nextMidi)
      }
      setDragEdit((prev) =>
        prev
          ? {
              ...prev,
              targetStringIdx: cell.stringIdx,
              targetFret: cell.fret,
              moved:
                cell.stringIdx !== prev.originStringIdx ||
                cell.fret !== prev.originFret,
            }
          : null,
      )
      return
    }

    const active = activePointersRef.current.get(event.pointerId)
    if (!active) return
    const cell = getFretboardCell(event)
    if (!cell || (cell.stringIdx === active.stringIdx && cell.fret === active.fret)) return

    if (cell.stringIdx === active.stringIdx) {
      active.handle?.slideTo(tuning.midi[cell.stringIdx] + cell.fret + capo, 0.065)
      activePointersRef.current.set(event.pointerId, { ...active, ...cell, slid: true })
    } else {
      active.handle?.stop(false)
      const handle = onStartInteractiveNote(tuning.midi[cell.stringIdx] + cell.fret + capo)
      activePointersRef.current.set(event.pointerId, { ...active, ...cell, slid: true, handle })
    }
    syncActiveFretKeys()
  }

  const handlePointerUp = (event: PointerEvent<SVGSVGElement>) => {
    if (dragEdit && dragEdit.pointerId === event.pointerId) {
      dragNoteHandleRef.current?.stop(!dragEdit.moved)
      dragNoteHandleRef.current = null
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      if (dragEdit.moved && onDragEditVoicing) {
        lastVoicingDotTapRef.current = null
        const { frets: finalFrets, movedTargets } = computeDraggedGroup(
          dragEdit.baseFrets,
          dragEdit.movingStrings,
          dragEdit.originStringIdx,
          dragEdit.originFret,
          dragEdit.targetStringIdx,
          dragEdit.targetFret,
        )
        if (dragEdit.movingStrings.length > 1) {
          setSelectedVoicingStrings(movedTargets.map((t) => t.stringIdx))
        }
        setMutedGhostFrets((prev) => {
          let changed = false
          const next = [...prev]
          for (const t of movedTargets) {
            if (next[t.stringIdx] !== null) {
              next[t.stringIdx] = null
              changed = true
            }
          }
          return changed ? next : prev
        })
        const detected = detectChordsFromFrets(
          finalFrets,
          tuning.midi,
          capo,
          diatonicChords,
          preferFlats,
        )
        const top = detected[0]
        const nextSymbol =
          top?.symbol ??
          formatCustomChordFallbackLabel(finalFrets, tuningId, capo, preferFlats)
        onDragEditVoicing(finalFrets, nextSymbol, top?.romanInKey ?? undefined)
      } else if (!dragEdit.moved && onDragEditVoicing) {
        const now = performance.now()
        const prevTap = lastVoicingDotTapRef.current
        if (
          prevTap &&
          prevTap.stringIdx === dragEdit.originStringIdx &&
          prevTap.fret === dragEdit.originFret &&
          now - prevTap.at <= 340
        ) {
          lastVoicingDotTapRef.current = null
          const activeStringCount = dragEdit.baseFrets.filter(
            (f) => f !== null,
          ).length
          if (activeStringCount > 1) {
            const mutedFrets = [...dragEdit.baseFrets]
            mutedFrets[dragEdit.originStringIdx] = null
            setMutedGhostFrets((prev) => {
              const next = [...prev]
              next[dragEdit.originStringIdx] = dragEdit.originFret
              return next
            })
            const detected = detectChordsFromFrets(
              mutedFrets,
              tuning.midi,
              capo,
              diatonicChords,
              preferFlats,
            )
            const top = detected[0]
            const nextSymbol =
              top?.symbol ??
              formatCustomChordFallbackLabel(
                mutedFrets,
                tuningId,
                capo,
                preferFlats,
              )
            onDragEditVoicing(mutedFrets, nextSymbol, top?.romanInKey ?? undefined)
          }
        } else {
          lastVoicingDotTapRef.current = {
            stringIdx: dragEdit.originStringIdx,
            fret: dragEdit.originFret,
            at: now,
          }
        }
      }
      setDragEdit(null)
      return
    }

    const active = activePointersRef.current.get(event.pointerId)
    if (!active) return
    const quickTap = !active.slid && performance.now() - active.downAt < 180
    active.handle?.stop(quickTap)
    activePointersRef.current.delete(event.pointerId)
    syncActiveFretKeys()
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  useEffect(() => () => {
    dragNoteHandleRef.current?.stop(false)
    dragNoteHandleRef.current = null
    activePointersRef.current.forEach(({ handle }) => handle?.stop(false))
    activePointersRef.current.clear()
  }, [])

  const getDegreeForChroma = (chroma: number): string => {
    const idx = shapeChordChromas.indexOf(chroma)
    if (idx !== -1) return shapeChordDegreeLabels[idx] ?? ''
    if (activeVoicing?.rootless && rootChroma >= 0) {
      const diff = (chroma - rootChroma + 12) % 12
      if (diff === 2) return '9'
      if (diff === 5) return '11'
      if (diff === 9) return '13'
    }
    return ''
  }

  const getInversionLabel = (inv?: GuitarVoicing['inversion']): string => {
    if (inv === 'root') return t.invRoot
    if (inv === '1st') return t.inv1st
    if (inv === '2nd') return t.inv2nd
    if (inv === '3rd') return t.inv3rd
    return ''
  }

  const preferredSpellingNotes = [...shapeChordNotes, ...shapeScaleNotes]

  const positionPresets: { id: 'free' | SinglePositionLockPreset; label: string }[] = [
    { id: 'free', label: t.positionFree },
    { id: 'pos_0_4', label: t.pos_0_4 },
    { id: 'pos_3_7', label: t.pos_3_7 },
    { id: 'pos_5_9', label: t.pos_5_9 },
    { id: 'pos_7_12', label: t.pos_7_12 },
    { id: 'pos_9_14', label: t.pos_9_14 },
    ...(fretCount >= 22
      ? [{ id: 'pos_12_16' as const, label: t.pos_12_16 }]
      : []),
    ...(fretCount >= 22
      ? [{ id: 'pos_17_21' as const, label: t.pos_17_21 }]
      : []),
  ]

  const lockRegions = lockedRanges.map(([min, max]) => {
    const startX = min <= 1 ? leftPad : getFretX(min - 1)
    const endX = getFretX(Math.min(max, totalFrets))
    return { min, max, startX, endX }
  })
  const dimRegions: { x: number; width: number }[] = []
  if (lockRegions.length > 0) {
    let cursor = leftPad
    for (const region of lockRegions) {
      if (region.startX > cursor) {
        dimRegions.push({ x: cursor, width: region.startX - cursor })
      }
      cursor = Math.max(cursor, region.endX)
    }
    const boardEndX = leftPad + boardWidth
    if (cursor < boardEndX) {
      dimRegions.push({ x: cursor, width: boardEndX - cursor })
    }
  }

  const hasAnyOutsideNote = shapeChordChromas.some(isOutsideTensionChroma)

  const renderFretCountControl = () => (
    <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#0b0d12] p-0.5 text-[11px]">
      {([15, 22, 24] as const).map((count) => (
        <button
          key={count}
          type="button"
          onClick={() => {
            if (
              count === 15 &&
              (selectedPositionPresets.includes('pos_12_16') ||
                selectedPositionPresets.includes('pos_17_21'))
            ) {
              const filtered = selectedPositionPresets.filter(
                (p) => p !== 'pos_12_16' && p !== 'pos_17_21',
              )
              onChangePositionLock(formatPositionLock(filtered))
            }
            setFretCount(count)
          }}
          className={`rounded-md px-2 py-0.5 font-mono font-medium transition ${
            fretCount === count
              ? count === 15
                ? 'bg-zinc-800 text-zinc-100'
                : 'bg-violet-500/30 text-violet-100'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {count === 15 ? t.scaleFrets15 : count === 22 ? t.scaleFrets22 : t.scaleFrets24}
        </button>
      ))}
    </div>
  )

  return (
    <section data-tour="tour-fretboard" className="rounded-2xl border border-white/[0.08] bg-[#12151e] p-3 sm:p-3.5 shadow-xl">
      {/* Header Row: Reverse Finder OR Scale Map PRO OR Normal Chord Info */}
      {isReverseMode ? (
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-xs font-semibold text-cyan-200">
              <Search className="h-3.5 w-3.5" />
              {t.reverseMode}
            </span>

            {reverseSoundingMidis.length < 2 ? (
              <span className="text-xs text-zinc-400">{t.reverseEmpty}</span>
            ) : detectedChords.length === 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {(() => {
                  const fallbackSym = formatCustomChordFallbackLabel(
                    reverseFrets,
                    tuningId,
                    capo,
                    preferFlats,
                  )
                  return (
                    <div
                      draggable
                      onDragStart={(e) =>
                        setChordDragData(e, {
                          symbol: fallbackSym,
                          customFrets: [...reverseFrets],
                        })
                      }
                      title={
                        lang === 'zh'
                          ? '可拖拉至下方進行草稿條'
                          : 'Drag into the progression bar below'
                      }
                      className="inline-flex cursor-grab items-center overflow-hidden rounded-lg border border-amber-400/50 bg-amber-500/10 text-amber-200 active:cursor-grabbing"
                    >
                      <button
                        type="button"
                        onClick={() => onStrumMidiNotes(reverseSoundingMidis)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs"
                      >
                        <span className="font-mono font-bold">{fallbackSym}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onAddChord(fallbackSym, undefined, [...reverseFrets])
                        }
                        title={t.addToProg}
                        className="border-l border-white/[0.08] px-1.5 py-1.5 text-emerald-300 transition hover:bg-white/[0.08] hover:text-emerald-200"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  )
                })()}
                <span className="text-xs text-amber-300/90">{t.reverseNoMatch}</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {detectedChords.slice(0, 4).map((det, idx) => (
                  <div
                    key={det.symbol}
                    draggable
                    onDragStart={(e) =>
                      setChordDragData(e, {
                        symbol: det.symbol,
                        roman: det.romanInKey ?? undefined,
                        customFrets: [...reverseFrets],
                      })
                    }
                    title={
                      lang === 'zh'
                        ? '點擊試聽，或直接拖拉至下方進行草稿條'
                        : 'Click to audition, or drag into the progression bar'
                    }
                    className={`inline-flex cursor-grab items-center overflow-hidden rounded-lg border active:cursor-grabbing ${
                      idx === 0
                        ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                        : 'border-white/[0.1] bg-[#0b0d12] text-zinc-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onStrumMidiNotes(det.midiNotes)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs"
                    >
                      <span className="font-mono font-bold">{det.symbol}</span>
                      <span
                        className={`rounded px-1 py-0.5 font-mono text-[10px] ${
                          det.romanInKey
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {det.romanInKey ?? t.reverseOutsideKey}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAddChord(
                          det.symbol,
                          det.romanInKey ?? undefined,
                          [...reverseFrets],
                        )
                      }
                      title={t.addToProg}
                      className="border-l border-white/[0.08] px-1.5 py-1.5 text-emerald-300 transition hover:bg-white/[0.08] hover:text-emerald-200"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    {onToggleReverseFavorite && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleReverseFavorite(det.symbol, reverseFrets, false)
                        }
                        title={
                          isReverseFavorited?.(reverseFrets, det.symbol)
                            ? t.favRemove
                            : t.favAdd
                        }
                        className="border-l border-white/[0.08] px-1.5 py-1.5 text-amber-300 transition hover:bg-white/[0.08] hover:text-amber-200"
                      >
                        <Star
                          className={`h-3 w-3 ${
                            isReverseFavorited?.(reverseFrets, det.symbol)
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-amber-300'
                          }`}
                        />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onToggleReverseFavorite &&
              (() => {
                const primaryDetected = detectedChords[0]
                const isUnnamed = !primaryDetected
                const targetSymbol =
                  primaryDetected?.symbol ??
                  formatCustomChordFallbackLabel(
                    reverseFrets,
                    tuningId,
                    capo,
                    preferFlats,
                  )
                const favActive = Boolean(
                  reverseSoundingMidis.length > 0 &&
                    isReverseFavorited?.(reverseFrets, targetSymbol),
                )
                return (
                  <button
                    type="button"
                    disabled={reverseSoundingMidis.length === 0}
                    onClick={() =>
                      onToggleReverseFavorite(
                        targetSymbol,
                        reverseFrets,
                        isUnnamed,
                      )
                    }
                    title={favActive ? t.favRemove : t.favAdd}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-amber-300 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-amber-200 disabled:opacity-40"
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        favActive ? 'fill-amber-400 text-amber-400' : 'text-amber-300'
                      }`}
                    />
                    <span>{favActive ? t.favRemove : t.favAdd}</span>
                  </button>
                )
              })()}
            {reverseSoundingMidis.length > 0 && detectedChords.length === 0 && (
              <button
                type="button"
                onClick={() =>
                  onAddChord(
                    formatCustomChordFallbackLabel(
                      reverseFrets,
                      tuningId,
                      capo,
                      preferFlats,
                    ),
                    undefined,
                    [...reverseFrets],
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-emerald-200"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.addToProg}
              </button>
            )}
            <button
              type="button"
              disabled={reverseSoundingMidis.length === 0}
              onClick={() => onStrumMidiNotes(reverseSoundingMidis)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-40"
            >
              <Volume2 className="h-3.5 w-3.5" />
              {t.strumChord}
            </button>
            <button
              type="button"
              disabled={reverseSoundingMidis.length === 0}
              onClick={() => onArpeggioMidiNotes(reverseSoundingMidis)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/25 hover:bg-white/[0.08] disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5 text-amber-400" />
              {t.arpeggio}
            </button>
            <button
              type="button"
              onClick={() => setReverseFrets([null, null, null, null, null, null])}
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-white/25 hover:text-zinc-100"
            >
              <Eraser className="h-3.5 w-3.5" />
              {t.reverseClear}
            </button>
          </div>
        </div>
      ) : isScaleMode ? (
        <>
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-gradient-to-r from-amber-500/20 to-violet-500/20 px-2.5 py-1 text-xs font-bold text-amber-200">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              {t.scaleMapMode}
              <span className="ml-0.5 rounded bg-amber-400 px-1 py-0.2 font-mono text-[9px] font-extrabold text-zinc-950">
                PRO
              </span>
            </span>

            {/* Scale Root Selector */}
            <select
              value={scaleRoot}
              onChange={(e) => {
                setFollowChordScale(false)
                setScaleRoot(e.target.value as RootKey)
              }}
              aria-label={t.rootLabel}
              className="rounded-lg border border-amber-400/40 bg-[#0b0d12] px-2 py-1 font-mono text-xs font-bold text-amber-300 focus:border-amber-400 focus:outline-none"
            >
              {ROOT_KEYS.map((rk) => (
                <option key={`sr-${rk}`} value={rk} className="bg-[#12151e] text-zinc-100">
                  {rk}
                </option>
              ))}
            </select>

            {/* Scale Type Grouped Selector */}
            <select
              value={scaleId}
              onChange={(e) => {
                setFollowChordScale(false)
                setScaleId(e.target.value as ScaleId)
              }}
              aria-label={t.scaleMapMode}
              style={{ colorScheme: 'dark' }}
              className="rounded-lg border border-violet-400/40 bg-[#0b0d12] px-2.5 py-1 text-xs font-semibold text-violet-100 focus:border-violet-400 focus:outline-none"
            >
              <optgroup
                label={t.scaleCatPentatonic}
                className="bg-[#12151e] text-amber-300"
              >
                {SCALE_DEFINITIONS.filter((s) => s.category === 'pentatonic').map((s) => (
                  <option
                    key={s.id}
                    value={s.id}
                    className="bg-[#12151e] text-zinc-100"
                  >
                    {lang === 'zh' ? s.labelZh : s.labelEn}
                  </option>
                ))}
              </optgroup>
              <optgroup
                label={t.scaleCatModes}
                className="bg-[#12151e] text-amber-300"
              >
                {SCALE_DEFINITIONS.filter((s) => s.category === 'modes').map((s) => (
                  <option
                    key={s.id}
                    value={s.id}
                    className="bg-[#12151e] text-zinc-100"
                  >
                    {lang === 'zh' ? s.labelZh : s.labelEn}
                  </option>
                ))}
              </optgroup>
              <optgroup
                label={t.scaleCatAdvanced}
                className="bg-[#12151e] text-amber-300"
              >
                {SCALE_DEFINITIONS.filter((s) => s.category === 'advanced').map((s) => (
                  <option
                    key={s.id}
                    value={s.id}
                    className="bg-[#12151e] text-zinc-100"
                  >
                    {lang === 'zh' ? s.labelZh : s.labelEn}
                  </option>
                ))}
              </optgroup>
            </select>

            {/* Scale Tone Pills */}
            <div className="flex flex-wrap items-center gap-1">
              {scaleMap.soundingNotes.map((note, idx) => {
                const semi = scaleMap.def.semitones[idx]
                const isChar = scaleMap.def.characteristicSemitones.includes(semi)
                return (
                  <span
                    key={`sn-${note}-${idx}`}
                    className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                      idx === 0
                        ? 'border border-amber-500/40 bg-amber-500/20 text-amber-300'
                        : isChar
                          ? 'border border-rose-400/50 bg-rose-500/20 text-rose-200'
                          : 'border border-violet-500/30 bg-violet-500/15 text-violet-200'
                    }`}
                  >
                    {note}
                    <span className="text-[9px] opacity-75">
                      {scaleMap.def.degrees[idx]}
                    </span>
                  </span>
                )
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* CAGED Box 1-5 Quick Selector */}
            <div className="inline-flex items-center rounded-lg border border-amber-400/30 bg-[#0b0d12] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setActiveCagedBox(null)}
                className={`rounded-md px-2 py-0.5 font-medium transition ${
                  activeCagedBox === null
                    ? 'bg-amber-500/25 text-amber-200'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t.scaleBoxAll}
              </button>
              {cagedBoxes.map((b) => (
                <button
                  key={b.box}
                  type="button"
                  onClick={() =>
                    setActiveCagedBox((prev) => (prev === b.box ? null : b.box))
                  }
                  title={`${b.label} (Frets ${b.minFret}–${b.maxFret})`}
                  className={`rounded-md px-1.5 py-0.5 font-mono font-semibold transition ${
                    activeCagedBox === b.box
                      ? 'bg-amber-500 text-zinc-950'
                      : 'text-zinc-400 hover:text-amber-200'
                  }`}
                >
                  B{b.box}
                </button>
              ))}
            </div>

            {/* Highlight Active Chord Safe Tones Toggle */}
            <button
              type="button"
              onClick={() => setHighlightChordInScale((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                highlightChordInScale
                  ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/[0.08] bg-[#0b0d12] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {t.scaleHighlightChord} ({soundingChordSymbol})
            </button>

            {renderFretCountControl()}

            {/* Play Ascending Scale Audition */}
            <button
              type="button"
              onClick={() => onArpeggioMidiNotes(scaleMap.auditionMidiNotes)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {t.scalePlayAudition}
            </button>
          </div>
        </div>
        {chordScaleRecommendations && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-violet-400/15 bg-[#0b0d12]/70 px-2.5 py-2">
            <span className="mr-1 text-[11px] font-medium text-zinc-400">
              {lang === 'zh'
                ? `適合 ${soundingChordSymbol} 彈奏的推薦音階`
                : `Recommended scales for ${soundingChordSymbol}`}
            </span>
            {chordScaleRecommendations.scales.map((recommendation) => {
              const def = getScaleDef(recommendation.id)
              const selected = scaleRoot === chordScaleRecommendations.root && scaleId === recommendation.id
              return (
                <button
                  key={recommendation.id}
                  type="button"
                  title={lang === 'zh' ? recommendation.reasonZh : recommendation.reasonEn}
                  aria-pressed={selected}
                  onClick={() => {
                    setScaleRoot(chordScaleRecommendations.root)
                    setScaleId(recommendation.id)
                    setFollowChordScale(false)
                  }}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    selected
                      ? 'border-violet-300/60 bg-violet-500/25 text-violet-100'
                      : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-violet-300/40 hover:text-violet-100'
                  }`}
                >
                  {chordScaleRecommendations.root} {lang === 'zh' ? def.labelZh : def.labelEn}
                </button>
              )
            })}
            <button
              type="button"
              role="switch"
              aria-checked={followChordScale}
              onClick={() => {
                const shouldFollow = !followChordScale
                setFollowChordScale(shouldFollow)
                if (shouldFollow) applyChordScaleRecommendation()
              }}
              className={`ml-auto inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                followChordScale
                  ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${followChordScale ? 'bg-emerald-300' : 'bg-zinc-500'}`} />
              {lang === 'zh' ? '跟隨和弦' : 'Follow chord'}
            </button>
          </div>
        )}
        </>
      ) : (
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight text-zinc-50">
                {soundingChordSymbol}
              </h2>

              {(() => {
                const flipped = toggleChordMajorMinor(soundingChordSymbol)
                if (flipped === soundingChordSymbol) return null
                return (
                  <button
                    type="button"
                    onClick={onToggleMajorMinor}
                    title={t.flipMajMinTitle}
                    className="inline-flex items-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-violet-200 transition hover:border-violet-400/70 hover:bg-violet-500/25"
                  >
                    <ArrowLeftRight className="h-3 w-3 text-violet-300" />
                    {flipped}
                  </button>
                )
              })()}

              {capo > 0 && (
                <span className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-200">
                  Capo {capo} → {t.capoPlayingShape}: {shapeChordSymbol}
                </span>
              )}

              <span className="text-xs text-zinc-400">{t.chordTones}:</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(() => {
                  const displayNotes =
                    capo > 0 && capoPitchMode === 'sounding'
                      ? getChordInfo(soundingChordSymbol).notes
                      : shapeChordNotes
                  return displayNotes.map((note, idx) => {
                    const chroma = shapeChordChromas[idx] ?? 0
                    const isOutside = isOutsideTensionChroma(chroma)
                    return (
                      <span
                        key={`${note}-${idx}`}
                        className={`inline-flex items-center gap-1 rounded-md bg-white/[0.03] px-2 py-0.5 font-mono text-xs font-semibold ${
                          isOutside
                            ? 'border border-dashed border-white/20 text-rose-300'
                            : idx === 0
                              ? 'border border-white/[0.08] text-amber-300'
                              : 'border border-white/[0.08] text-sky-300'
                        }`}
                      >
                        {note}
                        <span className="text-[10px] opacity-80">
                          {shapeChordDegreeLabels[idx]}
                        </span>
                      </span>
                    )
                  })
                })()}
              </div>

              {effectiveViewMode === 'voicing' &&
                activeVoicing?.type === 'drop2' && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-500/35 bg-fuchsia-500/15 px-2.5 py-0.5 text-[11px] font-medium text-fuchsia-200">
                    <span>{activeVoicing.rootless ? 'Drop 2 Rootless' : 'Drop 2'}</span>
                    <span className="opacity-50">·</span>
                    <span>{getInversionLabel(activeVoicing.inversion)}</span>
                    <span className="opacity-50">·</span>
                    <span className="font-mono">
                      {t.stringsPrefix} {activeVoicing.stringSet}
                    </span>
                  </span>
                )}

              {effectiveViewMode === 'voicing' &&
                activeVoicing?.type === 'shell' && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-200">
                    <span>{t.shellVoicingTag}</span>
                    <span className="opacity-50">·</span>
                    <span className="font-mono">{activeVoicing.stringSet}</span>
                  </span>
                )}
            </div>
          </div>

          {/* Playback & Voicing Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            {effectiveViewMode === 'voicing' && voicings.length > 0 && (
              <div className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0b0d12] px-1.5 py-1">
                <button
                  type="button"
                  onClick={() =>
                    onChangeVoicingIndex(
                      (voicingIndex - 1 + voicings.length) % voicings.length,
                    )
                  }
                  className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
                  aria-label="Previous voicing"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1.5 font-mono text-xs text-zinc-300">
                  {t.voicingLabel} {voicingIndex + 1} {t.voicingOf} {voicings.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeVoicingIndex((voicingIndex + 1) % voicings.length)
                  }
                  className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
                  aria-label="Next voicing"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <Tooltip
              side="top"
              title={isFavorited ? t.favRemove : t.favAdd}
              desc={
                lang === 'zh'
                  ? isFavorited
                    ? '將此和弦與把位指型從最愛書籤中移除。'
                    : '將目前的和弦與把位指型收藏到最愛，方便隨時叫出或跨裝置同步。'
                  : isFavorited
                    ? 'Remove this chord voicing from Favorites.'
                    : 'Save the current chord and voicing shape to Favorites.'
              }
            >
              <button
                type="button"
                aria-label={isFavorited ? t.favRemove : t.favAdd}
                onClick={onToggleFavorite}
                className={`inline-flex items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] p-1.5 transition hover:border-white/20 hover:bg-white/[0.08] ${
                  isFavorited ? 'text-amber-300' : 'text-amber-300/90 hover:text-amber-200'
                }`}
              >
                <Star
                  className={`h-4 w-4 ${
                    isFavorited ? 'fill-amber-400 text-amber-400' : 'text-amber-300'
                  }`}
                />
              </button>
            </Tooltip>

            <Tooltip
              side="top"
              title={t.addToProg}
              desc={
                lang === 'zh'
                  ? '將目前的和弦與指型加入下方進行草稿條。'
                  : 'Add the current chord and voicing to the progression bar below.'
              }
            >
              <button
                type="button"
                aria-label={t.addToProg}
                onClick={() => onAddChord(soundingChordSymbol)}
                className="inline-flex items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] p-1.5 text-emerald-300 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-emerald-200"
              >
                <Plus className="h-4 w-4" />
              </button>
            </Tooltip>

            <button
              type="button"
              onClick={onStrum}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 shadow-[0_0_16px_-4px_rgba(245,158,11,0.7)] transition hover:bg-amber-400 active:scale-[0.98]"
            >
              <Volume2 className="h-3.5 w-3.5" />
              {t.strumChord}
            </button>

            <button
              type="button"
              onClick={onArpeggio}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/25 hover:bg-white/[0.08] active:scale-[0.98]"
            >
              <Play className="h-3.5 w-3.5 text-amber-400" />
              {t.arpeggio}
            </button>

            {/* Compact Side Panel: quick Drop 2 + Settings toggle */}
            <button
              type="button"
              onClick={() =>
                onChangeVoicingFilter(voicingFilter === 'drop2' ? 'all' : 'drop2')
              }
              className={`sm:hidden rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                voicingFilter === 'drop2'
                  ? 'border-fuchsia-400/60 bg-fuchsia-500/20 text-fuchsia-200'
                  : 'border-white/[0.1] bg-[#0b0d12] text-zinc-300'
              }`}
            >
              Drop 2
            </button>

            <button
              type="button"
              onClick={() => setShowCompactTools((v) => !v)}
              className={`sm:hidden inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                showCompactTools
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-100 shadow-[0_0_12px_-4px_rgba(245,158,11,0.55)]'
                  : 'border-amber-400/40 bg-amber-500/10 text-amber-200 hover:border-amber-400/65 hover:bg-amber-500/15'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-amber-300" />
              {t.compactSettings}
            </button>
          </div>
        </div>
      )}

      {/* Desktop always-visible control strip: Position Settings (left) + Display Mode (always visible) + Tuning & Capo (far right) */}
      <div className="hidden sm:flex mt-2 flex-wrap items-center gap-2 border-t border-white/[0.06] pt-2 text-xs">
        <button
          type="button"
          onClick={() => setShowCompactTools((v) => !v)}
          aria-expanded={showCompactTools}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
            showCompactTools ||
            voicingFilter !== 'all' ||
            stringSetFilter !== 'all' ||
            positionLock !== 'free' ||
            showScaleOverlay ||
            fretCount !== 15
              ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
              : 'border-white/[0.08] bg-[#0b0d12] text-zinc-300 hover:border-amber-400/40 hover:text-amber-200'
          }`}
        >
          <SlidersHorizontal className="h-3 w-3 shrink-0 text-amber-400" />
          <span>{lang === 'zh' ? '把位設定' : 'Position'}</span>
          {showCompactTools ? (
            <ChevronUp className="h-3.5 w-3.5 text-zinc-400" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
          )}
        </button>

        {/* Always-visible Display Mode selector (no need to expand settings) */}
        <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#0b0d12] p-0.5">
          <button
            type="button"
            onClick={() => onChangeViewMode('voicing')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              viewMode === 'voicing'
                ? 'bg-zinc-800 text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {t.voicingMode}
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('allTones')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              viewMode === 'allTones'
                ? 'bg-zinc-800 text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {t.allTonesMode}
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('scale')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
              viewMode === 'scale'
                ? 'bg-violet-500/30 text-violet-100'
                : 'text-amber-200/85 hover:text-amber-100'
            }`}
          >
            <Sparkles className="h-3 w-3 text-amber-300" />
            {t.scaleMapMode}
            <span className="rounded bg-amber-400/90 px-1 font-mono text-[9px] font-extrabold text-zinc-950">
              PRO
            </span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('reverse')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
              viewMode === 'reverse'
                ? 'bg-cyan-500/25 text-cyan-200'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Search className="h-3 w-3" />
            {t.reverseMode}
          </button>
        </div>

        {/* Always-visible 15 / 22 / 24 fret range toggle */}
        {renderFretCountControl()}

        {/* Far-right independent Tuning / Capo collapsible category button */}
        <button
          type="button"
          data-tour="tour-tuning-capo"
          onClick={() => setShowTuningCapoTools((v) => !v)}
          aria-expanded={showTuningCapoTools}
          className={`ml-auto inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
            showTuningCapoTools || capo > 0 || tuningId !== 'standard'
              ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-200'
              : 'border-white/[0.08] bg-[#0b0d12] text-zinc-300 hover:border-emerald-400/40 hover:text-emerald-200'
          }`}
        >
          <SlidersHorizontal className="h-3 w-3 shrink-0 text-emerald-400" />
          <span>{lang === 'zh' ? '調弦 / Capo' : 'Tuning / Capo'}</span>
          {(capo > 0 || tuningId !== 'standard') && (
            <span className="rounded bg-emerald-400/20 px-1 font-mono text-[10px] text-emerald-200">
              {capo > 0 ? `C${capo}` : tuningId}
            </span>
          )}
          {showTuningCapoTools ? (
            <ChevronUp className="h-3.5 w-3.5 text-zinc-400" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
          )}
        </button>
      </div>

      {/* Collapsible Tuning & Capo panel (desktop independent category; mobile uses 把位 / Capo 設定) */}
      {showTuningCapoTools && (
        <div className="hidden sm:flex mt-2 flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-400/20 bg-[#0b0d12]/80 px-3 py-2 text-xs">
          {/* Alternate Tuning Selector */}
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-white">{t.tuningLabel}:</span>
            <select
              value={tuningId}
              onChange={(e) => onChangeTuning(e.target.value as TuningId)}
              aria-label={t.tuningLabel}
              className="rounded-lg border border-white/[0.08] bg-[#12151e] px-2 py-1 text-xs font-medium text-zinc-200 focus:border-emerald-400/50 focus:outline-none"
            >
              {(Object.keys(GUITAR_TUNINGS) as TuningId[]).map((tid) => (
                <option key={tid} value={tid} className="bg-[#12151e]">
                  {lang === 'zh'
                    ? GUITAR_TUNINGS[tid].labelZh
                    : GUITAR_TUNINGS[tid].labelEn}
                </option>
              ))}
            </select>
          </div>

          {/* Capo Selector + Open-Key Suggestions */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-white">{t.capoLabel}:</span>
            <select
              value={capo}
              onChange={(e) => onChangeCapo(Number(e.target.value))}
              aria-label={t.capoLabel}
              className="rounded-lg border border-white/[0.08] bg-[#12151e] px-2 py-1 font-mono text-xs text-zinc-200 focus:border-emerald-400/50 focus:outline-none"
            >
              <option value={0}>{t.capoOff} (0)</option>
              {[1, 2, 3, 4, 5, 6, 7].map((c) => (
                <option key={c} value={c}>
                  Capo {c}
                </option>
              ))}
            </select>

            {capo > 0 && (
              <div className="inline-flex rounded-lg border border-emerald-500/35 bg-[#12151e] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCapoPitchMode('shape')}
                  className={`rounded-md px-2 py-0.5 font-medium transition ${
                    capoPitchMode === 'shape'
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t.capoPitchShape}
                </button>
                <button
                  type="button"
                  onClick={() => setCapoPitchMode('sounding')}
                  className={`rounded-md px-2 py-0.5 font-medium transition ${
                    capoPitchMode === 'sounding'
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t.capoPitchSounding}
                </button>
              </div>
            )}

            {capoSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {capoSuggestions.map((s) => (
                  <button
                    key={s.capo}
                    type="button"
                    onClick={() => onChangeCapo(capo === s.capo ? 0 : s.capo)}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[11px] transition ${
                      capo === s.capo
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/[0.08] bg-[#12151e] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                    }`}
                  >
                    C{s.capo}→{s.playedKey}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fretboard Position Toolbars (collapsible on both desktop and narrow Side Panel) */}
      <div className={showCompactTools ? 'block' : 'hidden'}>
      {/* Fretboard Toolbar Row 1: Mobile Display Mode + Type, Labels, Frets, Scale Overlay */}
      <div className="mt-2.5 sm:mt-2 flex flex-wrap items-center gap-2.5 border-t sm:border-t-0 border-white/[0.06] pt-2 sm:pt-0 text-xs">
        <div className="flex sm:hidden items-center gap-1.5">
          <span className="font-medium text-white">{t.displayMode}:</span>
          <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#0b0d12] p-0.5">
            <button
              type="button"
              onClick={() => onChangeViewMode('voicing')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                viewMode === 'voicing'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.voicingMode}
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('allTones')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                viewMode === 'allTones'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.allTonesMode}
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('scale')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                viewMode === 'scale'
                  ? 'bg-violet-500/30 text-violet-100'
                  : 'text-amber-200/85 hover:text-amber-100'
              }`}
            >
              <Sparkles className="h-3 w-3 text-amber-300" />
              {t.scaleMapMode}
              <span className="rounded bg-amber-400/90 px-1 font-mono text-[9px] font-extrabold text-zinc-950">
                PRO
              </span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('reverse')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                viewMode === 'reverse'
                  ? 'bg-cyan-500/25 text-cyan-200'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Search className="h-3 w-3" />
              {t.reverseMode}
            </button>
          </div>
        </div>

        {viewMode === 'voicing' && (
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-white">{t.voicingFilter}:</span>
            <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#0b0d12] p-0.5">
              {(
                [
                  ['all', t.filterAll],
                  ['standard', t.filterStandard],
                  ['drop2', t.filterDrop2],
                  ['drop2Rootless', t.filterDrop2Rootless],
                ] as const
              ).map(([filterId, label]) => (
                <button
                  key={filterId}
                  type="button"
                  onClick={() => onChangeVoicingFilter(filterId)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    voicingFilter === filterId
                      ? filterId === 'drop2' || filterId === 'drop2Rootless'
                        ? 'bg-fuchsia-500/25 text-fuchsia-200'
                        : 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {!isReverseMode && (
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-white">{t.labelMode}:</span>
            <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#0b0d12] p-0.5">
              <button
                type="button"
                onClick={() => onChangeLabelMode('note')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  labelMode === 'note'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t.noteNames}
              </button>
              <button
                type="button"
                onClick={() => onChangeLabelMode('degree')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  labelMode === 'degree'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t.degrees}
              </button>
            </div>
          </div>
        )}

        {/* Mobile-only Tuning Selector (desktop uses the dedicated Tuning / Capo panel) */}
        <div className="flex sm:hidden items-center gap-1.5">
          <span className="font-medium text-white">{t.tuningLabel}:</span>
          <select
            value={tuningId}
            onChange={(e) => onChangeTuning(e.target.value as TuningId)}
            aria-label={t.tuningLabel}
            className="rounded-lg border border-white/[0.08] bg-[#0b0d12] px-2 py-1 text-xs font-medium text-zinc-200 focus:border-amber-400/50 focus:outline-none"
          >
            {(Object.keys(GUITAR_TUNINGS) as TuningId[]).map((tid) => (
              <option key={tid} value={tid} className="bg-[#12151e]">
                {lang === 'zh'
                  ? GUITAR_TUNINGS[tid].labelZh
                  : GUITAR_TUNINGS[tid].labelEn}
              </option>
            ))}
          </select>
        </div>

        {renderFretCountControl()}

        <button
          type="button"
          onClick={onToggleScaleOverlay}
          className={`ml-auto inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium transition ${
            showScaleOverlay
              ? 'border-violet-400/50 bg-violet-500/15 text-violet-200'
              : 'border-white/[0.08] bg-[#0b0d12] text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          {t.scaleOverlay}
        </button>
      </div>

      {/* Fretboard Toolbar Row 2: Position Lock + Capo Controls */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2 text-xs">
        {!isReverseMode ? (
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 font-medium text-white"
            >
              {isLocked ? (
                <Lock className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Unlock className="h-3.5 w-3.5 text-white/70" />
              )}
              {t.positionLock}:
            </span>
            <div className="inline-flex flex-wrap rounded-lg border border-white/[0.08] bg-[#0b0d12] p-0.5">
              {positionPresets.map((p) => {
                const active =
                  p.id === 'free'
                    ? selectedPositionPresets.length === 0
                    : selectedPositionPresets.includes(p.id)
                return (
                  <button
                    key={p.id}
                    type="button"
                    title={
                      p.id === 'free'
                        ? undefined
                        : lang === 'zh'
                          ? '按住 Shift 點擊可多選把位（顯示聯集中的所有指型）'
                          : 'Shift+Click to multi-select fret ranges (union of voicings)'
                    }
                    onClick={(e) =>
                      onChangePositionLock(
                        togglePositionLockPreset(positionLock, p.id, e.shiftKey),
                      )
                    }
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      active
                        ? p.id === 'free'
                          ? 'bg-zinc-800 text-zinc-100'
                          : 'bg-amber-500/20 text-amber-300 shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>

            {viewMode === 'voicing' && (
              <div className="flex items-center gap-1.5 sm:ml-2">
                <span className="font-medium text-white">
                  {t.stringSetLabel}:
                </span>
                <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#0b0d12] p-0.5">
                  {(
                    [
                      ['all', t.stringSetAll],
                      ['4-3-2-1', '4-3-2-1'],
                      ['5-4-3-2', '5-4-3-2'],
                      ['6-5-4-3', '6-5-4-3'],
                    ] as const
                  ).map(([setId, label]) => {
                    const active = stringSetFilter === setId
                    return (
                      <button
                        key={setId}
                        type="button"
                        onClick={() => onChangeStringSet(setId)}
                        className={`rounded-md px-2 py-1 font-mono text-[11px] font-medium transition ${
                          active
                            ? setId === 'all'
                              ? 'bg-zinc-800 text-zinc-100'
                              : 'bg-sky-500/25 text-sky-200 shadow-sm'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <span className="text-xs text-cyan-200/80">{t.reverseHint}</span>
        )}

        {/* Mobile-only Capo Selector (desktop uses the dedicated Tuning / Capo panel) */}
        <div className="flex sm:hidden flex-wrap items-center gap-2">
          <span className="font-medium text-white">
            {t.capoLabel}:
          </span>
          <select
            value={capo}
            onChange={(e) => onChangeCapo(Number(e.target.value))}
            aria-label={t.capoLabel}
            className="rounded-lg border border-white/[0.08] bg-[#0b0d12] px-2 py-1 font-mono text-xs text-zinc-200 focus:border-emerald-400/50 focus:outline-none"
          >
            <option value={0}>{t.capoOff} (0)</option>
            {[1, 2, 3, 4, 5, 6, 7].map((c) => (
              <option key={c} value={c}>
                Capo {c}
              </option>
            ))}
          </select>

          {capo > 0 && (
            <div className="inline-flex rounded-lg border border-emerald-500/35 bg-[#0b0d12] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setCapoPitchMode('shape')}
                className={`rounded-md px-2 py-0.5 font-medium transition ${
                  capoPitchMode === 'shape'
                    ? 'bg-emerald-500/25 text-emerald-200'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t.capoPitchShape}
              </button>
              <button
                type="button"
                onClick={() => setCapoPitchMode('sounding')}
                className={`rounded-md px-2 py-0.5 font-medium transition ${
                  capoPitchMode === 'sounding'
                    ? 'bg-emerald-500/25 text-emerald-200'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t.capoPitchSounding}
              </button>
            </div>
          )}

          {capoSuggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {capoSuggestions.map((s) => (
                <button
                  key={s.capo}
                  type="button"
                  onClick={() => onChangeCapo(capo === s.capo ? 0 : s.capo)}
                  className={`rounded-md border px-2 py-0.5 font-mono text-[11px] transition ${
                    capo === s.capo
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/[0.08] bg-[#0b0d12] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                  }`}
                >
                  C{s.capo}→{s.playedKey}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      </div>

      {/* Multi-note Selection Toolbar (Shift+Click dots to move multiple notes together) */}
      {!isReverseMode &&
        !isScaleMode &&
        effectiveViewMode === 'voicing' &&
        !dragEdit?.moved &&
        selectedVoicingStrings.length > 0 &&
        baseVoicing && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400/35 bg-emerald-950/30 px-3 py-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-emerald-300">
                {lang === 'zh'
                  ? `已選取 ${selectedVoicingStrings.length} 顆音符`
                  : `${selectedVoicingStrings.length} notes selected`}
              </span>
              <span className="text-[11px] text-emerald-200/80">
                {lang === 'zh'
                  ? '直接拖曳任一已選圓點即可一起平移（Shift+點擊增減音符）'
                  : 'Drag any selected dot to move them together (Shift+Click to toggle)'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const allActive = baseVoicing.frets
                    .map((f, idx) => (f !== null ? idx : -1))
                    .filter((idx) => idx >= 0)
                  setSelectedVoicingStrings(allActive)
                }}
                className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-500/25"
              >
                {lang === 'zh' ? '全選指型' : 'Select All'}
              </button>
              <button
                type="button"
                onClick={() => setSelectedVoicingStrings([])}
                className="rounded-md border border-white/[0.12] bg-white/[0.05] px-2 py-0.5 text-[11px] font-medium text-zinc-200 transition hover:border-white/25 hover:text-white"
              >
                {lang === 'zh' ? '取消選取' : 'Clear'}
              </button>
            </div>
          </div>
        )}

      {/* Drag-to-edit live preview / Custom Voicing candidate bar */}
      {!isReverseMode && !isScaleMode && effectiveViewMode === 'voicing' && dragEdit?.moved && previewDragFrets && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-400/45 bg-cyan-950/40 px-3 py-1.5 text-xs text-cyan-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-cyan-300">
              {lang === 'zh' ? '拖曳改音預覽 →' : 'Drag preview →'}
            </span>
            <span className="font-mono font-bold text-white">
              {dragDetectedChords[0]?.symbol ??
                formatCustomChordFallbackLabel(previewDragFrets, tuningId, capo, preferFlats)}
            </span>
            {dragDetectedChords[0]?.romanInKey && (
              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                {dragDetectedChords[0].romanInKey}
              </span>
            )}
            <span className="font-mono text-[11px] text-cyan-200/80">
              ({getCustomFretsNoteNames(previewDragFrets, tuningId, capo, preferFlats).join(' · ')})
            </span>
          </div>
          <span className="text-[11px] text-cyan-200/75">
            {selectedSlotId
              ? lang === 'zh'
                ? '放開即更新此草稿格'
                : 'Release to update slot'
              : lang === 'zh'
                ? '放開後可按「加入進行」存入草稿條'
                : 'Release, then click Add to save to bar'}
          </span>
        </div>
      )}

      {!isReverseMode &&
        !isScaleMode &&
        effectiveViewMode === 'voicing' &&
        !dragEdit?.moved &&
        customVoicing && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-400/30 bg-cyan-950/25 px-3 py-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-cyan-300">
                {lang === 'zh' ? '自訂拖曳指型' : 'Custom Voicing'}
              </span>
              <span className="font-mono text-[11px] text-zinc-400">
                ({getCustomFretsNoteNames(customVoicing.frets, tuningId, capo, preferFlats).join(' · ')})
              </span>
              {dragDetectedChords.length > 0 && onRenameCustomVoicing ? (
                <>
                  <span className="text-zinc-500">·</span>
                  <span className="text-[11px] text-zinc-400">
                    {lang === 'zh' ? '辨識候選：' : 'Matches:'}
                  </span>
                  {dragDetectedChords.slice(0, 4).map((det) => (
                    <button
                      key={det.symbol}
                      type="button"
                      onClick={() =>
                        onRenameCustomVoicing(det.symbol, det.romanInKey ?? undefined)
                      }
                      className={`rounded-md border px-1.5 py-0.5 font-mono text-[11px] transition ${
                        soundingChordSymbol === det.symbol
                          ? 'border-cyan-400/60 bg-cyan-500/20 font-semibold text-cyan-100'
                          : 'border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:border-cyan-400/40 hover:text-cyan-200'
                      }`}
                    >
                      {det.symbol}
                    </button>
                  ))}
                </>
              ) : (
                <span className="text-[11px] text-amber-200/90">
                  {lang === 'zh'
                    ? '（特殊聲部已保留實際音高，試聽與 AI 教練皆可讀取）'
                    : '(Custom voicing preserved for playback & AI Coach)'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const matched = dragDetectedChords.find(
                    (d) => d.symbol === soundingChordSymbol,
                  )
                  onAddChord(
                    soundingChordSymbol,
                    matched?.romanInKey ?? undefined,
                    [...customVoicing.frets],
                  )
                }}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <Plus className="h-3 w-3" />
                {lang === 'zh' ? '加入進行草稿條' : 'Add to Progression'}
              </button>
              {onResetCustomVoicing && (
                <button
                  type="button"
                  onClick={onResetCustomVoicing}
                  className="rounded-md border border-white/[0.12] bg-white/[0.05] px-2 py-0.5 text-[11px] font-medium text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-200"
                >
                  {lang === 'zh' ? '還原預設指型' : 'Reset Voicing'}
                </button>
              )}
            </div>
          </div>
        )}

      {/* Contextual Notices */}
      {isDrop2TriadEmpty && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-fuchsia-500/30 bg-fuchsia-500/10 px-3 py-1.5 text-xs text-fuchsia-200">
          <span>{t.drop2NeedsSeventh}</span>
          <button
            type="button"
            onClick={onSwitchToSevenths}
            className="rounded-md bg-fuchsia-500/25 px-2.5 py-1 font-semibold text-fuchsia-100 transition hover:bg-fuchsia-500/40"
          >
            {t.switchToSevenths}
          </button>
        </div>
      )}

      {!isReverseMode && !isDrop2TriadEmpty && viewMode === 'voicing' && !activeVoicing && (
        <div className="mt-2.5 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
          {t.noVoicingFallback}
        </div>
      )}

      {effectiveViewMode === 'voicing' &&
        isLocked &&
        activeVoicing &&
        !hasExactMatchInPosition && (
          <div className="mt-2.5 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200/90">
            {t.nearestPositionHint}
          </div>
        )}

      {/* Always-visible Color Legend Strip (above fretboard so sticky ProgressionBar never covers it) */}
      {!isReverseMode && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-300">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {isScaleMode ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  {t.rootNote}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-violet-500" />
                  {t.scaleTone}
                </span>
                {scaleMap.def.characteristicSemitones.length > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                    {t.scaleCharacteristic}
                  </span>
                )}
                {highlightChordInScale && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full border-2 border-emerald-400" />
                    {t.scaleChordSafe}
                  </span>
                )}
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  {t.rootNote}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                  {t.chordTone}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-fuchsia-500" />
                  Drop 2
                </span>
                {hasAnyOutsideNote && (
                  <span className="inline-flex items-center gap-1.5 text-rose-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500 ring-1 ring-rose-300 ring-offset-1 ring-offset-[#12151e]" />
                    {t.outsideTension}
                  </span>
                )}
                {showScaleOverlay && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full border border-violet-400/70 bg-[#1e1b2e]" />
                    {t.scaleTone}
                  </span>
                )}
              </>
            )}
          </div>
          <span className="hidden md:inline text-[10.5px] text-zinc-500">
            {isScaleMode
              ? `${scaleRoot} ${lang === 'zh' ? scaleMap.def.labelZh : scaleMap.def.labelEn} — ${lang === 'zh' ? scaleMap.def.vibeZh : scaleMap.def.vibeEn}`
              : t.clickFretHint}
          </span>
        </div>
      )}

      {/* Compact Vertical 5-Fret Chord Box on narrow screens (< 540px, ideal for Chrome Side Panel) */}
      {effectiveViewMode === 'voicing' && activeVoicing && (
        <div className="mt-2 sm:hidden">
          <VerticalChordBox
            voicing={activeVoicing}
            tuningMidi={tuning.midi}
            tuningNames={tuning.names}
            chordNotes={shapeChordNotes}
            chordChromas={shapeChordChromas}
            chordDegreeLabels={shapeChordDegreeLabels}
            soundingScaleChromas={soundingScaleChromas}
            capo={capo}
            capoPitchMode={capoPitchMode}
            preferFlats={preferFlats}
            labelMode={labelMode}
            onPlayNote={onPlayNote}
          />
        </div>
      )}

      {/* Full Horizontal Interactive SVG Fretboard (always shown on >= sm, and on narrow screens when in All Tones or Reverse mode) */}
      <div
        className={`mt-2 overflow-x-auto ${
          effectiveViewMode === 'voicing' && activeVoicing ? 'hidden sm:block' : 'block'
        }`}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className={`w-full max-h-[210px] min-w-[580px] select-none ${
            isReverseMode
              ? ''
              : dragEdit
                ? 'touch-none cursor-grabbing'
                : 'touch-none'
          }`}
          style={{ touchAction: isReverseMode ? 'auto' : 'none' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => setHoveredCell(null)}
          role="img"
          aria-label="Interactive Guitar Fretboard"
        >
          <defs>
            <linearGradient id="fretboardWood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1b1921" />
              <stop offset="50%" stopColor="#15141b" />
              <stop offset="100%" stopColor="#100f15" />
            </linearGradient>
          </defs>

          <rect
            x={leftPad}
            y={topPad - 12}
            width={boardWidth}
            height={height - topPad - bottomPad + 24}
            rx={6}
            fill="url(#fretboardWood)"
            stroke={isReverseMode ? 'rgba(34,211,238,0.35)' : 'rgba(255,255,255,0.08)'}
            strokeWidth={1}
          />

          {/* Dimmed out-of-range regions & highlight bracket when Position Lock is active */}
          {isLocked && (
            <g>
              {dimRegions.map((dim, idx) => (
                <rect
                  key={`dim-${idx}`}
                  x={dim.x}
                  y={topPad - 12}
                  width={dim.width}
                  height={height - topPad - bottomPad + 24}
                  fill="rgba(7, 9, 14, 0.56)"
                />
              ))}
              {lockRegions.map((region, idx) => (
                <rect
                  key={`lock-${idx}`}
                  x={region.startX}
                  y={topPad - 12}
                  width={Math.max(0, region.endX - region.startX)}
                  height={height - topPad - bottomPad + 24}
                  fill="rgba(245, 158, 11, 0.04)"
                  stroke="rgba(245, 158, 11, 0.45)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  rx={4}
                />
              ))}
            </g>
          )}

          {/* Nut / Capo bar */}
          <rect
            x={leftPad - nutWidth / 2}
            y={topPad - 12}
            width={nutWidth}
            height={height - topPad - bottomPad + 24}
            rx={2}
            fill={capo > 0 ? '#10b981' : '#d4d4d8'}
          />
          {capo > 0 && (
            <text
              x={leftPad}
              y={topPad - 15}
              textAnchor="middle"
              className="fill-emerald-300 font-mono text-[9px] font-bold"
            >
              CAPO {capo}
            </text>
          )}

          {/* Fret wires & numbers */}
          {Array.from({ length: totalFrets }, (_, i) => i + 1).map((fret) => {
            const x = getFretX(fret)
            const centerX = getDotX(fret)
            const midY = topPad + stringSpacing * 2.5
            const isFretInLock = isLocked && isFretInLockedRanges(fret)
            return (
              <g key={`fret-${fret}`}>
                <line
                  x1={x}
                  y1={topPad - 12}
                  x2={x}
                  y2={height - bottomPad + 12}
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth={fret === 12 || fret === 24 ? 2.2 : 1.3}
                />
                {INLAY_FRETS.has(fret) && fret !== 12 && fret !== 24 && (
                  <circle cx={centerX} cy={midY} r={4} fill="rgba(255,255,255,0.09)" />
                )}
                {fret === 12 && (
                  <>
                    <circle
                      cx={centerX}
                      cy={topPad + stringSpacing * 1.5}
                      r={4}
                      fill="rgba(255,255,255,0.12)"
                    />
                    <circle
                      cx={centerX}
                      cy={topPad + stringSpacing * 3.5}
                      r={4}
                      fill="rgba(255,255,255,0.12)"
                    />
                  </>
                )}
                {fret === 24 && (
                  <>
                    <circle
                      cx={centerX}
                      cy={topPad + stringSpacing * 1.5}
                      r={4}
                      fill="rgba(255,255,255,0.12)"
                    />
                    <circle
                      cx={centerX}
                      cy={topPad + stringSpacing * 3.5}
                      r={4}
                      fill="rgba(255,255,255,0.12)"
                    />
                  </>
                )}
                <text
                  x={centerX}
                  y={height - 6}
                  textAnchor="middle"
                  className={`font-mono text-[10px] ${
                    isFretInLock ? 'fill-amber-300 font-semibold' : 'fill-zinc-500'
                  }`}
                >
                  {fret}
                </text>
              </g>
            )
          })}

          <text
            x={leftPad - 18}
            y={height - 6}
            textAnchor="middle"
            className={`font-mono text-[10px] ${
              isLocked && isFretInLockedRanges(0)
                ? 'fill-amber-300 font-semibold'
                : 'fill-zinc-500'
            }`}
          >
            0
          </text>

          {/* Strings (6 low to 1 high) */}
          {tuning.names.map((name, stringIdx) => {
            const y = getStringY(stringIdx)
            const thickness = 2.4 - stringIdx * 0.28
            const isMuted = isReverseMode
              ? reverseFrets[stringIdx] === null
              : effectiveViewMode === 'voicing' &&
                activeVoicing !== null &&
                activeVoicing.frets[stringIdx] === null

            return (
              <g key={`string-${stringIdx}`}>
                <line
                  x1={leftPad}
                  y1={y}
                  x2={width - rightPad}
                  y2={y}
                  stroke={
                    isMuted
                      ? 'rgba(255,255,255,0.14)'
                      : 'rgba(228,228,231,0.34)'
                  }
                  strokeWidth={thickness}
                />
                <text
                  x={16}
                  y={y + 3.5}
                  textAnchor="middle"
                  className={`font-mono text-[11px] font-semibold ${
                    capo > 0 && capoPitchMode === 'sounding'
                      ? 'fill-emerald-300'
                      : 'fill-zinc-400'
                  }`}
                >
                  {capo > 0 && capoPitchMode === 'sounding'
                    ? spellMidiNote(tuning.midi[stringIdx] + capo, [], preferFlats)
                    : name}
                </text>
                {!isReverseMode && isMuted && (
                  <text
                    x={leftPad - 18}
                    y={y + 4}
                    textAnchor="middle"
                    className="fill-rose-400/80 font-mono text-xs font-bold"
                  >
                    ×
                  </text>
                )}
              </g>
            )
          })}

          {/* Barre indicator in Voicing Mode */}
          {!isReverseMode &&
            effectiveViewMode === 'voicing' &&
            activeVoicing &&
            activeVoicing.barres.map((barreFret) => {
              const stringsOnBarre = activeVoicing.frets
                .map((f, idx) => (f === barreFret ? idx : -1))
                .filter((idx) => idx !== -1)
              if (stringsOnBarre.length < 2) return null
              const minStr = Math.min(...stringsOnBarre)
              const maxStr = Math.max(...stringsOnBarre)
              const yTop = getStringY(maxStr)
              const yBottom = getStringY(minStr)
              const cx = getDotX(barreFret)
              return (
                <rect
                  key={`barre-${barreFret}`}
                  x={cx - 9}
                  y={yTop - 9}
                  width={18}
                  height={yBottom - yTop + 18}
                  rx={9}
                  fill="rgba(56, 189, 248, 0.18)"
                  stroke="rgba(56, 189, 248, 0.45)"
                  strokeWidth={1.4}
                />
              )
            })}

          {/* Interactive Fret Cells + Note Dots */}
          {tuning.midi.map((openMidi, stringIdx) => {
            const y = getStringY(stringIdx)
            return Array.from({ length: totalFrets + 1 }, (_, fret) => {
              const shapeMidi = openMidi + fret
              const chroma = ((shapeMidi % 12) + 12) % 12
              const cx = getDotX(fret)

              const isReverseHit = isReverseMode && reverseFrets[stringIdx] === fret

              const scaleDegree = isScaleMode
                ? scaleMap.shapeChromaToDegree.get(chroma)
                : undefined
              const isScaleMapHit = isScaleMode && scaleDegree !== undefined
              const isScaleMapRoot =
                isScaleMapHit && chroma === scaleMap.shapeRootChroma
              const isScaleCharacteristic =
                isScaleMapHit && scaleMap.characteristicShapeChromas.has(chroma)

              const isVoicingHit =
                !isReverseMode &&
                !isScaleMode &&
                effectiveViewMode === 'voicing' &&
                activeVoicing !== null &&
                activeVoicing.frets[stringIdx] === fret

              const isMutedGhostHit =
                !isReverseMode &&
                !isScaleMode &&
                effectiveViewMode === 'voicing' &&
                canDragEditVoicing &&
                !isVoicingHit &&
                mutedGhostFrets[stringIdx] === fret

              const inRange = !isLocked || isFretInLockedRanges(fret)
              const isChordTone = shapeChordChromas.includes(chroma)
              const isAllTonesHit =
                !isReverseMode &&
                !isScaleMode &&
                effectiveViewMode === 'allTones' &&
                isChordTone &&
                inRange

              const isScaleChordSafe =
                isScaleMapHit && highlightChordInScale && isChordTone

              const isHighlighted =
                isReverseHit || isScaleMapHit || isVoicingHit || isAllTonesHit
              const isRoot = isScaleMode
                ? isScaleMapRoot
                : !isReverseMode && chroma === rootChroma
              const isOutsideTension =
                !isReverseMode &&
                !isScaleMode &&
                isHighlighted &&
                isOutsideTensionChroma(chroma)
              const isScaleTone =
                !isScaleMode &&
                showScaleOverlay &&
                !isHighlighted &&
                shapeScaleChromas.includes(chroma)

              const displayMidi =
                capo > 0 && capoPitchMode === 'sounding'
                  ? shapeMidi + capo
                  : shapeMidi
              const noteName = spellMidiNote(
                displayMidi,
                isScaleMode
                  ? scaleMap.soundingNotes
                  : capo > 0 && capoPitchMode === 'sounding'
                    ? []
                    : preferredSpellingNotes,
                preferFlats,
              )
              const degreeLabel = isScaleMode
                ? (scaleDegree ?? '')
                : getDegreeForChroma(chroma)
              const displayLabel =
                !isReverseMode && labelMode === 'degree' && degreeLabel
                  ? degreeLabel
                  : noteName
              const isPulsing = pulsingKey === `${stringIdx}-${fret}`
              const isPointerActive = activeFretKeys.has(`${stringIdx}-${fret}`)

              const hitX = fret === 0 ? leftPad - 32 : getFretX(fret - 1) + 2
              const hitW = fret === 0 ? 28 : fretWidth - 4

              const dotFill = isReverseHit
                ? fret === 0
                  ? '#0b0d12'
                  : '#22d3ee'
                : isScaleMapHit
                  ? fret === 0
                    ? '#0b0d12'
                    : isScaleMapRoot
                      ? '#f59e0b'
                      : isScaleCharacteristic
                        ? '#f43f5e'
                        : '#8b5cf6'
                  : fret === 0
                    ? '#0b0d12'
                    : isOutsideTension
                      ? '#f43f5e'
                      : isRoot
                        ? '#f59e0b'
                        : activeVoicing?.type === 'drop2' &&
                            effectiveViewMode === 'voicing'
                          ? '#d946ef'
                          : '#0ea5e9'

              const dotStroke = isReverseHit
                ? '#67e8f9'
                : isScaleMapHit
                  ? isScaleMapRoot
                    ? '#fcd34d'
                    : isScaleCharacteristic
                      ? '#fda4af'
                      : '#c4b5fd'
                  : isOutsideTension
                    ? '#fda4af'
                    : isRoot
                      ? '#fcd34d'
                      : activeVoicing?.type === 'drop2' &&
                          effectiveViewMode === 'voicing'
                        ? '#f0abfc'
                        : '#7dd3fc'

              const dotOpacity = isScaleMapHit && isLocked && !inRange ? 0.22 : 1

              return (
                <g
                  key={`cell-${stringIdx}-${fret}`}
                  onClick={isReverseMode ? () => handleFretClick(stringIdx, fret, shapeMidi) : undefined}
                  className="cursor-pointer group"
                >
                  <rect
                    x={hitX}
                    y={y - stringSpacing / 2}
                    width={hitW}
                    height={stringSpacing}
                    fill="transparent"
                  />

                  {!isHighlighted && !isScaleTone && !isMutedGhostHit && (
                    <g className="pointer-events-none opacity-0 transition group-hover:opacity-100">
                      <circle
                        cx={cx}
                        cy={y}
                        r={10}
                        fill={
                          isReverseMode
                            ? 'rgba(34, 211, 238, 0.22)'
                            : 'rgba(255, 255, 255, 0.14)'
                        }
                        stroke={
                          isReverseMode
                            ? 'rgba(34, 211, 238, 0.55)'
                            : 'rgba(255, 255, 255, 0.35)'
                        }
                        strokeWidth={1.1}
                      />
                      <text
                        x={cx}
                        y={y + 3.2}
                        textAnchor="middle"
                        className="fill-zinc-100 font-mono text-[9px] font-semibold"
                      >
                        {noteName}
                      </text>
                    </g>
                  )}

                  {isScaleTone && (
                    <g opacity={inRange ? 0.85 : 0.25}>
                      <circle
                        cx={cx}
                        cy={y}
                        r={9}
                        fill="#1e1b2e"
                        stroke="rgba(167, 139, 250, 0.45)"
                        strokeWidth={1.1}
                      />
                      <text
                        x={cx}
                        y={y + 3}
                        textAnchor="middle"
                        className="fill-violet-300/80 font-mono text-[8.5px] font-medium"
                      >
                        {noteName}
                      </text>
                    </g>
                  )}

                  {isMutedGhostHit && (
                    <g opacity={0.34} className="cursor-pointer">
                      <circle
                        cx={cx}
                        cy={y}
                        r={11}
                        fill="#181b24"
                        stroke="rgba(255,255,255,0.4)"
                        strokeWidth={1.4}
                        strokeDasharray="3 2"
                      />
                      <text
                        x={cx}
                        y={y + 3.5}
                        textAnchor="middle"
                        className="fill-zinc-400 font-mono text-[10px] font-bold"
                      >
                        {displayLabel}
                      </text>
                    </g>
                  )}

                  {dragEdit?.moved &&
                    dragEdit.movingStrings.includes(stringIdx) &&
                    dragEdit.baseFrets[stringIdx] === fret && (
                      <circle
                        cx={cx}
                        cy={y}
                        r={10}
                        fill="rgba(34, 211, 238, 0.08)"
                        stroke="rgba(34, 211, 238, 0.55)"
                        strokeWidth={1.5}
                        strokeDasharray="3 2"
                        className="pointer-events-none"
                      />
                    )}

                  {isHighlighted && (
                    <g
                      className={
                        canDragEditVoicing &&
                        effectiveViewMode === 'voicing' &&
                        isVoicingHit
                          ? dragEdit
                            ? 'cursor-grabbing'
                            : 'cursor-grab'
                          : undefined
                      }
                      opacity={dotOpacity}
                    >
                      {!dragEdit &&
                        effectiveViewMode === 'voicing' &&
                        isVoicingHit &&
                        selectedVoicingStrings.includes(stringIdx) && (
                          <circle
                            cx={cx}
                            cy={y}
                            r={15}
                            fill="rgba(52, 211, 153, 0.14)"
                            stroke="#34d399"
                            strokeWidth={2.1}
                          />
                        )}
                      {dragEdit &&
                        previewDragResult?.movedTargets.some(
                          (t) => t.stringIdx === stringIdx && t.fret === fret,
                        ) && (
                          <circle
                            cx={cx}
                            cy={y}
                            r={15}
                            fill="none"
                            stroke="#22d3ee"
                            strokeWidth={2.2}
                          />
                        )}
                      {isScaleChordSafe && (
                        <circle
                          cx={cx}
                          cy={y}
                          r={14.5}
                          fill="none"
                          stroke="#34d399"
                          strokeWidth={1.8}
                        />
                      )}
                      {isOutsideTension && (
                        <circle
                          cx={cx}
                          cy={y}
                          r={14}
                          fill="none"
                          stroke="#fb7185"
                          strokeWidth={1.4}
                          strokeDasharray="3 2"
                        />
                      )}
                      {isPulsing && (
                        <circle
                          cx={cx}
                          cy={y}
                          r={16}
                          fill="none"
                          stroke={isRoot ? '#fbbf24' : '#38bdf8'}
                          strokeWidth={2}
                          opacity={0.7}
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={y}
                        r={11}
                        fill={dotFill}
                        stroke={dotStroke}
                        strokeWidth={fret === 0 ? 2 : 1.4}
                      />
                      <text
                        x={cx}
                        y={y + 3.5}
                        textAnchor="middle"
                        className={`font-mono text-[10px] font-bold ${
                          fret === 0
                            ? isReverseHit
                              ? 'fill-cyan-300'
                              : isOutsideTension || isScaleCharacteristic
                                ? 'fill-rose-300'
                                : isRoot
                                  ? 'fill-amber-300'
                                  : isScaleMapHit
                                    ? 'fill-violet-300'
                                    : 'fill-sky-300'
                            : isScaleMapHit && !isRoot
                              ? 'fill-zinc-50'
                              : 'fill-zinc-950'
                        }`}
                      >
                        {displayLabel}
                      </text>
                    </g>
                  )}

                  {isPulsing && !isHighlighted && (
                    <g>
                      <circle
                        cx={cx}
                        cy={y}
                        r={11}
                        fill="rgba(255,255,255,0.18)"
                        stroke="rgba(255,255,255,0.6)"
                        strokeWidth={1.4}
                      />
                      <text
                        x={cx}
                        y={y + 3.5}
                        textAnchor="middle"
                        className="fill-zinc-100 font-mono text-[9.5px] font-semibold"
                      >
                        {Note.fromMidi(displayMidi).replace(/\d+$/, '')}
                      </text>
                    </g>
                  )}

                  {isPointerActive && (
                    <circle
                      cx={cx}
                      cy={y}
                      r={16}
                      fill="rgba(251, 191, 36, 0.14)"
                      stroke="#fbbf24"
                      strokeWidth={2}
                      className="pointer-events-none"
                    />
                  )}
                </g>
              )
            })
          })}

          {/* Top-layer floating pitch preview pill on hover or drag-edit */}
          {(() => {
            const previewCell = dragEdit
              ? {
                  stringIdx: dragEdit.targetStringIdx,
                  fret: dragEdit.targetFret,
                }
              : hoveredCell
            if (!previewCell) return null
            const previewKey = `${previewCell.stringIdx}-${previewCell.fret}`
            if (!dragEdit && activeFretKeys.has(previewKey)) return null
            const y = getStringY(previewCell.stringIdx)
            const cx = getDotX(previewCell.fret)
            const shapeMidi = tuning.midi[previewCell.stringIdx] + previewCell.fret
            const displayMidi =
              capo > 0 && capoPitchMode === 'sounding' ? shapeMidi + capo : shapeMidi
            const previewNoteLabel = spellMidiNote(
              displayMidi,
              isScaleMode
                ? scaleMap.soundingNotes
                : capo > 0 && capoPitchMode === 'sounding'
                  ? []
                  : preferredSpellingNotes,
              preferFlats,
            )
            const octave = Math.floor(displayMidi / 12) - 1
            const pillText = `${previewNoteLabel}${octave}`
            const pillW = 44
            const pillH = 19
            const pillX = Math.max(4, Math.min(width - pillW - 4, cx - pillW / 2))
            const pillY = y < 40 ? y + 14 : y - 32
            return (
              <g className="pointer-events-none">
                <rect
                  x={pillX}
                  y={pillY}
                  width={pillW}
                  height={pillH}
                  rx={6}
                  fill="#0b0f19"
                  stroke={dragEdit ? '#22d3ee' : 'rgba(148, 163, 184, 0.7)'}
                  strokeWidth={1.3}
                />
                <text
                  x={pillX + pillW / 2}
                  y={pillY + 13}
                  textAnchor="middle"
                  className={`font-mono text-[10.5px] font-bold ${
                    dragEdit ? 'fill-cyan-200' : 'fill-zinc-100'
                  }`}
                >
                  {pillText}
                </text>
              </g>
            )
          })()}

          {/* Top-layer floating note pills directly above every currently pressed/sliding fret */}
          {[...activeFretKeys].map((key) => {
            const [sStr, fStr] = key.split('-')
            const stringIdx = Number(sStr)
            const fret = Number(fStr)
            if (!Number.isFinite(stringIdx) || !Number.isFinite(fret)) return null
            const y = getStringY(stringIdx)
            const cx = getDotX(fret)
            const shapeMidi = tuning.midi[stringIdx] + fret
            const displayMidi =
              capo > 0 && capoPitchMode === 'sounding' ? shapeMidi + capo : shapeMidi
            const activeNoteLabel = spellMidiNote(
              displayMidi,
              isScaleMode
                ? scaleMap.soundingNotes
                : capo > 0 && capoPitchMode === 'sounding'
                  ? []
                  : preferredSpellingNotes,
              preferFlats,
            )
            const octave = Math.floor(displayMidi / 12) - 1
            const pillText = `${activeNoteLabel}${octave}`
            return (
              <g key={`active-pill-${key}`} className="pointer-events-none">
                <rect
                  x={cx - 21}
                  y={y - 32}
                  width={42}
                  height={19}
                  rx={6}
                  fill="#0b0f19"
                  stroke="#fbbf24"
                  strokeWidth={1.4}
                />
                <text
                  x={cx}
                  y={y - 19}
                  textAnchor="middle"
                  className="fill-amber-200 font-mono text-[10.5px] font-bold"
                >
                  {pillText}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {/* Footer Hint */}
      {isReverseMode && (
        <div className="mt-2 text-[11px] text-zinc-400">{t.reverseHint}</div>
      )}
    </section>
  )
}
