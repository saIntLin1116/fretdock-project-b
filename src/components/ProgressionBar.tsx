import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Download,
  FolderOpen,
  GripVertical,
  Music2,
  Play,
  Redo2,
  Repeat,
  Share2,
  Sparkles,
  Square,
  Timer,
  Printer,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { TRANSLATIONS, type Lang } from '../i18n'
import { Tooltip } from './Tooltip'
import {
  DND_CHORD_MIME,
  DND_SLOT_MIME,
  getChordDragData,
  getSlotDragIndex,
  setSlotDragData,
  type DragChordItem,
} from '../lib/dnd'
import type {
  PositionLockPreset,
  StringSetFilter,
  VoicingFilter,
} from '../lib/voicings'
import {
  detectKeyFromChords,
  type Mode,
  type RootKey,
  type TuningId,
} from '../lib/musicTheory'
import {
  formatChordsTextCase,
  parseChordSheetText,
  sanitizeChordSheetChars,
} from '../lib/chordSheetParser'
import { PROGRESSION_PRESETS } from '../lib/presets'
import {
  getBeatOptionsForTimeSig,
  RHYTHM_PATTERNS,
  type MetronomeAccent,
  type RhythmId,
  type TimeSignature,
} from '../lib/rhythms'
import type { BassStyle, DrumStyle } from '../lib/backingTrack'
import type { VoiceLeadingResult } from '../lib/voiceLeading'

export interface ProgressionSlot {
  id: string
  symbol: string
  roman?: string
  /** Duration in beats (e.g. 1, 2, 3, 4, 6, 8, 12). Defaults to 2. */
  beats?: number
  /** Per-slot voicing type filter */
  voicingFilter?: VoicingFilter
  /** Per-slot voicing index */
  voicingIndex?: number
  /** Per-slot independent fret position lock */
  positionLock?: PositionLockPreset
  /** Per-slot four-string set filter */
  stringSetFilter?: StringSetFilter
  /** Optional song section label (e.g. 主歌, 導歌, 副歌, 結尾, Verse, Chorus) */
  section?: string
  /** Optional custom 6-string frets created by dragging notes on the fretboard (string 6..1, null = muted) */
  customFrets?: (number | null)[]
}

export type SectionId = 'A' | 'B'

export interface SavedDraft {
  id: string
  name: string
  rootKey: RootKey
  mode: Mode
  bpm: number
  timeSignature?: TimeSignature
  metronomeAccent?: MetronomeAccent
  rhythmId: RhythmId
  capo: number
  tuningId: TuningId
  slots: ProgressionSlot[]
  /** Optional Section B slots (v1.1+) */
  slotsB?: ProgressionSlot[]
  updatedAt: number
}

interface DropIndicator {
  index: number
  edge: 'before' | 'after'
}

interface ProgressionBarProps {
  lang: Lang
  activeSection: SectionId
  sectionACount: number
  sectionBCount: number
  playChainAB: boolean
  stepRecActive: boolean
  loopSelectionActive: boolean
  slots: ProgressionSlot[]
  savedDrafts: SavedDraft[]
  selectedSlotIds: string[]
  playingIndex: number | null
  isPlaying: boolean
  mutePlayback: boolean
  onToggleMutePlayback: () => void
  bpm: number
  timeSignature: TimeSignature
  rhythmId: RhythmId
  drumStyle: DrumStyle
  bassStyle: BassStyle
  metronomeEnabled: boolean
  metronomeAccent: MetronomeAccent
  sustainScale: number
  kbFocused?: boolean
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onChangeSection: (sec: SectionId) => void
  onTogglePlayChainAB: () => void
  onToggleStepRec: () => void
  onToggleLoopSelection: () => void
  onToggleMetronome: () => void
  onChangeMetronomeAccent: (accent: MetronomeAccent) => void
  onChangeTimeSignature: (ts: TimeSignature) => void
  onChangeDrumStyle: (style: DrumStyle) => void
  onChangeBassStyle: (style: BassStyle) => void
  onChangeSustainScale: (scale: number) => void
  onTogglePlay: () => void
  onChangeBpm: (bpm: number) => void
  onChangeRhythm: (rhythm: RhythmId) => void
  onSelectSlot: (
    slot: ProgressionSlot,
    index: number,
    modifiers: { shiftKey: boolean; metaOrCtrlKey: boolean },
  ) => void
  onDeselectSlot: () => void
  onUpdateSlot: (id: string, patch: Partial<ProgressionSlot>) => void
  onBatchUpdateSlots: (ids: string[], patch: Partial<ProgressionSlot>) => void
  onStepSlotVoicing: (slot: ProgressionSlot, delta: number) => void
  onMoveSlot: (id: string, delta: -1 | 1) => void
  onRemoveSlot: (id: string) => void
  onClear: () => void
  onLoadPreset: (presetId: string) => void
  onSaveDraft: (name: string) => void
  onLoadDraft: (draft: SavedDraft) => void
  onDeleteDraft: (id: string) => void
  onCopyChordSheet: () => void
  onExportMidi: () => void
  onAutoVoiceLead: () => Pick<VoiceLeadingResult, 'beforeAverageFretMovement' | 'afterAverageFretMovement'>
  onShare: () => Promise<void>
  onPrintChordSheet: () => void
  onDropChord: (
    symbol: string,
    roman?: string,
    insertAtIndex?: number,
    customFrets?: (number | null)[],
  ) => void
  onDropChordsBatch?: (items: DragChordItem[], insertAtIndex?: number) => void
  onPasteChordSheet?: (
    items: { symbol: string; beats: number; section?: string }[],
    mode: 'replace' | 'append',
  ) => void
  onSelectSectionSlots?: (slotIds: string[]) => void
  onLoopSectionSlots?: (slotIds: string[]) => void
  onReorderSlots: (fromIndex: number, insertAtIndex: number) => void
  onOpenAiCoach?: () => void
}

const TIME_SIGNATURES: readonly TimeSignature[] = ['4/4', '3/4', '6/8'] as const

export function ProgressionBar({
  lang,
  activeSection,
  sectionACount,
  sectionBCount,
  playChainAB,
  stepRecActive,
  loopSelectionActive,
  slots,
  savedDrafts,
  selectedSlotIds,
  playingIndex,
  isPlaying,
  mutePlayback,
  onToggleMutePlayback,
  bpm,
  timeSignature,
  rhythmId,
  drumStyle,
  bassStyle,
  metronomeEnabled,
  metronomeAccent,
  sustainScale,
  kbFocused = false,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onChangeSection,
  onTogglePlayChainAB,
  onToggleStepRec,
  onToggleLoopSelection,
  onToggleMetronome,
  onChangeMetronomeAccent,
  onChangeTimeSignature,
  onChangeDrumStyle,
  onChangeBassStyle,
  onChangeSustainScale,
  onTogglePlay,
  onChangeBpm,
  onChangeRhythm,
  onSelectSlot,
  onDeselectSlot,
  onUpdateSlot,
  onBatchUpdateSlots,
  onStepSlotVoicing,
  onMoveSlot,
  onRemoveSlot,
  onClear,
  onLoadPreset,
  onSaveDraft,
  onLoadDraft,
  onDeleteDraft,
  onCopyChordSheet,
  onExportMidi,
  onAutoVoiceLead,
  onShare,
  onPrintChordSheet,
  onDropChord,
  onDropChordsBatch,
  onPasteChordSheet,
  onSelectSectionSlots,
  onLoopSectionSlots,
  onReorderSlots,
  onOpenAiCoach,
}: ProgressionBarProps) {
  const t = TRANSLATIONS[lang]
  const [isBarDragOver, setIsBarDragOver] = useState(false)
  const [dropIndicator, setDropIndicator] = useState<DropIndicator | null>(null)
  const [draggingSlotIdx, setDraggingSlotIdx] = useState<number | null>(null)
  const [showSaveInput, setShowSaveInput] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [showDraftsMenu, setShowDraftsMenu] = useState(false)
  const [copied, setCopied] = useState(false)
  const [shareCopied, setShareCopied] = useState(false)
  const [shareFailed, setShareFailed] = useState(false)
  const [voiceLeadFeedback, setVoiceLeadFeedback] = useState('')
  const [openToolbarGroup, setOpenToolbarGroup] = useState<
    'edit' | 'tone' | 'save' | 'paste' | null
  >(null)
  const [pasteSheetText, setPasteSheetText] = useState('')
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({})

  const parsedPasteChords = useMemo(
    () =>
      parseChordSheetText(
        pasteSheetText,
        timeSignature === '3/4' ? 3 : 4,
      ),
    [pasteSheetText, timeSignature],
  )

  const parsedPasteKey = useMemo(
    () => detectKeyFromChords(parsedPasteChords.map((c) => c.symbol)),
    [parsedPasteChords],
  )

  const sectionedSlotGroups = useMemo(() => {
    const indexed = slots.map((slot, idx) => ({ slot, idx }))
    const hasAnySection = indexed.some(({ slot }) => Boolean(slot.section))
    if (!hasAnySection) {
      return [{ key: 'all', label: undefined as string | undefined, items: indexed }]
    }
    const groups: {
      key: string
      label: string
      items: { slot: ProgressionSlot; idx: number }[]
    }[] = []
    for (const entry of indexed) {
      const label =
        entry.slot.section ?? (lang === 'zh' ? '主歌 / 前段' : 'Section 1')
      const prev = groups[groups.length - 1]
      if (prev && prev.label === label) {
        prev.items.push(entry)
      } else {
        groups.push({ key: `${label}-${groups.length}`, label, items: [entry] })
      }
    }
    return groups
  }, [slots, lang])

  const handleBarDragOver = (e: React.DragEvent) => {
    const types = Array.from(e.dataTransfer.types)
    if (types.includes(DND_CHORD_MIME) || types.includes(DND_SLOT_MIME)) {
      e.preventDefault()
      e.dataTransfer.dropEffect = types.includes(DND_SLOT_MIME) ? 'move' : 'copy'
      setIsBarDragOver(true)
    }
  }

  const handleBarDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsBarDragOver(false)
      setDropIndicator(null)
    }
  }

  const handleBarDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsBarDragOver(false)
    setDropIndicator(null)
    setDraggingSlotIdx(null)

    const chord = getChordDragData(e)
    if (chord) {
      if (chord.batch && chord.batch.length > 0 && onDropChordsBatch) {
        onDropChordsBatch(chord.batch)
      } else if (chord.beats !== undefined && onDropChordsBatch) {
        onDropChordsBatch([
          {
            symbol: chord.symbol,
            roman: chord.roman,
            beats: chord.beats,
            customFrets: chord.customFrets,
          },
        ])
      } else {
        onDropChord(chord.symbol, chord.roman, undefined, chord.customFrets)
      }
      return
    }
    const fromIdx = getSlotDragIndex(e)
    if (fromIdx !== null && slots.length > 1) {
      onReorderSlots(fromIdx, slots.length)
    }
  }

  const handleSlotDragOver = (e: React.DragEvent, idx: number) => {
    const types = Array.from(e.dataTransfer.types)
    if (types.includes(DND_CHORD_MIME) || types.includes(DND_SLOT_MIME)) {
      e.preventDefault()
      e.stopPropagation()
      e.dataTransfer.dropEffect = types.includes(DND_SLOT_MIME) ? 'move' : 'copy'

      const rect = e.currentTarget.getBoundingClientRect()
      const edge: 'before' | 'after' =
        e.clientX < rect.left + rect.width / 2 ? 'before' : 'after'

      setIsBarDragOver(true)
      setDropIndicator({ index: idx, edge })
    }
  }

  const handleSlotDrop = (e: React.DragEvent, idx: number) => {
    e.preventDefault()
    e.stopPropagation()

    const rect = e.currentTarget.getBoundingClientRect()
    const edge: 'before' | 'after' =
      e.clientX < rect.left + rect.width / 2 ? 'before' : 'after'
    const insertAt = edge === 'before' ? idx : idx + 1

    setIsBarDragOver(false)
    setDropIndicator(null)
    setDraggingSlotIdx(null)

    const chord = getChordDragData(e)
    if (chord) {
      if (chord.batch && chord.batch.length > 0 && onDropChordsBatch) {
        onDropChordsBatch(chord.batch, insertAt)
      } else if (chord.beats !== undefined && onDropChordsBatch) {
        onDropChordsBatch(
          [
            {
              symbol: chord.symbol,
              roman: chord.roman,
              beats: chord.beats,
              customFrets: chord.customFrets,
            },
          ],
          insertAt,
        )
      } else {
        onDropChord(chord.symbol, chord.roman, insertAt, chord.customFrets)
      }
      return
    }

    const fromIdx = getSlotDragIndex(e)
    if (fromIdx !== null) {
      onReorderSlots(fromIdx, insertAt)
    }
  }

  const beatOptions = getBeatOptionsForTimeSig(timeSignature)

  const cycleBeats = (slot: ProgressionSlot) => {
    const current = slot.beats ?? 2
    const idx = beatOptions.indexOf(current)
    const next =
      idx >= 0
        ? beatOptions[(idx + 1) % beatOptions.length]
        : (beatOptions.find((b) => b > current) ?? beatOptions[0])
    onUpdateSlot(slot.id, { beats: next })
  }

  const cycleFilter = (slot: ProgressionSlot) => {
    const order: VoicingFilter[] = ['all', 'standard', 'drop2', 'drop2Rootless']
    const cur = slot.voicingFilter ?? 'all'
    const next = order[(order.indexOf(cur) + 1) % order.length]
    onUpdateSlot(slot.id, { voicingFilter: next, voicingIndex: 0 })
  }

  const filterShortLabel = (f?: VoicingFilter) => {
    if (f === 'drop2Rootless') return 'RL'
    if (f === 'drop2') return 'D2'
    if (f === 'standard') return 'Std'
    return 'All'
  }

  return (
    <section
      onDragOver={handleBarDragOver}
      onDragLeave={handleBarDragLeave}
      onDrop={handleBarDrop}
      className={`sticky bottom-2 z-20 rounded-2xl border p-2.5 sm:p-3 landscape-short:p-2 shadow-2xl backdrop-blur-md transition ${
        isBarDragOver && slots.length === 0
          ? 'border-amber-400/80 bg-[#171b26]/95 ring-2 ring-amber-400/30'
          : kbFocused
            ? 'border-amber-400/65 bg-[#141824]/95 ring-2 ring-amber-400/45'
            : 'border-white/[0.1] bg-[#12151e]/95'
      }`}
    >
      {/* Primary transport row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Music2 className="h-4 w-4 text-amber-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            {t.progTitle}
          </span>
          <span className="font-mono text-[11px] text-zinc-500">({slots.length}/64)</span>
          <div className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#0b0d12] p-0.5 text-[11px]">
            {(['A', 'B'] as const).map((section) => (
              <button
                key={section}
                type="button"
                onClick={() => onChangeSection(section)}
                className={`rounded-md px-2 py-0.5 font-semibold transition ${
                  activeSection === section
                    ? section === 'A'
                      ? 'bg-amber-500/25 text-amber-200'
                      : 'bg-sky-500/25 text-sky-200'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {section === 'A' ? t.sectionA : t.sectionB}
                {(section === 'A' ? sectionACount : sectionBCount) > 0 && (
                  <span className="ml-1 font-mono text-[10px] opacity-75">
                    {section === 'A' ? sectionACount : sectionBCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenAiCoach && (
            <Tooltip
              title={lang === 'zh' ? 'AI 編曲教練 & 風格改編' : 'AI Harmony Coach'}
              desc={
                lang === 'zh'
                  ? '依風格自動改編目前草稿條、解析樂理並鎖定最佳吉他 Voice Leading 把位。'
                  : 'Reharmonize this bar by style, explain the theory, and lock smooth guitar voicings.'
              }
            >
              <button
                type="button"
                onClick={onOpenAiCoach}
                className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-200 transition hover:border-amber-300/70 hover:bg-amber-500/25"
              >
                <Sparkles className="h-3 w-3 text-amber-300" />
                {lang === 'zh' ? 'AI 教練' : 'AI'}
              </button>
            </Tooltip>
          )}
          <select
            value={rhythmId}
            onChange={(e) => onChangeRhythm(e.target.value as RhythmId)}
            aria-label={t.rhythmLabel}
            className="max-w-40 rounded-lg border border-white/[0.08] bg-[#0b0d12] px-2 py-1 text-xs font-medium text-zinc-200 transition hover:border-white/20 focus:border-amber-400/50 focus:outline-none"
          >
            {RHYTHM_PATTERNS.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#12151e]">
                {lang === 'zh' ? p.labelZh : p.labelEn}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0b0d12] px-2.5 py-1 text-xs">
            <span className="font-mono text-zinc-400">BPM</span>
            <input
              type="range"
              min={60}
              max={150}
              value={bpm}
              onChange={(e) => onChangeBpm(Number(e.target.value))}
              className="w-20 accent-amber-500"
              aria-label="BPM"
            />
            <span className="w-7 text-right font-mono font-semibold text-amber-300">{bpm}</span>
          </div>
          {/* Always-visible Metronome Toggle */}
          <Tooltip
            title={
              metronomeEnabled
                ? lang === 'zh'
                  ? '節拍器：已開啟'
                  : 'Metronome: ON'
                : lang === 'zh'
                  ? '開啟節拍器'
                  : 'Turn On Metronome'
            }
            desc={
              lang === 'zh'
                ? '播放草稿條時同步敲擊節拍器滴答聲。'
                : 'Play a synchronized metronome click while looping the progression.'
            }
          >
            <button
              type="button"
              onClick={onToggleMetronome}
              aria-pressed={metronomeEnabled}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/70 bg-cyan-950/60 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 transition hover:border-cyan-300"
            >
              <Timer className="h-3.5 w-3.5 text-cyan-300" />
              <span>
                {lang === 'zh'
                  ? metronomeEnabled
                    ? '節拍器 開'
                    : '節拍器'
                  : metronomeEnabled
                    ? 'Click ON'
                    : 'Click'}
              </span>
            </button>
          </Tooltip>

          {/* Always-visible Sound On/Off Toggle */}
          <Tooltip
            title={
              mutePlayback
                ? lang === 'zh'
                  ? '已靜音（純視覺跟播中）'
                  : 'Muted (Visual-Only Follow)'
                : lang === 'zh'
                  ? '播放聲音：已開啟（點擊靜音）'
                  : 'Playback Sound: ON (Click to Mute)'
            }
            desc={
              lang === 'zh'
                ? '切換播放草稿條時是否發出吉他／鼓組／Bass 聲音；靜音時仍會讓指板與和弦格跟著節拍跳動。'
                : 'Toggle all chord/drum/bass audio during playback while the fretboard still follows the chords in time.'
            }
          >
            <button
              type="button"
              onClick={onToggleMutePlayback}
              aria-pressed={mutePlayback}
              aria-label={
                lang === 'zh' ? '切換播放聲音開關' : 'Toggle playback sound'
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                mutePlayback
                  ? 'border-rose-400/75 bg-rose-500/20 text-rose-100 shadow-[0_0_12px_-3px_rgba(244,63,94,0.6)]'
                  : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-100 hover:border-emerald-300/70 hover:bg-emerald-500/25'
              }`}
            >
              {mutePlayback ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-300" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
              )}
              <span>
                {lang === 'zh'
                  ? mutePlayback
                    ? '聲音 關'
                    : '聲音 開'
                  : mutePlayback
                    ? 'Muted'
                    : 'Sound ON'}
              </span>
            </button>
          </Tooltip>
          <Tooltip
            title={isPlaying ? t.progStop : t.progPlay}
            shortcut="Space"
            desc={
              lang === 'zh'
                ? '依設定的 BPM 與節奏循環播放草稿條，並同步切換指板把位。'
                : 'Loop the progression at the current BPM and sync fretboard voicings.'
            }
          >
            <button
              type="button"
              disabled={slots.length === 0}
              onClick={onTogglePlay}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                isPlaying
                  ? 'bg-rose-500 text-white hover:bg-rose-400'
                  : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
              }`}
            >
              {isPlaying ? (
                <><Square className="h-3 w-3 fill-current" />{t.progStop}</>
              ) : (
                <><Play className="h-3 w-3 fill-current" />{t.progPlay}</>
              )}
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Compact category toggles; only one sub-row is open at a time */}
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t.progTitle}>
        {([
          ['edit', t.progEditGroup],
          ['tone', t.progToneGroup],
          ['save', t.progSaveGroup],
          ...(onPasteChordSheet
            ? ([['paste', lang === 'zh' ? '貼上和弦譜' : 'Paste Chart']] as const)
            : []),
        ] as const).map(([group, label]) => {
          const isOpen = openToolbarGroup === group
          return (
            <button
              key={group}
              type="button"
              aria-expanded={isOpen}
              aria-controls={isOpen ? `progression-tools-${group}` : undefined}
              onClick={() => setOpenToolbarGroup((current) => current === group ? null : group)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition sm:text-[11px] ${
                isOpen
                  ? group === 'paste'
                    ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                    : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                  : group === 'paste'
                    ? 'border-cyan-400/25 bg-cyan-950/30 text-cyan-200/90 hover:border-cyan-400/50 hover:text-cyan-100'
                    : 'border-white/[0.08] bg-[#0b0d12]/80 text-zinc-400 hover:border-white/20 hover:text-zinc-200'
              }`}
            >
              {group === 'paste' && <ClipboardPaste className="h-3 w-3" />}
              {label}
              <ChevronDown className={`h-3 w-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>
          )
        })}
        <Tooltip
          title={lang === 'zh' ? '套用進行範例' : 'Load Progression Preset'}
          desc={
            lang === 'zh'
              ? '快速載入精選流行、爵士、City Pop 等經典和弦進行到草稿條。'
              : 'Quickly load curated Pop, Jazz, and City Pop chord progressions.'
          }
        >
          <select
            value=""
            onChange={(e) => { if (e.target.value) onLoadPreset(e.target.value) }}
            aria-label={t.progPresetPlaceholder}
            className="rounded-md border border-white/[0.08] bg-[#0b0d12]/80 px-2 py-1 text-[10px] font-medium text-zinc-300 transition hover:border-amber-400/40 hover:text-amber-100 focus:border-amber-400/50 focus:outline-none sm:text-[11px]"
          >
            <option value="" className="bg-[#12151e]">{t.progPresetPlaceholder}</option>
            {PROGRESSION_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id} className="bg-[#12151e]">
                {lang === 'zh' ? preset.labelZh : preset.labelEn}
              </option>
            ))}
          </select>
        </Tooltip>
      </div>

      {openToolbarGroup === 'edit' && (
        <div id="progression-tools-edit" className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-[#0b0d12]/65 px-2 py-1.5">
          <Tooltip
            title={t.stepRec}
            desc={t.stepRecHint}
          >
            <button
              type="button"
              onClick={onToggleStepRec}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                stepRecActive
                  ? 'border-rose-400/70 bg-rose-500/20 text-rose-200 shadow-[0_0_12px_-3px_rgba(244,63,94,0.7)]'
                  : 'border-white/[0.08] bg-[#0b0d12] text-zinc-300 hover:border-rose-400/40 hover:text-rose-200'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${stepRecActive ? 'animate-pulse bg-rose-400' : 'bg-rose-500/70'}`} />
              {lang === 'zh' ? '步進錄入' : 'Step Rec'}
            </button>
          </Tooltip>
          <div className="inline-flex items-center rounded-md border border-white/[0.08] bg-[#0b0d12] p-0.5">
            <Tooltip title={t.undoLabel} shortcut="⌘Z">
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-zinc-300 transition hover:bg-white/10 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <Undo2 className="h-3 w-3" />
              </button>
            </Tooltip>
            <Tooltip title={t.redoLabel} shortcut="⇧⌘Z">
              <button
                type="button"
                disabled={!canRedo}
                onClick={onRedo}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-zinc-300 transition hover:bg-white/10 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <Redo2 className="h-3 w-3" />
              </button>
            </Tooltip>
          </div>
          {slots.length > 0 && (
            <Tooltip
              title={t.voiceLead}
              desc={
                lang === 'zh'
                  ? '自動計算相鄰和弦的最短手指移動距離，幫整段草稿條配對最順手的把位。'
                  : 'Automatically pick minimal-shift guitar voicings across every chord in this progression.'
              }
            >
              <button
                type="button"
                disabled={slots.length < 2}
                onClick={() => {
                  const stats = onAutoVoiceLead()
                  setVoiceLeadFeedback(
                    `${t.voiceLeadDone} ${stats.beforeAverageFretMovement.toFixed(1)} → ${stats.afterAverageFretMovement.toFixed(1)} ${t.fretUnit}`,
                  )
                  window.setTimeout(() => setVoiceLeadFeedback(''), 2400)
                }}
                className="inline-flex items-center gap-1 rounded-md border border-fuchsia-400/25 bg-fuchsia-500/10 px-2 py-1 text-[11px] font-medium text-fuchsia-200 transition hover:border-fuchsia-400/50 hover:bg-fuchsia-500/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Sparkles className="h-3 w-3" />{lang === 'zh' ? '順把位' : 'Voice Lead'}
              </button>
            </Tooltip>
          )}
          {voiceLeadFeedback && <span role="status" className="text-[10px] text-emerald-300">{voiceLeadFeedback}</span>}
          {slots.length > 0 && (
            <Tooltip
              title={t.progClear}
              desc={lang === 'zh' ? '清空目前段落的所有和弦格（可用 Undo 復原）。' : 'Clear all slots in the active section (undoable).'}
            >
              <button
                type="button"
                onClick={onClear}
                className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] text-zinc-400 transition hover:border-rose-500/40 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />{lang === 'zh' ? '清空' : 'Clear'}
              </button>
            </Tooltip>
          )}

          {selectedSlotIds.length === 1 && !isPlaying && (() => {
            const selIdx = slots.findIndex((s) => s.id === selectedSlotIds[0])
            const selSlot = selIdx >= 0 ? slots[selIdx] : null
            if (!selSlot) return null
            return (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] text-amber-200">
                <span className="font-mono font-bold text-amber-300 md:hidden">#{selIdx + 1} {selSlot.symbol}</span>
                <span className="hidden md:inline">{t.slotEditingHint}</span>
                <div className="inline-flex items-center gap-0.5 border-l border-amber-400/25 pl-1.5">
                  <button type="button" disabled={selIdx <= 0} onClick={() => onMoveSlot(selSlot.id, -1)} aria-label="Move chord left" className="rounded bg-amber-500/20 p-1 text-amber-100 transition hover:bg-amber-500/35 disabled:opacity-30"><ArrowLeft className="h-3 w-3" /></button>
                  <button type="button" disabled={selIdx >= slots.length - 1} onClick={() => onMoveSlot(selSlot.id, 1)} aria-label="Move chord right" className="rounded bg-amber-500/20 p-1 text-amber-100 transition hover:bg-amber-500/35 disabled:opacity-30"><ArrowRight className="h-3 w-3" /></button>
                </div>
                <button type="button" onClick={onDeselectSlot} className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-100 transition hover:bg-amber-500/35"><X className="h-2.5 w-2.5" />{t.deselectSlot}</button>
              </div>
            )
          })()}

          {selectedSlotIds.length > 1 && !isPlaying && (
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 text-[11px] text-amber-100">
              <span className="font-semibold text-amber-300">{t.batchSelectedCount} {selectedSlotIds.length} {t.batchSlotsUnit}</span>
              <div className="inline-flex items-center gap-0.5 border-l border-amber-400/30 pl-1.5">
                <span className="mr-0.5 text-[10px] text-amber-200/80">{t.batchBeats}:</span>
                {beatOptions.map((b) => <button key={`batch-b-${b}`} type="button" onClick={() => onBatchUpdateSlots(selectedSlotIds, { beats: b })} className="rounded bg-[#0b0d12]/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200 transition hover:bg-amber-500 hover:text-zinc-950">{b}{t.beatsSuffix}</button>)}
              </div>
              <div className="inline-flex items-center gap-0.5 border-l border-amber-400/30 pl-1.5">
                {([['all', 'All'], ['standard', 'Std'], ['drop2', 'D2'], ['drop2Rootless', 'RL']] as const).map(([fId, fLabel]) => (
                  <button key={`batch-f-${fId}`} type="button" onClick={() => onBatchUpdateSlots(selectedSlotIds, { voicingFilter: fId, voicingIndex: 0 })} className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition ${fId === 'drop2' || fId === 'drop2Rootless' ? 'bg-fuchsia-500/25 text-fuchsia-200 hover:bg-fuchsia-500 hover:text-zinc-950' : 'bg-[#0b0d12]/80 text-zinc-200 hover:bg-zinc-200 hover:text-zinc-950'}`}>{fLabel}</button>
                ))}
              </div>
              <div className="inline-flex items-center gap-1 border-l border-amber-400/30 pl-1.5">
                <span className="text-[10px] text-amber-200/80">{t.batchPosition}:</span>
                <select value="" onChange={(e) => { if (!e.target.value) return; onBatchUpdateSlots(selectedSlotIds, { positionLock: e.target.value as PositionLockPreset, voicingIndex: 0 }) }} aria-label={t.batchPosition} className="rounded border border-amber-400/30 bg-[#0b0d12] px-1.5 py-0.5 text-[10px] text-amber-100 focus:outline-none">
                  <option value="" className="bg-[#12151e]">—</option>
                  <option value="free" className="bg-[#12151e]">{t.positionFree}</option>
                  <option value="pos_0_4" className="bg-[#12151e]">{t.pos_0_4}</option>
                  <option value="pos_3_7" className="bg-[#12151e]">{t.pos_3_7}</option>
                  <option value="pos_5_9" className="bg-[#12151e]">{t.pos_5_9}</option>
                  <option value="pos_7_12" className="bg-[#12151e]">{t.pos_7_12}</option>
                  <option value="pos_9_14" className="bg-[#12151e]">{t.pos_9_14}</option>
                  <option value="pos_12_16" className="bg-[#12151e]">{t.pos_12_16}</option>
                  <option value="pos_17_21" className="bg-[#12151e]">{t.pos_17_21}</option>
                </select>
              </div>
              <button type="button" onClick={onDeselectSlot} className="inline-flex items-center gap-0.5 rounded bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-amber-100 transition hover:bg-amber-500/40"><X className="h-2.5 w-2.5" />{t.deselectSlot}</button>
            </div>
          )}
        </div>
      )}

      {openToolbarGroup === 'tone' && (
        <div id="progression-tools-tone" className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-[#0b0d12]/65 px-2 py-1.5">
          <div className="inline-flex flex-wrap items-center gap-1" role="group" aria-label={t.sustainLabel}>
            <span className="mr-1 text-[11px] text-zinc-400">{t.sustainLabel}</span>
            {([
              [0.45, t.sustainShort],
              [0.72, t.sustainMedium],
              [1.15, t.sustainLong],
            ] as const).map(([scale, label]) => (
              <button
                key={scale}
                type="button"
                aria-pressed={Math.abs(sustainScale - scale) < 0.001}
                onClick={() => onChangeSustainScale(scale)}
                className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition sm:text-[11px] ${
                  Math.abs(sustainScale - scale) < 0.001
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-100'
                    : 'border-white/[0.08] bg-[#0b0d12] text-zinc-400 hover:border-amber-400/30 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#0b0d12] p-0.5 text-xs" role="group" aria-label={t.timeSigLabel}>
            {TIME_SIGNATURES.map((ts) => (
              <button key={ts} type="button" onClick={() => onChangeTimeSignature(ts)} className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition ${timeSignature === ts ? 'bg-amber-500/25 text-amber-200' : 'text-zinc-400 hover:text-zinc-200'}`}>{ts}</button>
            ))}
          </div>
          <div className="inline-flex items-center overflow-hidden rounded-lg border border-cyan-400/70 bg-cyan-950/60 transition">
            <Tooltip
              title={t.metronomeLabel}
              desc={
                lang === 'zh'
                  ? '開啟或關閉節拍器重音滴答聲，右側可切換重音循環（4/4、3/4、1/1）。'
                  : 'Toggle metronome click; choose accent cycle (4/4, 3/4, 1/1) on the right.'
              }
            >
              <button
                type="button"
                onClick={onToggleMetronome}
                aria-label={t.metronomeLabel}
                aria-pressed={metronomeEnabled}
                className="inline-flex items-center justify-center px-2 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-900/60 hover:text-cyan-100"
              >
                <Timer className="h-3.5 w-3.5 text-cyan-300" />
              </button>
            </Tooltip>
            <select value={metronomeAccent} onChange={(e) => onChangeMetronomeAccent(Number(e.target.value) as MetronomeAccent)} aria-label={t.metronomeLabel} className="border-l border-cyan-400/35 bg-transparent px-1.5 py-1.5 font-mono text-[11px] font-medium text-cyan-200 hover:text-cyan-100 focus:outline-none">
              <option value={4} className="bg-[#12151e] text-zinc-200">{t.accent4}</option>
              <option value={3} className="bg-[#12151e] text-zinc-200">{t.accent3}</option>
              <option value={1} className="bg-[#12151e] text-zinc-200">{t.accent1}</option>
            </select>
          </div>
          {sectionACount > 0 && sectionBCount > 0 && (
            <button type="button" onClick={onTogglePlayChainAB} className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${playChainAB ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200' : 'border-white/[0.08] bg-[#0b0d12] text-zinc-400 hover:text-zinc-200'}`}>
              <Repeat className="h-3 w-3" />{t.playChainAB}
            </button>
          )}
          {selectedSlotIds.length > 1 && !isPlaying && (
            <button type="button" onClick={onToggleLoopSelection} className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${loopSelectionActive ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200' : 'border-white/[0.08] bg-[#0b0d12] text-zinc-400 hover:text-zinc-200'}`}>
              <Repeat className="h-3 w-3" />{t.loopSelection}
            </button>
          )}
          <select value={drumStyle} onChange={(e) => onChangeDrumStyle(e.target.value as DrumStyle)} aria-label={t.drumLabel} className={`rounded-lg border px-2 py-1 text-xs font-medium transition focus:outline-none ${drumStyle !== 'off' ? 'border-violet-400/55 bg-violet-500/15 text-violet-100' : 'border-white/[0.08] bg-[#0b0d12] text-zinc-400 hover:border-white/20 hover:text-zinc-200'}`}>
            <option value="off" className="bg-[#12151e] text-zinc-300">🥁 {t.drumOff}</option>
            <option value="pop_rock" className="bg-[#12151e] text-zinc-100">🥁 {t.drumPop}</option>
            <option value="synth_pop" className="bg-[#12151e] text-zinc-100">🥁 {t.drumSynthPop}</option>
            <option value="funk" className="bg-[#12151e] text-zinc-100">🥁 {t.drumFunk}</option>
            <option value="neosoul" className="bg-[#12151e] text-zinc-100">🥁 {t.drumNeosoul}</option>
            <option value="disco" className="bg-[#12151e] text-zinc-100">🥁 {t.drumDisco}</option>
            <option value="jazz_swing" className="bg-[#12151e] text-zinc-100">🥁 {t.drumJazz}</option>
            <option value="bossa" className="bg-[#12151e] text-zinc-100">🥁 {t.drumBossa}</option>
            <option value="lofi" className="bg-[#12151e] text-zinc-100">🥁 {t.drumLofi}</option>
            <option value="waltz" className="bg-[#12151e] text-zinc-100">🥁 {t.drumWaltz}</option>
          </select>
          <select value={bassStyle} onChange={(e) => onChangeBassStyle(e.target.value as BassStyle)} aria-label={t.bassLabel} className={`rounded-lg border px-2 py-1 text-xs font-medium transition focus:outline-none ${bassStyle !== 'off' ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-100' : 'border-white/[0.08] bg-[#0b0d12] text-zinc-400 hover:border-white/20 hover:text-zinc-200'}`}>
            <option value="off" className="bg-[#12151e] text-zinc-300">🎸 {t.bassOff}</option>
            <option value="root" className="bg-[#12151e] text-zinc-100">🎸 {t.bassRoot}</option>
            <option value="walking" className="bg-[#12151e] text-zinc-100">🎸 {t.bassWalking}</option>
            <option value="synth_8th" className="bg-[#12151e] text-zinc-100">🎸 {t.bassSynth8th}</option>
            <option value="funk_octave" className="bg-[#12151e] text-zinc-100">🎸 {t.bassFunkOctave}</option>
          </select>
        </div>
      )}

      {openToolbarGroup === 'save' && (
        <div id="progression-tools-save" className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-[#0b0d12]/65 px-2 py-1.5">
          <div className="relative">
            <button type="button" onClick={() => { setShowDraftsMenu((prev) => !prev); setShowSaveInput(false) }} className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-1 text-[11px] text-zinc-300 transition hover:border-white/20 hover:text-zinc-100">
              <FolderOpen className="h-3 w-3 text-amber-400" />{t.savedDraftsLabel}
              {savedDrafts.length > 0 && <span className="rounded bg-white/10 px-1 font-mono text-[10px]">{savedDrafts.length}</span>}
            </button>
            {showDraftsMenu && (
              <div className="absolute bottom-full left-0 z-30 mb-2 w-64 rounded-xl border border-white/[0.12] bg-[#161a26] p-2 shadow-2xl">
                {savedDrafts.length === 0 ? (
                  <p className="px-2 py-2 text-center text-xs text-zinc-500">{t.noSavedDrafts}</p>
                ) : (
                  <div className="flex max-h-52 flex-col gap-1 overflow-y-auto">
                    {savedDrafts.map((d) => (
                      <div key={d.id} className="flex items-center justify-between gap-1 rounded-lg border border-white/[0.06] bg-[#0d1017] px-2 py-1.5 text-xs hover:border-amber-400/40">
                        <button type="button" onClick={() => { onLoadDraft(d); setShowDraftsMenu(false) }} className="flex min-w-0 flex-1 flex-col items-start text-left">
                          <span className="truncate font-semibold text-zinc-100">{d.name}</span>
                          <span className="truncate font-mono text-[10px] text-zinc-400">{d.rootKey} · {d.bpm} BPM · {d.slots.map((s) => s.symbol).join(' ')}</span>
                        </button>
                        <button type="button" onClick={() => onDeleteDraft(d.id)} aria-label="Delete draft" className="rounded p-1 text-zinc-500 hover:bg-white/10 hover:text-rose-300"><Trash2 className="h-3 w-3" /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          {slots.length > 0 && (showSaveInput ? (
            <form onSubmit={(e) => { e.preventDefault(); const trimmed = draftName.trim(); if (!trimmed) return; onSaveDraft(trimmed); setDraftName(''); setShowSaveInput(false) }} className="inline-flex items-center gap-1">
              <input type="text" value={draftName} onChange={(e) => setDraftName(e.target.value)} placeholder={t.saveDraftPlaceholder} autoFocus className="w-36 rounded-md border border-amber-400/50 bg-[#0b0d12] px-2 py-0.5 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none" />
              <button type="submit" className="rounded-md bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-zinc-950 hover:bg-amber-400">{t.saveConfirm}</button>
              <button type="button" onClick={() => setShowSaveInput(false)} className="rounded p-0.5 text-zinc-400 hover:text-zinc-200"><X className="h-3 w-3" /></button>
            </form>
          ) : (
            <button type="button" onClick={() => { setShowSaveInput(true); setShowDraftsMenu(false) }} className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-1 text-[11px] text-zinc-300 transition hover:border-amber-400/40 hover:text-amber-200"><Bookmark className="h-3 w-3 text-amber-400" />{t.saveDraft}</button>
          ))}
          {slots.length > 0 && (
            <>
              <Tooltip title={t.copySheet} desc={lang === 'zh' ? '將目前和弦進行複製成純文字譜。' : 'Copy the progression as a clean text chord sheet.'}>
                <button type="button" onClick={() => { onCopyChordSheet(); setCopied(true); window.setTimeout(() => setCopied(false), 1800) }} className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-1 text-[11px] text-zinc-300 transition hover:border-white/20 hover:text-zinc-100">
                  {copied ? <><Check className="h-3 w-3 text-emerald-400" /><span className="text-emerald-300">{t.copiedSheet}</span></> : <><Copy className="h-3 w-3 text-zinc-400" />{lang === 'zh' ? '複製譜' : 'Copy'}</>}
                </button>
              </Tooltip>
              <Tooltip title={t.share} desc={lang === 'zh' ? '產生包含這段進行與指型的免登入分享連結。' : 'Generate a shareable link encoding this progression.'}>
                <button type="button" onClick={() => { void onShare().then(() => { setShareCopied(true); setShareFailed(false); window.setTimeout(() => setShareCopied(false), 1800) }).catch(() => { setShareFailed(true); window.setTimeout(() => setShareFailed(false), 1800) }) }} className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-1 text-[11px] text-zinc-300 transition hover:border-white/20 hover:text-zinc-100">
                  {shareCopied ? <><Check className="h-3 w-3 text-emerald-400" /><span className="text-emerald-300">{t.shareCopied}</span></> : shareFailed ? <span className="text-rose-300">{t.shareFailed}</span> : <><Share2 className="h-3 w-3 text-zinc-400" />{lang === 'zh' ? '分享' : 'Share'}</>}
                </button>
              </Tooltip>
              <Tooltip title={t.printSheet} desc={lang === 'zh' ? '排版成乾淨的一頁和弦圖譜供列印或另存 PDF。' : 'Open a clean printable chord chart / PDF view.'}>
                <button type="button" onClick={onPrintChordSheet} className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-1 text-[11px] text-zinc-300 transition hover:border-white/20 hover:text-zinc-100"><Printer className="h-3 w-3 text-zinc-400" />{lang === 'zh' ? '列印' : 'Print'}</button>
              </Tooltip>
              <Tooltip title={t.exportMidi} desc={lang === 'zh' ? '匯出標準 .mid MIDI 檔，直接拖進 Ableton / Logic / GarageBand 繼續編曲。' : 'Download a standard .mid file for Ableton, Logic, or any DAW.'}>
                <button type="button" onClick={onExportMidi} className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-200 transition hover:border-amber-400/60 hover:bg-amber-500/20"><Download className="h-3 w-3 text-amber-300" />MIDI</button>
              </Tooltip>
            </>
          )}
        </div>
      )}

      {openToolbarGroup === 'paste' && onPasteChordSheet && (
        <div
          id="progression-tools-paste"
          className="mt-1.5 space-y-2 rounded-xl border border-cyan-400/30 bg-[#0b0d12] p-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-cyan-200">
              {lang === 'zh'
                ? '免開 YouTube・直接貼上和弦譜（自動濾歌詞、偵測調性與中英文段落）'
                : 'Paste Chord Sheet Directly (auto-strips lyrics, detects key & sections)'}
            </span>
            <div className="flex items-center gap-1.5 font-mono text-[10.5px]">
              {parsedPasteChords.length > 0 && (
                <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-zinc-300">
                  {parsedPasteChords.length} {lang === 'zh' ? '個和弦' : 'chords'}
                </span>
              )}
              {parsedPasteKey && (
                <span className="rounded border border-cyan-400/35 bg-cyan-500/15 px-1.5 py-0.5 font-semibold text-cyan-200">
                  {parsedPasteKey.rootKey}{' '}
                  {lang === 'zh'
                    ? parsedPasteKey.mode === 'major'
                      ? '大調'
                      : parsedPasteKey.mode === 'minor'
                        ? '小調'
                        : '和聲小調'
                    : parsedPasteKey.mode === 'major'
                      ? 'Major'
                      : parsedPasteKey.mode === 'minor'
                        ? 'Minor'
                        : 'Harmonic Minor'}
                </span>
              )}
            </div>
          </div>
          <textarea
            rows={3}
            wrap="off"
            value={pasteSheetText}
            onChange={(e) => {
              const sanitized = sanitizeChordSheetChars(e.target.value)
              setPasteSheetText(formatChordsTextCase(sanitized))
            }}
            placeholder={
              lang === 'zh'
                ? '直接貼上整首和弦譜（可含歌詞、導歌：、副歌：、結尾：、| D | A/C# | Bm | ...）'
                : 'Paste chord sheet with optional lyrics & section headers (Verse:, Chorus:, | D | A/C# | Bm | ...)'
            }
            className="w-full whitespace-pre overflow-x-auto rounded-lg border border-white/[0.1] bg-[#12151e] px-2.5 py-1.5 font-mono text-xs leading-snug text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-400/60 focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {pasteSheetText && (
              <button
                type="button"
                onClick={() => setPasteSheetText('')}
                className="rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-[11px] text-zinc-400 transition hover:text-zinc-200"
              >
                {lang === 'zh' ? '清空' : 'Clear'}
              </button>
            )}
            <button
              type="button"
              disabled={parsedPasteChords.length === 0}
              onClick={() => {
                onPasteChordSheet(
                  parsedPasteChords.map((c) => ({
                    symbol: c.symbol,
                    beats: c.beats,
                    ...(c.section ? { section: c.section } : {}),
                  })),
                  'append',
                )
                setOpenToolbarGroup(null)
              }}
              className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-35"
            >
              {lang === 'zh' ? '附加到草稿條' : 'Append to Bar'}
            </button>
            <button
              type="button"
              disabled={parsedPasteChords.length === 0}
              onClick={() => {
                onPasteChordSheet(
                  parsedPasteChords.map((c) => ({
                    symbol: c.symbol,
                    beats: c.beats,
                    ...(c.section ? { section: c.section } : {}),
                  })),
                  'replace',
                )
                setOpenToolbarGroup(null)
              }}
              className="rounded-lg bg-cyan-400 px-3 py-1 text-[11px] font-bold text-zinc-950 transition hover:bg-cyan-300 disabled:opacity-35"
            >
              {lang === 'zh' ? '匯入並自動分段' : 'Import by Sections'}
            </button>
          </div>
        </div>
      )}

      {/* Slots Grid */}
      {slots.length === 0 ? (
        <div
          className={`mt-2 rounded-xl border border-dashed px-3 py-2.5 text-center text-xs transition ${
            isBarDragOver
              ? 'border-amber-400/70 bg-amber-500/10 text-amber-200'
              : 'border-white/[0.1] bg-[#0b0d12]/60 text-zinc-500'
          }`}
        >
          {t.progEmptyHint}
        </div>
      ) : (
        <div className="mt-2 max-h-[260px] space-y-2 overflow-y-auto pr-0.5 landscape-short:mt-1.5">
          {sectionedSlotGroups.map((group) => {
            const groupSlotIds = group.items.map(({ slot }) => slot.id)
            const isCollapsed = Boolean(group.label && collapsedSections[group.key])
            const allGroupSelected =
              groupSlotIds.length > 0 &&
              groupSlotIds.every((id) => selectedSlotIds.includes(id))
            const isLoopingThisSection =
              loopSelectionActive &&
              allGroupSelected &&
              selectedSlotIds.length === groupSlotIds.length
            return (
              <div key={group.key} className="space-y-1">
                {group.label && (
                  <div className="flex flex-wrap items-center justify-between gap-1.5 px-0.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedSections((prev) => ({
                            ...prev,
                            [group.key]: !prev[group.key],
                          }))
                        }
                        className="rounded p-0.5 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
                        aria-label={isCollapsed ? 'Expand section' : 'Collapse section'}
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectSectionSlots?.(groupSlotIds)}
                        title={
                          lang === 'zh'
                            ? '點擊選取整段和弦'
                            : 'Click to select all chords in this section'
                        }
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10.5px] font-bold transition ${
                          allGroupSelected
                            ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
                            : 'border-amber-400/35 bg-amber-500/15 text-amber-200 hover:border-amber-300/60'
                        }`}
                      >
                        {group.label}
                      </button>
                      <span className="font-mono text-[10px] text-zinc-500">
                        {group.items.length} {lang === 'zh' ? '格' : 'chords'}
                      </span>
                    </div>

                    {onLoopSectionSlots && (
                      <button
                        type="button"
                        onClick={() => onLoopSectionSlots(groupSlotIds)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                          isLoopingThisSection
                            ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                            : 'border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:border-emerald-400/50 hover:text-emerald-200'
                        }`}
                      >
                        <Repeat className="h-2.5 w-2.5" />
                        {lang === 'zh' ? '單段循環' : 'Loop Section'}
                      </button>
                    )}
                  </div>
                )}

                {!isCollapsed && (
                  <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6 lg:grid-cols-10 xl:grid-cols-12 landscape-short:gap-1">
                    {group.items.map(({ slot, idx }) => {
            const isPlayingThis = playingIndex === idx
            const isSelected = selectedSlotIds.includes(slot.id)
            const isBeingDragged = draggingSlotIdx === idx
            const showLeftLine =
              dropIndicator?.index === idx &&
              dropIndicator.edge === 'before' &&
              draggingSlotIdx !== idx &&
              draggingSlotIdx !== idx - 1
            const showRightLine =
              dropIndicator?.index === idx &&
              dropIndicator.edge === 'after' &&
              draggingSlotIdx !== idx &&
              draggingSlotIdx !== idx + 1

            const beats = slot.beats ?? 2
            const vFilter = slot.voicingFilter ?? 'all'
            const vNum = (slot.voicingIndex ?? 0) + 1

            return (
              <div
                key={slot.id}
                draggable
                onDragStart={(e) => {
                  setDraggingSlotIdx(idx)
                  setSlotDragData(e, idx)
                }}
                onDragEnd={() => {
                  setDraggingSlotIdx(null)
                  setDropIndicator(null)
                  setIsBarDragOver(false)
                }}
                onDragOver={(e) => handleSlotDragOver(e, idx)}
                onDrop={(e) => handleSlotDrop(e, idx)}
                onMouseDown={(e) => {
                  if (e.shiftKey) e.preventDefault()
                }}
                onClick={(e) =>
                  onSelectSlot(slot, idx, {
                    shiftKey: e.shiftKey,
                    metaOrCtrlKey: e.metaKey || e.ctrlKey,
                  })
                }
                className={`group relative flex cursor-grab flex-col justify-between rounded-md border px-1.5 py-1 select-none transition active:cursor-grabbing ${
                  isBeingDragged ? 'opacity-35' : ''
                } ${
                  isPlayingThis
                    ? 'border-emerald-400 bg-emerald-500/15 shadow-[0_0_16px_-4px_rgba(16,185,129,0.7)]'
                    : isSelected
                      ? 'border-amber-400/80 bg-amber-500/10'
                      : 'border-white/[0.08] bg-[#0d1017] hover:border-white/20'
                }`}
              >
                {/* Edge-only Drop Insertion Indicators (left or right edge, never lighting whole card) */}
                {showLeftLine && (
                  <div className="pointer-events-none absolute -left-[5px] -top-1 -bottom-1 z-20 w-1 rounded-full bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.95)]" />
                )}
                {showRightLine && (
                  <div className="pointer-events-none absolute -right-[5px] -top-1 -bottom-1 z-20 w-1 rounded-full bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.95)]" />
                )}

                {/* Top Row: Grip + Chord Name + Delete (always visible on touch devices) */}
                <div className="flex items-start gap-0.5">
                  <GripVertical className="mt-0.5 h-3 w-3 shrink-0 text-zinc-600 group-hover:text-zinc-400 [@media(hover:none)]:hidden" />
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 flex-col items-start text-left select-none"
                  >
                    <span className="w-full truncate font-mono text-[9px] leading-tight text-zinc-500">
                      #{idx + 1} {slot.roman ? `· ${slot.roman}` : ''}
                    </span>
                    <span className="w-full truncate font-mono text-xs font-bold leading-snug text-zinc-100">
                      {slot.symbol}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onRemoveSlot(slot.id)
                    }}
                    aria-label="Remove chord"
                    className="rounded p-0.5 text-zinc-400 opacity-85 transition hover:bg-white/10 hover:text-rose-300 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>

                {/* Bottom Row: Beats + Voicing Type + Voicing Position Switcher */}
                <div className="mt-1 flex items-center justify-between gap-0.5 border-t border-white/[0.06] pt-0.5 font-mono text-[9.5px]">
                  {/* Beats pill (click to cycle 1 -> 2 -> 4 -> 8) */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      cycleBeats(slot)
                    }}
                    className="rounded bg-white/[0.06] px-1 py-0.5 font-semibold text-amber-300 transition hover:bg-amber-500/25"
                    title={`Click to change beats (${beatOptions.join(' / ')})`}
                  >
                    {beats}
                    {t.beatsSuffix}
                  </button>

                  {/* Voicing Filter + Position Stepper */}
                  <div className="inline-flex items-center gap-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        cycleFilter(slot)
                      }}
                      className={`rounded px-1 py-0.5 font-medium transition ${
                        vFilter === 'drop2' || vFilter === 'drop2Rootless'
                          ? 'bg-fuchsia-500/20 text-fuchsia-200 hover:bg-fuchsia-500/35'
                          : 'bg-white/[0.05] text-zinc-300 hover:bg-white/15'
                      }`}
                      title="Click to switch voicing type (All / Std / Drop 2 / Rootless D2)"
                    >
                      {filterShortLabel(vFilter)}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onStepSlotVoicing(slot, -1)
                      }}
                      className="rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
                      aria-label="Previous slot voicing"
                    >
                      <ChevronLeft className="h-2.5 w-2.5" />
                    </button>
                    <span className="min-w-[11px] text-center text-zinc-300">
                      {vNum}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onStepSlotVoicing(slot, 1)
                      }}
                      className="rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
                      aria-label="Next slot voicing"
                    >
                      <ChevronRight className="h-2.5 w-2.5" />
                    </button>
                    </div>
                  </div>
                </div>
              )
            })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
