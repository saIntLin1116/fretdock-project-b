import guitarDb from '@tombatossals/chords-db/lib/guitar.json'
import { Chord, Note } from 'tonal'
import {
  GUITAR_TUNINGS,
  STANDARD_TUNING_MIDI,
  toTonalSymbol,
  type TuningId,
} from './musicTheory'

export type VoicingType = 'standard' | 'drop2' | 'shell'
export type VoicingFilter = 'all' | 'standard' | 'drop2' | 'drop2Rootless'
export type StringSetFilter = 'all' | '4-3-2-1' | '5-4-3-2' | '6-5-4-3'

export const STRING_SET_INDICES: Record<
  Exclude<StringSetFilter, 'all'>,
  readonly [number, number, number, number]
> = {
  '4-3-2-1': [2, 3, 4, 5],
  '5-4-3-2': [1, 2, 3, 4],
  '6-5-4-3': [0, 1, 2, 3],
}

export type SinglePositionLockPreset =
  | 'pos_0_4'
  | 'pos_3_7'
  | 'pos_5_9'
  | 'pos_7_12'
  | 'pos_9_14'
  | 'pos_12_16'
  | 'pos_17_21'

export const SINGLE_POSITION_PRESET_ORDER: readonly SinglePositionLockPreset[] = [
  'pos_0_4',
  'pos_3_7',
  'pos_5_9',
  'pos_7_12',
  'pos_9_14',
  'pos_12_16',
  'pos_17_21',
]

export type PositionLockPreset =
  | 'free'
  | SinglePositionLockPreset
  | (string & {})

export const POSITION_BOUNDS: Record<
  SinglePositionLockPreset,
  [number, number]
> = {
  pos_0_4: [0, 4],
  pos_3_7: [3, 7],
  pos_5_9: [5, 9],
  pos_7_12: [7, 12],
  pos_9_14: [9, 14],
  pos_12_16: [12, 16],
  pos_17_21: [17, 21],
}

export function isSinglePositionLockPreset(
  value: unknown,
): value is SinglePositionLockPreset {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(POSITION_BOUNDS, value)
  )
}

export function parsePositionLock(
  lock?: PositionLockPreset | null,
): SinglePositionLockPreset[] {
  if (!lock || lock === 'free') return []
  const parts = String(lock)
    .split('+')
    .filter(isSinglePositionLockPreset)
  if (parts.length === 0) return []
  const set = new Set(parts)
  return SINGLE_POSITION_PRESET_ORDER.filter((p) => set.has(p))
}

export function formatPositionLock(
  presets: readonly SinglePositionLockPreset[],
): PositionLockPreset {
  if (presets.length === 0) return 'free'
  const set = new Set(presets)
  const ordered = SINGLE_POSITION_PRESET_ORDER.filter((p) => set.has(p))
  if (ordered.length === 0) return 'free'
  return ordered.join('+')
}

export function togglePositionLockPreset(
  current: PositionLockPreset,
  clicked: 'free' | SinglePositionLockPreset,
  shiftKey: boolean,
): PositionLockPreset {
  if (clicked === 'free') return 'free'
  if (!shiftKey) return clicked
  const selected = new Set(parsePositionLock(current))
  if (selected.has(clicked)) {
    selected.delete(clicked)
  } else {
    selected.add(clicked)
  }
  return formatPositionLock([...selected])
}

export function isValidPositionLock(value: unknown): value is PositionLockPreset {
  if (value === 'free') return true
  if (typeof value !== 'string' || value.length === 0) return false
  const parts = value.split('+')
  return parts.length > 0 && parts.every(isSinglePositionLockPreset)
}

/**
 * Returns merged contiguous [min, max] fret intervals for a PositionLockPreset.
 * Overlapping or adjacent integer intervals (e.g. [0,4] + [5,9] or [0,4] + [3,7])
 * are merged into a single contiguous range so voicings spanning across the boundary
 * inside the union are properly included.
 */
export function getPositionLockRanges(
  lock?: PositionLockPreset | null,
): [number, number][] {
  const presets = parsePositionLock(lock)
  if (presets.length === 0) return []
  const raw = presets
    .map((p) => POSITION_BOUNDS[p])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const merged: [number, number][] = []
  for (const [min, max] of raw) {
    const prev = merged[merged.length - 1]
    if (prev && min <= prev[1] + 1) {
      prev[1] = Math.max(prev[1], max)
    } else {
      merged.push([min, max])
    }
  }
  return merged
}

export interface GuitarVoicing {
  /** Absolute fret per string (index 0 = string 6 low, index 5 = string 1 high). null = muted, 0 = open */
  frets: (number | null)[]
  /** Finger numbers (0 = open/none, 1..4 = index..pinky) */
  fingers: number[]
  /** Absolute barre fret numbers if any */
  barres: number[]
  /** Lowest non-open fret in this voicing */
  minFret: number
  /** Highest fret in this voicing */
  maxFret: number
  /** Sounding MIDI notes (low to high, before Capo offset) */
  midiNotes: number[]
  /** Standard (chords-db / alt-tuning algo), algorithmic Drop 2, or Shell+Tension */
  type: VoicingType
  /** Optional metadata for Drop 2 voicings */
  inversion?: 'root' | '1st' | '2nd' | '3rd'
  /** String set label e.g. '4-3-2-1', '5-4-3-2', '6-5-4-3' */
  stringSet?: string
  /** True when Drop 2 omits the root (3-5-7-9 / 3-7-9-13 jazz rootless voicing) */
  rootless?: boolean
}

interface RawDbPosition {
  frets: number[]
  fingers: number[]
  baseFret: number
  barres?: number[]
  midi?: number[]
}

interface RawDbEntry {
  key: string
  suffix: string
  positions: RawDbPosition[]
}

const dbChords = guitarDb.chords as Record<string, RawDbEntry[]>

const CHROMA_TO_DB_KEY: Record<number, string> = {
  0: 'C',
  1: 'Csharp',
  2: 'D',
  3: 'Eb',
  4: 'E',
  5: 'F',
  6: 'Fsharp',
  7: 'G',
  8: 'Ab',
  9: 'A',
  10: 'Bb',
  11: 'B',
}

function mapTonalToDbSuffix(symbol: string): string[] {
  const tonalSym = toTonalSymbol(symbol)
  const info = Chord.get(tonalSym)
  const rawSuffix = tonalSym.slice((info.tonic ?? '').length)

  const map: Record<string, string[]> = {
    '': ['major'],
    M: ['major'],
    maj: ['major'],
    m: ['minor'],
    min: ['minor'],
    dim: ['dim'],
    '°': ['dim'],
    dim7: ['dim7'],
    '°7': ['dim7'],
    m7b5: ['m7b5'],
    ø7: ['m7b5'],
    '7': ['7'],
    maj7: ['maj7'],
    M7: ['maj7'],
    m7: ['m7'],
    mMaj7: ['mmaj7'],
    '9': ['9'],
    maj9: ['maj9'],
    m9: ['m9'],
    add9: ['add9'],
    madd9: ['madd9', 'm9'],
    '6': ['6'],
    m6: ['m6'],
    '69': ['69'],
    sus2: ['sus2'],
    sus4: ['sus4'],
    '7sus4': ['7sus4', 'sus4'],
    '11': ['11'],
    m11: ['m11'],
    '13': ['13'],
    aug: ['aug'],
    '7#5': ['aug7'],
    '7b9': ['7b9'],
    '7#9': ['7#9'],
    '7#11': ['7#11'],
    '7b13': ['7b13', 'aug7'],
    'maj7#11': ['maj7#11'],
    'maj7#5': ['maj7#5'],
  }

  return map[rawSuffix] ?? [rawSuffix || 'major']
}

function convertDbPosition(
  pos: RawDbPosition,
  tuningMidi: readonly number[] = STANDARD_TUNING_MIDI,
): GuitarVoicing {
  const base = pos.baseFret || 1
  const frets: (number | null)[] = pos.frets.map((f) => {
    if (f < 0) return null
    if (f === 0) return 0
    return base > 1 ? base + f - 1 : f
  })

  const barres = (pos.barres ?? []).map((b) => (base > 1 ? base + b - 1 : b))

  const pressedFrets = frets.filter((f): f is number => f !== null && f > 0)
  const minFret = pressedFrets.length > 0 ? Math.min(...pressedFrets) : 0
  const maxFret = pressedFrets.length > 0 ? Math.max(...pressedFrets) : 0

  const midiNotes: number[] = []
  frets.forEach((fret, stringIdx) => {
    if (fret !== null) {
      midiNotes.push(tuningMidi[stringIdx] + fret)
    }
  })

  return {
    frets,
    fingers: pos.fingers,
    barres,
    minFret,
    maxFret,
    midiNotes,
    type: 'standard',
  }
}

function pickEssential4Chromas(chordSymbol: string): number[] {
  const info = Chord.get(toTonalSymbol(chordSymbol))
  if (!info.notes || info.notes.length < 4) return []

  const pairs = info.notes.map((n, idx) => ({
    chroma: Note.chroma(n) ?? 0,
    interval: info.intervals[idx] ?? '',
  }))

  if (pairs.length === 4) {
    return pairs.map((p) => p.chroma)
  }

  const without5 = pairs.filter((p) => p.interval !== '5P')
  const essential: number[] = []
  for (const p of without5) {
    if (!essential.includes(p.chroma)) essential.push(p.chroma)
    if (essential.length === 4) break
  }
  return essential.length === 4 ? essential : pairs.slice(0, 4).map((p) => p.chroma)
}

function pickRootless4Chromas(chordSymbol: string): number[] {
  const info = Chord.get(toTonalSymbol(chordSymbol))
  if (!info.notes || info.notes.length < 4 || !info.tonic) return []

  const rootChroma = Note.chroma(info.tonic) ?? 0
  const pairs = info.notes.map((n, idx) => ({
    chroma: Note.chroma(n) ?? 0,
    interval: info.intervals[idx] ?? '',
  }))

  // Drop the root (1P)
  const nonRoot = pairs.filter((p) => p.interval !== '1P' && p.chroma !== rootChroma)

  // If chord has >= 5 notes (e.g. maj9, m9, 9, 13, m11, 7b9, 7#9, 7b13, maj7#11):
  // keep the 4 richest non-root tones (dropping 5P if there are > 4 non-root tones)
  if (nonRoot.length >= 4) {
    const pool =
      nonRoot.length > 4
        ? nonRoot.filter((p) => p.interval !== '5P')
        : nonRoot
    const picked: number[] = []
    for (const p of pool) {
      if (!picked.includes(p.chroma)) picked.push(p.chroma)
      if (picked.length === 4) break
    }
    if (picked.length === 4) return picked
  }

  // For 4-note 7th / 6th chords (3 non-root tones): substitute the Root with the 9th
  // (or natural 11th for half-diminished m7b5 where natural 9/b2 can clash)
  if (nonRoot.length === 3) {
    const hasDim5 = nonRoot.some((p) => p.interval === '5d')
    const colorOffset = hasDim5 ? 5 : 2 // +5 = 11th, +2 = 9th
    const colorChroma = (rootChroma + colorOffset) % 12
    const picked = nonRoot.map((p) => p.chroma)
    if (!picked.includes(colorChroma)) {
      picked.push(colorChroma)
      return picked
    }
  }

  return []
}

/**
 * Generate true 4-string Drop 2 voicings for any tuning across all 3 adjacent 4-string sets
 * and all 4 inversions (Root, 1st, 2nd, 3rd). Supports both rooted and Rootless (3-5-7-9 / 3-7-9-13).
 */
export function generateDrop2Voicings(
  chordSymbol: string,
  tuningMidi: readonly number[] = STANDARD_TUNING_MIDI,
  rootless = false,
): GuitarVoicing[] {
  const chromas = rootless
    ? pickRootless4Chromas(chordSymbol)
    : pickEssential4Chromas(chordSymbol)
  if (chromas.length < 4) return []

  const [c0, c1, c2, c3] = chromas

  const drop2Patterns: {
    inversion: 'root' | '1st' | '2nd' | '3rd'
    order: [number, number, number, number]
  }[] = [
    { inversion: 'root', order: [c0, c2, c3, c1] },
    { inversion: '1st', order: [c1, c3, c0, c2] },
    { inversion: '2nd', order: [c2, c0, c1, c3] },
    { inversion: '3rd', order: [c3, c1, c2, c0] },
  ]

  const stringSets: { indices: [number, number, number, number]; label: string }[] = [
    { indices: [2, 3, 4, 5], label: '4-3-2-1' },
    { indices: [1, 2, 3, 4], label: '5-4-3-2' },
    { indices: [0, 1, 2, 3], label: '6-5-4-3' },
  ]

  const MAX_FRET = 24
  const MAX_SPAN = 4
  const results: GuitarVoicing[] = []
  const seenKeys = new Set<string>()

  for (const set of stringSets) {
    for (const pattern of drop2Patterns) {
      const s0 = set.indices[0]
      const open0 = tuningMidi[s0]

      for (let f0 = 0; f0 <= MAX_FRET; f0++) {
        const m0 = open0 + f0
        if (((m0 % 12) + 12) % 12 !== pattern.order[0]) continue

        const chosenFrets: number[] = [f0]
        const chosenMidi: number[] = [m0]
        let valid = true

        for (let voiceIdx = 1; voiceIdx < 4; voiceIdx++) {
          const strIdx = set.indices[voiceIdx]
          const openMidi = tuningMidi[strIdx]
          const targetChroma = pattern.order[voiceIdx]
          const prevMidi = chosenMidi[voiceIdx - 1]

          const diff = (targetChroma - (prevMidi % 12) + 12) % 12
          const nextMidi = prevMidi + (diff === 0 ? 12 : diff)
          const fret = nextMidi - openMidi

          if (fret < 0 || fret > MAX_FRET) {
            valid = false
            break
          }
          chosenFrets.push(fret)
          chosenMidi.push(nextMidi)
        }

        if (!valid) continue

        const pressed = chosenFrets.filter((f) => f > 0)
        const minPressed = pressed.length > 0 ? Math.min(...pressed) : 0
        const maxPressed = pressed.length > 0 ? Math.max(...pressed) : 0
        if (pressed.length > 0 && maxPressed - minPressed > MAX_SPAN) continue

        const frets: (number | null)[] = [null, null, null, null, null, null]
        set.indices.forEach((strIdx, i) => {
          frets[strIdx] = chosenFrets[i]
        })

        const dedupeKey = frets.map((f) => (f === null ? 'x' : f)).join('-')
        if (seenKeys.has(dedupeKey)) continue
        seenKeys.add(dedupeKey)

        results.push({
          frets,
          fingers: [0, 0, 0, 0, 0, 0],
          barres: [],
          minFret: minPressed,
          maxFret: maxPressed,
          midiNotes: chosenMidi,
          type: 'drop2',
          inversion: pattern.inversion,
          stringSet: set.label,
          rootless,
        })
      }
    }
  }

  const setOrder: Record<string, number> = { '4-3-2-1': 0, '5-4-3-2': 1, '6-5-4-3': 2 }
  return results.sort((a, b) => {
    if (a.minFret !== b.minFret) return a.minFret - b.minFret
    return (setOrder[a.stringSet ?? ''] ?? 9) - (setOrder[b.stringSet ?? ''] ?? 9)
  })
}

export function generateShellTensionVoicings(
  chordSymbol: string,
  tuningMidi: readonly number[] = STANDARD_TUNING_MIDI,
): GuitarVoicing[] {
  const chromas = pickEssential4Chromas(chordSymbol)
  if (chromas.length < 4) return []

  const [rootC, thirdC, seventhC, tensionC] = chromas

  const templates: {
    indices: [number, number, number, number]
    label: string
    orders: [number, number, number, number][]
  }[] = [
    {
      indices: [0, 2, 3, 4],
      label: '6-4-3-2',
      orders: [
        [rootC, seventhC, thirdC, tensionC],
        [rootC, thirdC, seventhC, tensionC],
      ],
    },
    {
      indices: [1, 2, 3, 4],
      label: '5-4-3-2',
      orders: [
        [rootC, thirdC, seventhC, tensionC],
        [rootC, seventhC, thirdC, tensionC],
      ],
    },
  ]

  const results: GuitarVoicing[] = []
  const seen = new Set<string>()

  for (const tpl of templates) {
    for (const order of tpl.orders) {
      const s0 = tpl.indices[0]
      const open0 = tuningMidi[s0]

      for (let f0 = 0; f0 <= 24; f0++) {
        const m0 = open0 + f0
        if (((m0 % 12) + 12) % 12 !== order[0]) continue

        const chosenFrets: number[] = [f0]
        const chosenMidi: number[] = [m0]
        let valid = true

        for (let i = 1; i < 4; i++) {
          const strIdx = tpl.indices[i]
          const openMidi = tuningMidi[strIdx]
          const targetC = order[i]
          const prevMidi = chosenMidi[i - 1]

          const diff = (targetC - (prevMidi % 12) + 12) % 12
          const nextMidi = prevMidi + (diff === 0 ? 12 : diff)
          const fret = nextMidi - openMidi

          if (fret < 0 || fret > 24) {
            valid = false
            break
          }
          chosenFrets.push(fret)
          chosenMidi.push(nextMidi)
        }

        if (!valid) continue

        const pressed = chosenFrets.filter((f) => f > 0)
        const minPressed = pressed.length > 0 ? Math.min(...pressed) : 0
        const maxPressed = pressed.length > 0 ? Math.max(...pressed) : 0
        if (pressed.length > 0 && maxPressed - minPressed > 4) continue

        const frets: (number | null)[] = [null, null, null, null, null, null]
        tpl.indices.forEach((strIdx, i) => {
          frets[strIdx] = chosenFrets[i]
        })

        const key = frets.map((f) => (f === null ? 'x' : f)).join('-')
        if (seen.has(key)) continue
        seen.add(key)

        results.push({
          frets,
          fingers: [0, 0, 0, 0, 0, 0],
          barres: [],
          minFret: minPressed,
          maxFret: maxPressed,
          midiNotes: chosenMidi,
          type: 'shell',
          stringSet: tpl.label,
        })
      }
    }
  }

  return results.sort((a, b) => a.minFret - b.minFret)
}

/**
 * Algorithmic playable chord generator for non-standard tunings (Drop D, DADGAD, etc.)
 * Searches fret windows (0..12) for grips containing root in bass + all required chord tones.
 */
function generateAlternateTuningVoicings(
  chordSymbol: string,
  tuningMidi: readonly number[],
): GuitarVoicing[] {
  const info = Chord.get(toTonalSymbol(chordSymbol))
  if (!info.notes || info.notes.length < 3) return []
  const chordChromas = info.notes
    .map((n) => Note.chroma(n))
    .filter((c): c is number => c !== undefined)
  if (chordChromas.length < 3) return []

  const rootC = chordChromas[0]
  const requiredChromas = chordChromas.slice(0, Math.min(4, chordChromas.length))
  const results: GuitarVoicing[] = []
  const seen = new Set<string>()

  // Scan playable windows through the upper frets as well as the open positions.
  const windows = [0, 2, 4, 5, 7, 9, 11, 13, 15, 17, 19, 21]

  for (const wStart of windows) {
    const wEnd = wStart + 3
    // For each string, find candidate frets (open string allowed if wStart === 0, plus frets in window)
    const perStringOptions: (number | null)[][] = tuningMidi.map((openMidi) => {
      const opts: (number | null)[] = []
      if (wStart === 0 && chordChromas.includes(openMidi % 12)) {
        opts.push(0)
      }
      for (let f = Math.max(1, wStart); f <= wEnd; f++) {
        if (chordChromas.includes((openMidi + f) % 12)) {
          opts.push(f)
        }
      }
      opts.push(null)
      return opts
    })

    // Pick a clean greedy grip starting from lowest string that has root
    for (const bassStr of [0, 1, 2]) {
      const bassCandidates = perStringOptions[bassStr].filter(
        (f): f is number => f !== null && (tuningMidi[bassStr] + f) % 12 === rootC,
      )
      for (const bassFret of bassCandidates) {
        const frets: (number | null)[] = [null, null, null, null, null, null]
        frets[bassStr] = bassFret
        const covered = new Set<number>([rootC])

        for (let s = bassStr + 1; s < 6; s++) {
          const validFrets = perStringOptions[s].filter((f): f is number => f !== null)
          if (validFrets.length === 0) continue
          // Prefer a fret that covers a missing required chord tone
          const missingToneFret = validFrets.find(
            (f) =>
              requiredChromas.includes((tuningMidi[s] + f) % 12) &&
              !covered.has((tuningMidi[s] + f) % 12),
          )
          const chosen = missingToneFret ?? validFrets[0]
          frets[s] = chosen
          covered.add((tuningMidi[s] + chosen) % 12)
        }

        const hasAllRequired = requiredChromas.every((c) => covered.has(c))
        if (!hasAllRequired) continue

        const key = frets.map((f) => (f === null ? 'x' : f)).join('-')
        if (seen.has(key)) continue
        seen.add(key)

        const pressed = frets.filter((f): f is number => f !== null && f > 0)
        const minFret = pressed.length > 0 ? Math.min(...pressed) : 0
        const maxFret = pressed.length > 0 ? Math.max(...pressed) : 0
        if (pressed.length > 0 && maxFret - minFret > 4) continue

        const midiNotes: number[] = []
        frets.forEach((f, idx) => {
          if (f !== null) midiNotes.push(tuningMidi[idx] + f)
        })

        results.push({
          frets,
          fingers: [0, 0, 0, 0, 0, 0],
          barres: [],
          minFret,
          maxFret,
          midiNotes,
          type: 'standard',
        })
      }
    }
  }

  return results.sort((a, b) => a.minFret - b.minFret)
}

export function getStandardVoicings(
  chordSymbol: string,
  tuningId: TuningId = 'standard',
): GuitarVoicing[] {
  const tuningMidi = GUITAR_TUNINGS[tuningId].midi

  // For Drop D or DADGAD, use our tuning-aware generator
  if (tuningId === 'dropD' || tuningId === 'dadgad') {
    return generateAlternateTuningVoicings(chordSymbol, tuningMidi)
  }

  // For Eb (all strings -1 semitone), lookup chord +1 semitone in standard chords-db!
  const lookupSymbol =
    tuningId === 'eb'
      ? (() => {
          const info = Chord.get(toTonalSymbol(chordSymbol))
          if (!info.tonic) return chordSymbol
          const c = Note.chroma(info.tonic)
          if (c === undefined) return chordSymbol
          const upNames = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
          const suffix = chordSymbol.slice(info.tonic.length)
          return `${upNames[(c + 1) % 12]}${suffix}`
        })()
      : chordSymbol

  const tonalSym = toTonalSymbol(lookupSymbol)
  const info = Chord.get(tonalSym)
  if (!info.tonic) return []

  const chroma = Note.chroma(info.tonic)
  if (chroma === undefined) return []

  const dbKey = CHROMA_TO_DB_KEY[chroma]
  const entries = dbChords[dbKey]
  if (!entries) return []

  const validChromas = new Set(
    info.notes
      .map((n) => Note.chroma(n))
      .filter((c): c is number => c !== undefined),
  )

  const candidateSuffixes = mapTonalToDbSuffix(lookupSymbol)
  for (const suffix of candidateSuffixes) {
    const match = entries.find((e) => e.suffix === suffix)
    if (match && match.positions.length > 0) {
      const converted = match.positions
        .map((pos) => convertDbPosition(pos, tuningMidi))
        .filter((voicing) => {
          if (validChromas.size === 0) return true
          const soundingChromas = voicing.midiNotes.map((m) => ((m % 12) + 12) % 12)
          return (
            soundingChromas.length > 0 &&
            soundingChromas.every((c) => validChromas.has(c))
          )
        })
      if (converted.length > 0) return converted
    }
  }

  return []
}

function scoreVoicingForRange(v: GuitarVoicing, min: number, max: number): number {
  const vMin = v.minFret
  const vMax = v.maxFret

  if (vMin >= min && vMax <= max) {
    const center = (min + max) / 2
    const vCenter = (vMin + vMax) / 2
    return Math.abs(vCenter - center) * 0.1
  }

  const below = Math.max(0, min - vMin)
  const above = Math.max(0, vMax - max)
  const overhang = below + above
  const center = (min + max) / 2
  const vCenter = (vMin + vMax) / 2
  return 10 + overhang * 5 + Math.abs(vCenter - center) * 0.5
}

function getVoicingDedupeKey(frets: (number | null)[]): string {
  return frets.map((f) => (f === null ? 'x' : f)).join('-')
}

function matchesStringSet(
  v: GuitarVoicing,
  stringSet: Exclude<StringSetFilter, 'all'>,
): boolean {
  const allowed = STRING_SET_INDICES[stringSet]
  for (let s = 0; s < 6; s++) {
    const isAllowed = allowed.includes(s)
    if (isAllowed && v.frets[s] === null) return false
    if (!isAllowed && v.frets[s] !== null) return false
  }
  return true
}

function getChordCoreToneProfile(chordSymbol: string): {
  allChromas: number[]
  requiredChromas: number[]
  rootChroma: number
} | null {
  const info = Chord.get(toTonalSymbol(chordSymbol))
  if (!info.notes || info.notes.length < 3 || !info.tonic) return null

  const rootChroma = Note.chroma(info.tonic)
  if (rootChroma === undefined) return null

  const pairs = info.notes
    .map((n, idx) => ({
      chroma: Note.chroma(n),
      interval: info.intervals[idx] ?? '',
    }))
    .filter((p): p is { chroma: number; interval: string } => p.chroma !== undefined)

  const allChromas: number[] = []
  for (const p of pairs) {
    if (!allChromas.includes(p.chroma)) allChromas.push(p.chroma)
  }
  if (allChromas.length < 3) return null

  // Triads: require all 3 tones
  if (allChromas.length === 3) {
    return { allChromas, requiredChromas: allChromas, rootChroma }
  }

  // 4+ note chords: require root + essential non-5th tones (up to 4)
  const essential4 = pickEssential4Chromas(chordSymbol)
  const requiredChromas =
    essential4.length === 4 ? essential4 : allChromas.slice(0, 4)

  return { allChromas, requiredChromas, rootChroma }
}

function isCompleteForChord(
  chromas: number[],
  profile: { allChromas: number[]; requiredChromas: number[]; rootChroma: number },
): boolean {
  if (!chromas.every((c) => profile.allChromas.includes(c))) return false
  const unique = new Set(chromas)
  return profile.requiredChromas.every((c) => unique.has(c))
}

function extract4StringReduction(
  v: GuitarVoicing,
  stringSet: Exclude<StringSetFilter, 'all'>,
  profile: { allChromas: number[]; requiredChromas: number[]; rootChroma: number },
  tuningMidi: readonly number[],
): GuitarVoicing | null {
  const indices = STRING_SET_INDICES[stringSet]
  const frets: (number | null)[] = [null, null, null, null, null, null]
  const midiNotes: number[] = []
  const chromas: number[] = []

  for (const s of indices) {
    const f = v.frets[s]
    if (f === null) return null
    frets[s] = f
    const midi = tuningMidi[s] + f
    midiNotes.push(midi)
    chromas.push(((midi % 12) + 12) % 12)
  }

  if (!isCompleteForChord(chromas, profile)) return null

  const pressed = frets.filter((f): f is number => f !== null && f > 0)
  const minFret = pressed.length > 0 ? Math.min(...pressed) : 0
  const maxFret = pressed.length > 0 ? Math.max(...pressed) : 0
  if (pressed.length > 0 && maxFret - minFret > 4) return null
  const hasOpen = indices.some((s) => frets[s] === 0)
  if (hasOpen && maxFret > 4) return null

  return {
    frets,
    fingers: v.fingers.map((fn, idx) => (indices.includes(idx) ? fn : 0)),
    barres: v.barres.filter((b) => pressed.includes(b)),
    minFret,
    maxFret,
    midiNotes,
    type: v.type,
    stringSet,
  }
}

/**
 * Generate playable 4-string voicings restricted to a specific adjacent 4-string set
 * for ANY chord (triads, sus, add9, 6th, 7th, 9th, altered tensions — not just Drop 2).
 */
export function generate4StringSetVoicings(
  chordSymbol: string,
  stringSet: Exclude<StringSetFilter, 'all'>,
  tuningMidi: readonly number[] = STANDARD_TUNING_MIDI,
): GuitarVoicing[] {
  const profile = getChordCoreToneProfile(chordSymbol)
  if (!profile) return []

  const indices = STRING_SET_INDICES[stringSet]
  const MAX_FRET = 24
  const MAX_SPAN = 4
  const seen = new Set<string>()
  const candidates: { voicing: GuitarVoicing; score: number }[] = []

  // Precompute valid frets (0..MAX_FRET) on each of the 4 strings
  const stringOptions: number[][] = indices.map((s) => {
    const openMidi = tuningMidi[s]
    const opts: number[] = []
    for (let f = 0; f <= MAX_FRET; f++) {
      const c = (((openMidi + f) % 12) + 12) % 12
      if (profile.allChromas.includes(c)) opts.push(f)
    }
    return opts
  })

  for (const f0 of stringOptions[0]) {
    for (const f1 of stringOptions[1]) {
      if (f0 > 0 && f1 > 0 && Math.abs(f1 - f0) > MAX_SPAN) continue
      for (const f2 of stringOptions[2]) {
        const p012 = [f0, f1, f2].filter((f) => f > 0)
        if (p012.length > 1 && Math.max(...p012) - Math.min(...p012) > MAX_SPAN) continue
        for (const f3 of stringOptions[3]) {
          const chosen = [f0, f1, f2, f3]
          const pressed = chosen.filter((f) => f > 0)
          const minPressed = pressed.length > 0 ? Math.min(...pressed) : 0
          const maxPressed = pressed.length > 0 ? Math.max(...pressed) : 0

          if (pressed.length > 0 && maxPressed - minPressed > MAX_SPAN) continue
          // Avoid unnatural open-string + high-fret stretches
          const hasOpen = chosen.some((f) => f === 0)
          if (hasOpen && maxPressed > 4) continue

          const midiNotes = indices.map((s, i) => tuningMidi[s] + chosen[i])
          // Require strictly ascending or non-crossing pitches across strings
          if (
            midiNotes[1] <= midiNotes[0] ||
            midiNotes[2] <= midiNotes[1] ||
            midiNotes[3] <= midiNotes[2]
          ) {
            continue
          }

          const chromas = midiNotes.map((m) => ((m % 12) + 12) % 12)
          if (!isCompleteForChord(chromas, profile)) continue

          const frets: (number | null)[] = [null, null, null, null, null, null]
          indices.forEach((s, i) => {
            frets[s] = chosen[i]
          })

          const key = getVoicingDedupeKey(frets)
          if (seen.has(key)) continue
          seen.add(key)

          const span = pressed.length > 0 ? maxPressed - minPressed : 0
          const isRootBass = chromas[0] === profile.rootChroma
          const uniqueCount = new Set(chromas).size
          // Lower score = preferred voicing (root in bass, richer unique tones, tighter span, lower fret)
          const score =
            (isRootBass ? 0 : 2.5) -
            (uniqueCount >= 4 ? 1.5 : 0) +
            span * 0.45 +
            minPressed * 0.25

          candidates.push({
            voicing: {
              frets,
              fingers: [0, 0, 0, 0, 0, 0],
              barres: [],
              minFret: minPressed,
              maxFret: maxPressed,
              midiNotes,
              type: 'standard',
              stringSet,
            },
            score,
          })
        }
      }
    }
  }

  // Keep useful choices in every register so a high-position lock has matching grips.
  candidates.sort((a, b) => {
    const bucketA = Math.floor(a.voicing.minFret / 2)
    const bucketB = Math.floor(b.voicing.minFret / 2)
    if (bucketA !== bucketB) return bucketA - bucketB
    if (a.score !== b.score) return a.score - b.score
    return a.voicing.minFret - b.voicing.minFret
  })

  const byRegister = new Map<number, typeof candidates>()
  for (const candidate of candidates) {
    const register = Math.floor(candidate.voicing.minFret / 5)
    const bucket = byRegister.get(register) ?? []
    if (bucket.length < 8) bucket.push(candidate)
    byRegister.set(register, bucket)
  }
  return [...byRegister.values()]
    .flat()
    .sort((a, b) => a.voicing.minFret - b.voicing.minFret || a.score - b.score)
    .map((candidate) => candidate.voicing)
}

export function getGuitarVoicings(
  chordSymbol: string,
  filter: VoicingFilter = 'all',
  positionLock: PositionLockPreset = 'free',
  tuningId: TuningId = 'standard',
  stringSet: StringSetFilter = 'all',
): { voicings: GuitarVoicing[]; hasExactMatchInPosition: boolean } {
  const tuningMidi = GUITAR_TUNINGS[tuningId].midi
  const isDrop2Only = filter === 'drop2' || filter === 'drop2Rootless'
  const standard = isDrop2Only ? [] : getStandardVoicings(chordSymbol, tuningId)
  const drop2 =
    filter === 'standard'
      ? []
      : generateDrop2Voicings(chordSymbol, tuningMidi, filter === 'drop2Rootless')
  const shell =
    isDrop2Only
      ? []
      : standard.length < 2
        ? generateShellTensionVoicings(chordSymbol, tuningMidi)
        : []

  let combined: GuitarVoicing[] =
    isDrop2Only
      ? drop2
      : filter === 'standard'
        ? [...standard, ...shell]
        : [...standard, ...shell, ...drop2]

  if (stringSet !== 'all') {
    if (isDrop2Only) {
      combined = combined.filter((v) => matchesStringSet(v, stringSet))
    } else {
      const deduped: GuitarVoicing[] = []
      const seen = new Set<string>()
      const pushUnique = (v: GuitarVoicing) => {
        const key = getVoicingDedupeKey(v.frets)
        if (seen.has(key)) return
        seen.add(key)
        deduped.push(v)
      }

      // 1. Existing exact 4-string voicings from standard/shell
      for (const v of [...standard, ...shell]) {
        if (matchesStringSet(v, stringSet)) {
          pushUnique({ ...v, stringSet })
        }
      }

      // 2. Clean 4-string reductions extracted from 5-6 string standard voicings
      const profile = getChordCoreToneProfile(chordSymbol)
      if (profile) {
        for (const v of standard) {
          const reduced = extract4StringReduction(v, stringSet, profile, tuningMidi)
          if (reduced) pushUnique(reduced)
        }
      }

      // 3. Algorithmic 4-string voicings for this string set (covers triads + all extensions)
      for (const v of generate4StringSetVoicings(chordSymbol, stringSet, tuningMidi)) {
        pushUnique(v)
      }

      // 4. Include matching Drop 2 voicings when filter === 'all'
      if (filter === 'all') {
        for (const v of drop2) {
          if (matchesStringSet(v, stringSet)) pushUnique(v)
        }
      }

      combined = deduped
    }
  }

  const selectedPositionPresets = parsePositionLock(positionLock)
  const needsHighFretVoicings =
    selectedPositionPresets.includes('pos_12_16') ||
    selectedPositionPresets.includes('pos_17_21')

  if (
    stringSet === 'all' &&
    !isDrop2Only &&
    (combined.length === 0 || needsHighFretVoicings)
  ) {
    const seen = new Set(combined.map((voicing) => getVoicingDedupeKey(voicing.frets)))
    for (const set of ['4-3-2-1', '5-4-3-2', '6-5-4-3'] as const) {
      for (const voicing of generate4StringSetVoicings(chordSymbol, set, tuningMidi)) {
        const key = getVoicingDedupeKey(voicing.frets)
        if (!seen.has(key)) {
          seen.add(key)
          combined.push(voicing)
        }
      }
    }
  }

  const lockRanges = getPositionLockRanges(positionLock)
  if (lockRanges.length === 0 || combined.length === 0) {
    return { voicings: combined, hasExactMatchInPosition: true }
  }

  const scoreForRanges = (v: GuitarVoicing) =>
    Math.min(...lockRanges.map(([min, max]) => scoreVoicingForRange(v, min, max)))

  const inRange = combined
    .filter((v) =>
      lockRanges.some(([min, max]) => v.minFret >= min && v.maxFret <= max),
    )
    .sort((a, b) => scoreForRanges(a) - scoreForRanges(b))

  if (inRange.length > 0) {
    return { voicings: inRange, hasExactMatchInPosition: true }
  }

  const nearest = [...combined].sort(
    (a, b) => scoreForRanges(a) - scoreForRanges(b),
  )
  return { voicings: nearest, hasExactMatchInPosition: false }
}

/**
 * Build a GuitarVoicing directly from a user-edited 6-string fret array
 * (string 6 low -> string 1 high, null = muted, 0 = open).
 */
export function buildCustomVoicing(
  rawFrets: (number | null)[],
  tuningId: TuningId = 'standard',
): GuitarVoicing {
  const tuningMidi = GUITAR_TUNINGS[tuningId]?.midi ?? STANDARD_TUNING_MIDI
  const frets: (number | null)[] = Array.from({ length: 6 }, (_, i) => {
    const f = rawFrets[i]
    return typeof f === 'number' && Number.isFinite(f) && f >= 0 ? Math.round(f) : null
  })
  const nonOpen = frets.filter((f): f is number => f !== null && f > 0)
  const minFret = nonOpen.length > 0 ? Math.min(...nonOpen) : 0
  const maxFret = nonOpen.length > 0 ? Math.max(...nonOpen) : 0
  const midiNotes = frets
    .map((f, i) => (f !== null ? tuningMidi[i] + f : null))
    .filter((m): m is number => m !== null)
    .sort((a, b) => a - b)

  return {
    frets,
    fingers: frets.map(() => 0),
    barres: [],
    minFret,
    maxFret,
    midiNotes,
    type: 'standard',
  }
}

/**
 * Compute sounding MIDI notes for a custom 6-string fret array with capo offset.
 */
export function getCustomFretsSoundingMidi(
  rawFrets: (number | null)[],
  tuningId: TuningId = 'standard',
  capo = 0,
): number[] {
  const v = buildCustomVoicing(rawFrets, tuningId)
  return v.midiNotes.map((m) => m + capo)
}

const SHARP_PC = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT_PC = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

/**
 * Return unique sounding pitch-class names (low to high) for a custom fret array.
 */
export function getCustomFretsNoteNames(
  rawFrets: (number | null)[],
  tuningId: TuningId = 'standard',
  capo = 0,
  preferFlats = false,
): string[] {
  const midis = getCustomFretsSoundingMidi(rawFrets, tuningId, capo)
  const table = preferFlats ? FLAT_PC : SHARP_PC
  const seen = new Set<number>()
  const names: string[] = []
  for (const m of midis) {
    const chroma = ((m % 12) + 12) % 12
    if (!seen.has(chroma)) {
      seen.add(chroma)
      names.push(table[chroma])
    }
  }
  return names
}

/**
 * Fallback display symbol when a user-dragged voicing cannot be named by chord detection.
 */
export function formatCustomChordFallbackLabel(
  rawFrets: (number | null)[],
  tuningId: TuningId = 'standard',
  capo = 0,
  preferFlats = false,
): string {
  const notes = getCustomFretsNoteNames(rawFrets, tuningId, capo, preferFlats)
  if (notes.length === 0) return 'N.C.'
  if (notes.length === 1) return `${notes[0]}(note)`
  return `${notes[0]}(custom)`
}
