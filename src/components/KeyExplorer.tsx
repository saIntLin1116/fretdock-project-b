import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Flame,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { TRANSLATIONS, type Lang } from '../i18n'
import { setChordDragData } from '../lib/dnd'
import {
  ROOT_KEYS,
  searchChordSuggestions,
  type ChordComplexity,
  type DiatonicChord,
  type HarmonicFunction,
  type Mode,
  type RootKey,
} from '../lib/musicTheory'

export type KeyboardNavRow =
  | 'root'
  | 'diatonic'
  | 'diatonicExt'
  | 'alteredExt'
  | 'progression'

interface KeyExplorerProps {
  lang: Lang
  rootKey: RootKey
  mode: Mode
  complexity: ChordComplexity
  diatonicChords: DiatonicChord[]
  selectedDegreeIndex: number
  activeChordSymbol: string
  kbNavRow?: KeyboardNavRow
  kbNavVisible?: boolean
  searchInputRef?: RefObject<HTMLInputElement | null>
  onSelectRoot: (root: RootKey) => void
  onSelectMode: (mode: Mode) => void
  onSelectComplexity: (c: ChordComplexity) => void
  onSwitchRelative: () => void
  onSwitchParallel: () => void
  onSelectDiatonicChord: (chord: DiatonicChord) => void
  onSelectExtension: (symbol: string) => void
  onSelectQuickChord: (symbol: string) => void
  onAddChordToProgression: (symbol: string, roman?: string) => void
}

const FUNCTION_STYLES: Record<
  HarmonicFunction,
  { badge: string; ring: string; dot: string }
> = {
  tonic: {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    ring: 'border-emerald-400/70 bg-emerald-500/10 shadow-[0_0_20px_-6px_rgba(16,185,129,0.5)]',
    dot: 'bg-emerald-400',
  },
  subdominant: {
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    ring: 'border-sky-400/70 bg-sky-500/10 shadow-[0_0_20px_-6px_rgba(56,189,248,0.5)]',
    dot: 'bg-sky-400',
  },
  dominant: {
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    ring: 'border-rose-400/70 bg-rose-500/10 shadow-[0_0_20px_-6px_rgba(244,63,94,0.5)]',
    dot: 'bg-rose-400',
  },
}

export function KeyExplorer({
  lang,
  rootKey,
  mode,
  complexity,
  diatonicChords,
  selectedDegreeIndex,
  activeChordSymbol,
  kbNavRow = 'diatonic',
  kbNavVisible = false,
  searchInputRef,
  onSelectRoot,
  onSelectMode,
  onSelectComplexity,
  onSwitchRelative,
  onSwitchParallel,
  onSelectDiatonicChord,
  onSelectExtension,
  onSelectQuickChord,
  onAddChordToProgression,
}: KeyExplorerProps) {
  const t = TRANSLATIONS[lang]
  const [showCompactExt, setShowCompactExt] = useState(false)
  const [showCompactSearch, setShowCompactSearch] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchHighlightIdx, setSearchHighlightIdx] = useState(0)
  const compactSearchRef = useRef<HTMLInputElement | null>(null)
  const activeDiatonic = diatonicChords[selectedDegreeIndex] ?? diatonicChords[0]

  const suggestions = useMemo(
    () => searchChordSuggestions(searchQuery, 8),
    [searchQuery],
  )

  useEffect(() => {
    setSearchHighlightIdx(0)
  }, [searchQuery])

  // Auto-expand extensions panel when keyboard navigation (ArrowDown / ArrowUp) enters an extension row
  useEffect(() => {
    if (kbNavVisible && (kbNavRow === 'diatonicExt' || kbNavRow === 'alteredExt')) {
      setShowCompactExt(true)
    }
  }, [kbNavVisible, kbNavRow])

  const commitQuickChord = (symbol: string) => {
    onSelectQuickChord(symbol)
    setSearchQuery('')
    setSearchOpen(false)
    setShowCompactSearch(false)
    searchInputRef?.current?.blur()
    compactSearchRef.current?.blur()
  }

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      setSearchOpen(false)
      setShowCompactSearch(false)
      e.currentTarget.blur()
      return
    }
    if (e.key === 'ArrowDown' && suggestions.length > 0) {
      e.preventDefault()
      setSearchOpen(true)
      setSearchHighlightIdx((i) => (i + 1) % suggestions.length)
      return
    }
    if (e.key === 'ArrowUp' && suggestions.length > 0) {
      e.preventDefault()
      setSearchOpen(true)
      setSearchHighlightIdx((i) => (i - 1 + suggestions.length) % suggestions.length)
      return
    }
    if (e.key === 'Enter' && suggestions.length > 0) {
      e.preventDefault()
      const chosen = suggestions[searchHighlightIdx] ?? suggestions[0]
      if (chosen) commitQuickChord(chosen)
    }
  }

  const getFunctionLabel = (fn: HarmonicFunction) => {
    if (fn === 'tonic') return t.tonic
    if (fn === 'subdominant') return t.subdominant
    return t.dominant
  }

  const modeDisplayLabel =
    mode === 'major'
      ? 'Major'
      : mode === 'harmonicMinor'
        ? 'Harmonic Minor'
        : 'Natural Minor'

  return (
    <section data-tour="tour-key-explorer" className="rounded-2xl border border-white/[0.08] bg-[#12151e] p-2.5 sm:p-3.5 landscape-short:p-2 shadow-xl">
      {/* === COMPACT SIDE PANEL LAYOUT (< 640px) === */}
      <div className="sm:hidden">
        {/* Single-line Key / Mode / Complexity dropdowns + Extensions toggle */}
        <div className="flex items-center gap-1.5">
          <select
            value={rootKey}
            onChange={(e) => onSelectRoot(e.target.value as RootKey)}
            aria-label={t.rootLabel}
            className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2 py-1 font-mono text-xs font-bold text-amber-300 focus:outline-none"
          >
            {ROOT_KEYS.map((rk) => (
              <option key={rk} value={rk} className="bg-[#12151e] text-zinc-100">
                {rk}
              </option>
            ))}
          </select>

          <select
            value={mode}
            onChange={(e) => onSelectMode(e.target.value as Mode)}
            aria-label="Mode"
            className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#0b0d12] px-2 py-1 text-xs font-medium text-zinc-200 focus:outline-none"
          >
            <option value="major" className="bg-[#12151e]">{t.major}</option>
            <option value="minor" className="bg-[#12151e]">{t.minor}</option>
            <option value="harmonicMinor" className="bg-[#12151e]">{t.harmonicMinor}</option>
          </select>

          <button
            type="button"
            onClick={() =>
              onSelectComplexity(complexity === 'triad' ? 'seventh' : 'triad')
            }
            className="rounded-lg border border-white/[0.08] bg-[#0b0d12] px-2.5 py-1 text-xs font-medium text-zinc-200"
          >
            {complexity === 'triad' ? t.triads : t.sevenths}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowCompactSearch((prev) => {
                const next = !prev
                if (next) {
                  window.setTimeout(() => compactSearchRef.current?.focus(), 20)
                }
                return next
              })
            }}
            aria-label={t.quickSearchPlaceholder}
            className={`inline-flex items-center justify-center rounded-lg border p-1.5 transition ${
              showCompactSearch
                ? 'border-amber-400 bg-amber-500/25 text-amber-200 shadow-[0_0_12px_-3px_rgba(245,158,11,0.7)]'
                : 'border-amber-400/45 bg-amber-500/12 text-amber-300 hover:border-amber-400/80 hover:bg-amber-500/20'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
          </button>
        </div>

        {showCompactSearch && (
          <div className="relative mt-1.5">
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-[#0b0d12] px-2 py-1">
              <Search className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <input
                ref={compactSearchRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => window.setTimeout(() => setSearchOpen(false), 150)}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setSearchOpen(true)
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder={t.quickSearchPlaceholder}
                className="min-w-0 flex-1 bg-transparent font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-zinc-500 hover:text-zinc-200"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            {searchOpen && searchQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-white/[0.12] bg-[#161a26] p-1 shadow-2xl">
                {suggestions.length === 0 ? (
                  <p className="px-2 py-1.5 text-center text-[11px] text-zinc-500">
                    {t.quickSearchNoMatch}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {suggestions.map((sym, idx) => (
                      <button
                        key={`cs-${sym}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault()
                          commitQuickChord(sym)
                        }}
                        className={`rounded-md px-2 py-1 font-mono text-xs font-semibold transition ${
                          idx === searchHighlightIdx
                            ? 'bg-amber-500 text-zinc-950'
                            : 'bg-[#0b0d12] text-zinc-200 hover:bg-amber-500/20 hover:text-amber-200'
                        }`}
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Ultra-compact 7 Diatonic Chords Grid (4 + 3) — draggable + quick add */}
        <div className="mt-2 grid grid-cols-4 gap-1">
          {diatonicChords.map((chord) => {
            const isSameDegree = chord.degreeIndex === selectedDegreeIndex
            const fnStyle = FUNCTION_STYLES[chord.harmonicFunction]
            return (
              <div
                key={`compact-${chord.degreeIndex}-${chord.symbol}`}
                draggable
                onDragStart={(e) =>
                  setChordDragData(e, { symbol: chord.symbol, roman: chord.roman })
                }
                className={`group flex cursor-grab items-center overflow-hidden rounded-lg border transition active:cursor-grabbing ${
                  isSameDegree
                    ? fnStyle.ring
                    : 'border-white/[0.07] bg-[#0d1017] hover:border-white/20'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectDiatonicChord(chord)}
                  className="flex min-w-0 flex-1 items-center justify-between gap-1 px-1.5 py-1.5 text-left"
                >
                  <span className="truncate font-mono text-xs font-bold text-zinc-100">
                    {chord.symbol}
                  </span>
                  <span className="shrink-0 font-mono text-[9.5px] text-zinc-400">
                    {chord.roman}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onAddChordToProgression(chord.symbol, chord.roman)
                  }}
                  title={t.addToProg}
                  aria-label={t.addToProg}
                  className="flex h-full items-center justify-center border-l border-white/[0.07] px-1 text-zinc-400 transition hover:bg-amber-500/20 hover:text-amber-200"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            )
          })}
        </div>

        {/* Prominent Compact Extensions & Altered Tensions Toggle Bar */}
        {activeDiatonic && (
          <button
            type="button"
            onClick={() => setShowCompactExt((v) => !v)}
            className={`mt-2 flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              showCompactExt
                ? 'border-sky-400/70 bg-sky-500/20 text-sky-100 shadow-[0_0_14px_-4px_rgba(56,189,248,0.55)]'
                : 'border-sky-400/40 bg-sky-500/10 text-sky-200 hover:border-sky-400/65 hover:bg-sky-500/15'
            }`}
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-300" />
              <span className="truncate">{t.compactExtensions}</span>
              <span className="truncate font-mono text-[10.5px] font-normal text-sky-200/75">
                ({t.compactExtensionsHint})
              </span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-sky-200">
              <span className="rounded-md bg-sky-400/20 px-1.5 py-0.5 text-[10px]">
                {activeDiatonic.diatonicExtensions.length +
                  activeDiatonic.alteredExtensions.length}
              </span>
              {showCompactExt ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>
        )}
      </div>

      {/* === DESKTOP / WIDE LAYOUT (>= 640px) === */}
      <div className="hidden sm:block">
      {/* Top Row: Key & Mode Controls */}
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mr-1">
            {t.keySection}
          </span>

          {/* Mode Toggle: Major / Natural Minor / Harmonic Minor */}
          <div className="inline-flex flex-wrap rounded-lg border border-white/[0.08] bg-[#0b0d12] p-0.5">
            {(
              [
                ['major', t.major],
                ['minor', t.minor],
                ['harmonicMinor', t.harmonicMinor],
              ] as const
            ).map(([mId, mLabel]) => (
              <button
                key={mId}
                type="button"
                onClick={() => onSelectMode(mId)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  mode === mId
                    ? mId === 'harmonicMinor'
                      ? 'bg-rose-500/20 text-rose-300 shadow-sm'
                      : 'bg-amber-500/20 text-amber-300 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {mLabel}
              </button>
            ))}
          </div>

          {/* Relative / Parallel Quick Switches */}
          <button
            type="button"
            onClick={onSwitchRelative}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.07]"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-zinc-400" />
            {t.relativeKey}
          </button>
          <button
            type="button"
            onClick={onSwitchParallel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.07]"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-zinc-400" />
            {t.parallelKey}
          </button>
        </div>

        {/* Right side: Quick Chord Search + Triads / 7ths Toggle */}
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <div className="relative">
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/10 px-2.5 py-1 shadow-[0_0_14px_-5px_rgba(245,158,11,0.55)] transition hover:border-amber-400/80 hover:bg-amber-500/15 focus-within:border-amber-300 focus-within:bg-amber-500/15 focus-within:ring-2 focus-within:ring-amber-400/35">
              <Search className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => window.setTimeout(() => setSearchOpen(false), 150)}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setSearchOpen(true)
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder={t.quickSearchPlaceholder}
                className="w-40 sm:w-44 bg-transparent font-mono text-xs font-medium text-amber-50 placeholder:font-sans placeholder:text-amber-200/70 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-amber-300/75 hover:text-amber-100"
                  aria-label="Clear search"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {searchOpen && searchQuery.trim().length > 0 && (
              <div className="absolute right-0 top-full z-30 mt-1.5 w-56 overflow-hidden rounded-xl border border-white/[0.12] bg-[#161a26] p-1 shadow-2xl">
                {suggestions.length === 0 ? (
                  <p className="px-2 py-2 text-center text-xs text-zinc-500">
                    {t.quickSearchNoMatch}
                  </p>
                ) : (
                  <div className="flex flex-col gap-0.5">
                    {suggestions.map((sym, idx) => (
                      <div
                        key={`ds-${sym}`}
                        className={`flex items-center justify-between rounded-lg px-2 py-1 transition ${
                          idx === searchHighlightIdx
                            ? 'bg-amber-500/20 text-amber-200'
                            : 'text-zinc-200 hover:bg-white/[0.06]'
                        }`}
                      >
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            commitQuickChord(sym)
                          }}
                          className="flex-1 text-left font-mono text-xs font-semibold"
                        >
                          {sym}
                        </button>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            onAddChordToProgression(sym)
                            commitQuickChord(sym)
                          }}
                          title={t.addToProg}
                          className="rounded p-1 text-zinc-400 transition hover:bg-amber-500/25 hover:text-amber-200"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#0b0d12] p-0.5">
            <button
              type="button"
              onClick={() => onSelectComplexity('triad')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                complexity === 'triad'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.triads}
            </button>
            <button
              type="button"
              onClick={() => onSelectComplexity('seventh')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                complexity === 'seventh'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.sevenths}
            </button>
          </div>
        </div>
      </div>

      {/* 12 Root Key Selector */}
      <div
        className={`mt-2.5 landscape-short:mt-1.5 grid grid-cols-6 gap-1 sm:grid-cols-12 rounded-xl transition ${
          kbNavVisible && kbNavRow === 'root'
            ? 'p-1 -mx-1 ring-1 ring-amber-400/60 bg-amber-500/[0.06]'
            : ''
        }`}
      >
        {ROOT_KEYS.map((rk) => {
          const isSelected = rk === rootKey
          const isKbFocused = kbNavVisible && kbNavRow === 'root' && isSelected
          return (
            <button
              key={rk}
              type="button"
              onClick={() => onSelectRoot(rk)}
              className={`rounded-lg py-1 landscape-short:py-0.5 text-xs landscape-short:text-[11px] font-semibold transition ${
                isSelected
                  ? 'bg-amber-500 text-zinc-950 shadow-[0_0_16px_-4px_rgba(245,158,11,0.8)]'
                  : 'border border-white/[0.06] bg-[#0b0d12] text-zinc-300 hover:border-white/20 hover:bg-zinc-800/70'
              } ${isKbFocused ? 'ring-2 ring-white/90 ring-offset-1 ring-offset-[#12151e]' : ''}`}
            >
              {rk}
            </button>
          )
        })}
      </div>

      {/* 7 Diatonic Chords Grid (7-in-a-row slim cards on phone landscape!) */}
      <div className="mt-3 landscape-short:mt-1.5">
        <div className="mb-1.5 landscape-short:hidden flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-400">
            {t.diatonicChords} —{' '}
            <strong className="text-zinc-200">
              {rootKey} {modeDisplayLabel}
            </strong>
          </span>
          <div className="flex items-center gap-3 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {t.tonic}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              {t.subdominant}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-400" />
              {t.dominant}
            </span>
          </div>
        </div>

        <div
          className={`grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7 landscape-short:grid-cols-7 landscape-short:gap-1 rounded-xl transition ${
            kbNavVisible && kbNavRow === 'diatonic'
              ? 'p-1 -mx-1 ring-1 ring-amber-400/60 bg-amber-500/[0.05]'
              : ''
          }`}
        >
          {diatonicChords.map((chord) => {
            const isSelected =
              chord.degreeIndex === selectedDegreeIndex &&
              activeChordSymbol === chord.symbol
            const isSameDegree = chord.degreeIndex === selectedDegreeIndex
            const isKbFocused = kbNavVisible && kbNavRow === 'diatonic' && isSameDegree
            const fnStyle = FUNCTION_STYLES[chord.harmonicFunction]
            return (
              <div
                key={`${chord.degreeIndex}-${chord.symbol}`}
                draggable
                onDragStart={(e) =>
                  setChordDragData(e, { symbol: chord.symbol, roman: chord.roman })
                }
                className={`group relative flex cursor-grab flex-col justify-between rounded-xl landscape-short:rounded-lg border p-2.5 landscape-short:px-1.5 landscape-short:py-1 transition active:cursor-grabbing ${
                  isSelected || isSameDegree
                    ? fnStyle.ring
                    : 'border-white/[0.07] bg-[#0d1017] hover:border-white/20 hover:bg-[#151924]'
                } ${isKbFocused ? 'ring-2 ring-amber-300/90 ring-offset-1 ring-offset-[#12151e]' : ''}`}
              >
                <button
                  type="button"
                  onClick={() => onSelectDiatonicChord(chord)}
                  className="flex flex-1 flex-col items-start text-left"
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="font-mono text-[11px] landscape-short:text-[10px] font-semibold text-zinc-400 group-hover:text-zinc-200">
                      {chord.roman}
                    </span>
                    <span
                      className={`landscape-short:hidden rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none ${fnStyle.badge}`}
                    >
                      {getFunctionLabel(chord.harmonicFunction).split(' ')[0]}
                    </span>
                  </div>

                  <div className="mt-1 landscape-short:mt-0 pr-5 text-base landscape-short:text-xs font-bold tracking-tight text-zinc-100">
                    {chord.symbol}
                  </div>

                  <div className="mt-1 landscape-short:hidden flex flex-wrap gap-1 pr-6">
                    {chord.notes.map((n, i) => (
                      <span
                        key={`${n}-${i}`}
                        className={`text-[10px] font-mono ${
                          i === 0 ? 'font-semibold text-amber-300' : 'text-zinc-400'
                        }`}
                      >
                        {n}
                      </span>
                    ))}
                  </div>
                </button>

                {/* Quick Add to Progression button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onAddChordToProgression(chord.symbol, chord.roman)
                  }}
                  title={t.addToProg}
                  className="absolute bottom-2 right-2 landscape-short:bottom-1 landscape-short:right-1 flex h-5 w-5 landscape-short:h-4 landscape-short:w-4 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] text-zinc-400 opacity-75 transition hover:border-amber-400/50 hover:bg-amber-500/20 hover:text-amber-200 group-hover:opacity-100"
                >
                  <Plus className="h-3 w-3 landscape-short:h-2.5 landscape-short:w-2.5" />
                </button>
              </div>
            )
          })}
        </div>
      </div>

      </div>

      {/* Two-Tier Color Extensions Bar: collapsible via compact left-aligned toggle on desktop & narrow Side Panel */}
      {activeDiatonic && (
        <>
          <div className="hidden sm:flex mt-2 landscape-short:mt-1.5 items-center border-t border-white/[0.06] pt-2 landscape-short:pt-1.5">
            <button
              type="button"
              onClick={() => setShowCompactExt((v) => !v)}
              aria-expanded={showCompactExt}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                showCompactExt
                  ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                  : 'border-white/[0.08] bg-[#0b0d12] text-zinc-300 hover:border-sky-400/40 hover:text-sky-200'
              }`}
            >
              <Sparkles className="h-3 w-3 shrink-0 text-sky-400" />
              <span>{t.compactExtensions}</span>
              <span className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                {activeDiatonic.diatonicExtensions.length +
                  activeDiatonic.alteredExtensions.length}
              </span>
              {showCompactExt ? (
                <ChevronUp className="h-3.5 w-3.5 text-zinc-400" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
              )}
            </button>
          </div>

          <div
            className={`mt-2.5 sm:mt-2 landscape-short:mt-1.5 flex-col gap-1.5 landscape-short:gap-1 border-t sm:border-t-0 border-white/[0.06] pt-2.5 sm:pt-0 landscape-short:pt-1.5 ${
              showCompactExt ? 'flex' : 'hidden'
            }`}
          >
          {/* Row 1: Diatonic / Safe Extensions */}
          <div
            className={`flex flex-wrap items-center gap-1.5 rounded-xl transition ${
              kbNavVisible && kbNavRow === 'diatonicExt'
                ? 'p-1 -mx-1 ring-1 ring-sky-400/60 bg-sky-500/[0.06]'
                : ''
            }`}
          >
            <span className="inline-flex min-w-[84px] items-center gap-1 text-[11px] text-zinc-400">
              <Sparkles className="h-3 w-3 text-sky-400" />
              {t.diatonicExtensions}
            </span>

            <div
              draggable
              onDragStart={(e) =>
                setChordDragData(e, {
                  symbol: activeDiatonic.symbol,
                  roman: activeDiatonic.roman,
                })
              }
              className={`inline-flex cursor-grab items-center overflow-hidden rounded-lg border transition active:cursor-grabbing ${
                activeChordSymbol === activeDiatonic.symbol
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                  : 'border-white/[0.08] bg-[#0b0d12] text-zinc-300 hover:border-white/20'
              } ${
                kbNavVisible &&
                kbNavRow === 'diatonicExt' &&
                activeChordSymbol === activeDiatonic.symbol
                  ? 'ring-2 ring-sky-300/90 ring-offset-1 ring-offset-[#12151e]'
                  : ''
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectExtension(activeDiatonic.symbol)}
                className="px-2.5 py-1.5 sm:px-2 sm:py-0.5 font-mono text-xs font-semibold"
              >
                {activeDiatonic.symbol}
              </button>
              <button
                type="button"
                onClick={() =>
                  onAddChordToProgression(activeDiatonic.symbol, activeDiatonic.roman)
                }
                title={t.addToProg}
                className="border-l border-white/[0.08] px-2 py-1.5 sm:px-1.5 sm:py-1 text-zinc-400 transition hover:bg-amber-500/25 hover:text-amber-200"
              >
                <Plus className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
              </button>
            </div>

            {activeDiatonic.diatonicExtensions
              .filter((ext) => ext.symbol !== activeDiatonic.symbol)
              .map((ext) => {
                const isExtActive = activeChordSymbol === ext.symbol
                return (
                  <div
                    key={ext.symbol}
                    draggable
                    onDragStart={(e) =>
                      setChordDragData(e, {
                        symbol: ext.symbol,
                        roman: activeDiatonic.roman,
                      })
                    }
                    className={`inline-flex cursor-grab items-center overflow-hidden rounded-lg border transition active:cursor-grabbing ${
                      isExtActive
                        ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                        : 'border-white/[0.08] bg-[#0b0d12] text-zinc-300 hover:border-white/20 hover:text-zinc-100'
                    } ${
                      kbNavVisible && kbNavRow === 'diatonicExt' && isExtActive
                        ? 'ring-2 ring-sky-300/90 ring-offset-1 ring-offset-[#12151e]'
                        : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectExtension(ext.symbol)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:px-2 sm:py-0.5 text-xs"
                    >
                      <span className="font-mono font-semibold">{ext.symbol}</span>
                      <span className="landscape-short:hidden text-[10px] text-zinc-400">
                        {lang === 'zh' ? ext.flavorZh : ext.flavorEn}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAddChordToProgression(ext.symbol, activeDiatonic.roman)
                      }
                      title={t.addToProg}
                      className="border-l border-white/[0.08] px-2 py-1.5 sm:px-1.5 sm:py-1 text-zinc-400 transition hover:bg-amber-500/25 hover:text-amber-200"
                    >
                      <Plus className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                    </button>
                  </div>
                )
              })}
          </div>

          {/* Row 2: Altered / Outside Tensions */}
          {activeDiatonic.alteredExtensions.length > 0 && (
            <div
              className={`flex flex-wrap items-center gap-1.5 rounded-xl transition ${
                kbNavVisible && kbNavRow === 'alteredExt'
                  ? 'p-1 -mx-1 ring-1 ring-rose-400/60 bg-rose-500/[0.07]'
                  : ''
              }`}
            >
              <span className="inline-flex min-w-[84px] items-center gap-1 text-[11px] text-rose-300/90">
                <Flame className="h-3 w-3 text-rose-400" />
                {t.alteredExtensions}
              </span>

              {activeDiatonic.alteredExtensions.map((ext) => {
                const isExtActive = activeChordSymbol === ext.symbol
                return (
                  <div
                    key={ext.symbol}
                    draggable
                    onDragStart={(e) =>
                      setChordDragData(e, {
                        symbol: ext.symbol,
                        roman: activeDiatonic.roman,
                      })
                    }
                    className={`inline-flex cursor-grab items-center overflow-hidden rounded-lg border transition active:cursor-grabbing ${
                      isExtActive
                        ? 'border-rose-400/70 bg-rose-500/20 text-rose-200 shadow-[0_0_12px_-4px_rgba(244,63,94,0.6)]'
                        : 'border-rose-500/20 bg-rose-500/[0.06] text-zinc-200 hover:border-rose-400/40 hover:bg-rose-500/15'
                    } ${
                      kbNavVisible && kbNavRow === 'alteredExt' && isExtActive
                        ? 'ring-2 ring-rose-300/90 ring-offset-1 ring-offset-[#12151e]'
                        : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectExtension(ext.symbol)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:px-2 sm:py-0.5 text-xs"
                    >
                      <span className="font-mono font-semibold">{ext.symbol}</span>
                      <span className="landscape-short:hidden text-[10px] text-rose-200/75">
                        {lang === 'zh' ? ext.flavorZh : ext.flavorEn}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAddChordToProgression(ext.symbol, activeDiatonic.roman)
                      }
                      title={t.addToProg}
                      className="border-l border-rose-500/20 px-2 py-1.5 sm:px-1.5 sm:py-1 text-rose-300/70 transition hover:bg-amber-500/25 hover:text-amber-200"
                    >
                      <Plus className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
          </div>
        </>
      )}
    </section>
  )
}
