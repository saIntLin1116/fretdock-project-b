import { Chord, Key, Note } from 'tonal'

export type Mode = 'major' | 'minor' | 'harmonicMinor'
export type ChordComplexity = 'triad' | 'seventh'
export type HarmonicFunction = 'tonic' | 'subdominant' | 'dominant'

export const ROOT_KEYS = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const

export type RootKey = (typeof ROOT_KEYS)[number]

/** Standard guitar tuning from String 6 (low E) to String 1 (high E) */
export const STANDARD_TUNING_MIDI = [40, 45, 50, 55, 59, 64] as const
export const STANDARD_TUNING_NAMES = ['E', 'A', 'D', 'G', 'B', 'E'] as const

export type TuningId = 'standard' | 'dropD' | 'eb' | 'dadgad'

export interface GuitarTuningDef {
  id: TuningId
  labelZh: string
  labelEn: string
  /** Open string MIDI notes from string 6 (lowest) to string 1 (highest) */
  midi: readonly [number, number, number, number, number, number]
  /** Open string display names from string 6 to string 1 */
  names: readonly [string, string, string, string, string, string]
}

export const GUITAR_TUNINGS: Record<TuningId, GuitarTuningDef> = {
  standard: {
    id: 'standard',
    labelZh: '標準調弦 (EADGBE)',
    labelEn: 'Standard (EADGBE)',
    midi: [40, 45, 50, 55, 59, 64],
    names: ['E', 'A', 'D', 'G', 'B', 'E'],
  },
  dropD: {
    id: 'dropD',
    labelZh: 'Drop D (DADGBE)',
    labelEn: 'Drop D (DADGBE)',
    midi: [38, 45, 50, 55, 59, 64],
    names: ['D', 'A', 'D', 'G', 'B', 'E'],
  },
  eb: {
    id: 'eb',
    labelZh: '降半音 (Eb)',
    labelEn: 'Half-Step Down (Eb)',
    midi: [39, 44, 49, 54, 58, 63],
    names: ['Eb', 'Ab', 'Db', 'Gb', 'Bb', 'Eb'],
  },
  dadgad: {
    id: 'dadgad',
    labelZh: 'DADGAD (開放凱爾特)',
    labelEn: 'DADGAD (Celtic)',
    midi: [38, 45, 50, 55, 57, 62],
    names: ['D', 'A', 'D', 'G', 'A', 'D'],
  },
}

export interface DetectedChordResult {
  symbol: string
  /** Matched Roman numeral in current key if diatonic, else null */
  romanInKey: string | null
  /** Sounding MIDI notes (low to high) */
  midiNotes: number[]
  /** Spelled unique pitch classes */
  notes: string[]
}

/** Guitar-specific interval templates (power chords, no3 / no5 shell voicings) missed by tonal's Chord.detect */
const GUITAR_CUSTOM_TEMPLATES: { intervals: number[]; suffix: string }[] = [
  // 2-pitch-class grips (e.g. 1-5-8 Power Chord)
  { intervals: [0, 7], suffix: '5' },
  { intervals: [0, 4], suffix: '(no5)' },
  { intervals: [0, 3], suffix: 'm(no5)' },
  // 3-pitch-class guitar grips (1-5-7, 1-5-b7, 1-5-9, jazz shells 1-3-7, 1-b3-b7, etc.)
  { intervals: [0, 7, 11], suffix: 'maj7(no3)' },
  { intervals: [0, 7, 10], suffix: '7(no3)' },
  { intervals: [0, 2, 7], suffix: 'sus2' },
  { intervals: [0, 5, 7], suffix: 'sus4' },
  { intervals: [0, 4, 11], suffix: 'maj7(no5)' },
  { intervals: [0, 4, 10], suffix: '7(no5)' },
  { intervals: [0, 3, 10], suffix: 'm7(no5)' },
  { intervals: [0, 3, 11], suffix: 'm(maj7)(no5)' },
  { intervals: [0, 4, 9], suffix: '6(no5)' },
  { intervals: [0, 3, 9], suffix: 'm6(no5)' },
  { intervals: [0, 2, 4], suffix: 'add9(no5)' },
  { intervals: [0, 2, 3], suffix: 'madd9(no5)' },
  { intervals: [0, 6, 10], suffix: '7b5(no3)' },
]

/**
 * Reverse Chord Finder: given 6 string fret selections (null = muted, 0..15 = fret),
 * detect candidate chord names (including guitar power chords & no3/no5 shell voicings)
 * sorted by bass note & current key relevance.
 */
export function detectChordsFromFrets(
  frets: (number | null)[],
  tuningMidi: readonly number[],
  capo: number,
  diatonicChords: DiatonicChord[],
  preferFlats: boolean,
): DetectedChordResult[] {
  const soundingMidis: number[] = []
  frets.forEach((fret, strIdx) => {
    if (fret !== null) {
      soundingMidis.push(tuningMidi[strIdx] + fret + capo)
    }
  })

  if (soundingMidis.length < 2) return []

  const sortedMidis = [...soundingMidis].sort((a, b) => a - b)
  const bassChroma = ((sortedMidis[0] % 12) + 12) % 12
  const bassName = preferFlats ? FLAT_NAMES[bassChroma] : SHARP_NAMES[bassChroma]

  // Unique pitch-class names & chromas ordered from bass upward
  const uniqueNotes: string[] = []
  const uniqueChromas: number[] = []
  const seenChromas = new Set<number>()
  for (const m of sortedMidis) {
    const c = ((m % 12) + 12) % 12
    if (!seenChromas.has(c)) {
      seenChromas.add(c)
      uniqueChromas.push(c)
      uniqueNotes.push(preferFlats ? FLAT_NAMES[c] : SHARP_NAMES[c])
    }
  }

  if (uniqueNotes.length < 2) return []

  // 1) Custom guitar templates (1-5-8 power chord, 1-5-7 no3, 1-3-7 shell no5, etc.)
  const relSet = [...new Set(uniqueChromas.map((c) => (c - bassChroma + 12) % 12))].sort(
    (a, b) => a - b,
  )
  const customMatches: string[] = []
  for (const tpl of GUITAR_CUSTOM_TEMPLATES) {
    if (
      tpl.intervals.length === relSet.length &&
      tpl.intervals.every((val, i) => val === relSet[i])
    ) {
      customMatches.push(`${bassName}${tpl.suffix}`)
    }
  }
  // Inverted power chord [0, 5] (e.g. D - G -> G5/D)
  if (relSet.length === 2 && relSet[0] === 0 && relSet[1] === 5) {
    const fourthName = preferFlats
      ? FLAT_NAMES[(bassChroma + 5) % 12]
      : SHARP_NAMES[(bassChroma + 5) % 12]
    customMatches.push(`${fourthName}5/${bassName}`)
  }

  // 2) Tonal standard chord detection
  const rawDetected = Chord.detect(uniqueNotes)
  const tonalCleaned = rawDetected.map((s) =>
    s
      .replace(/M$/, '')
      .replace(/M7$/, 'maj7')
      .replace(/M9$/, 'maj9')
      .replace(/mM7$/, 'm(maj7)'),
  )

  const combined = [...customMatches, ...tonalCleaned].filter(
    (s, idx, arr) => arr.indexOf(s) === idx,
  )

  const results: DetectedChordResult[] = combined.map((sym) => {
    // Strip (no3)/(no5) when checking tonal root/key match
    const baseSym = sym.replace(/\(no[35]\)/g, '')
    const info = getChordInfo(baseSym)
    const rootNote = info.root || bassName
    const matchedDiatonic = diatonicChords.find((dc) => {
      if (dc.symbol === sym || dc.symbol === baseSym) return true
      if (Note.chroma(dc.root) !== Note.chroma(rootNote)) return false
      // For power chords / no3 / no5 shells, match if all gripped chromas belong to that diatonic chord
      return uniqueChromas.every((c) => dc.chromas.includes(c))
    })
    return {
      symbol: sym,
      romanInKey: matchedDiatonic?.roman ?? null,
      midiNotes: sortedMidis,
      notes: uniqueNotes,
    }
  })

  return results.sort((a, b) => {
    const aInKey = a.romanInKey ? 1 : 0
    const bInKey = b.romanInKey ? 1 : 0
    if (aInKey !== bInKey) return bInKey - aInKey

    const aBase = a.symbol.replace(/\(no[35]\)/g, '')
    const bBase = b.symbol.replace(/\(no[35]\)/g, '')
    const aRootC = Note.chroma(getChordInfo(aBase).root || a.symbol.slice(0, 2))
    const bRootC = Note.chroma(getChordInfo(bBase).root || b.symbol.slice(0, 2))
    const aBassMatch = aRootC === bassChroma ? 1 : 0
    const bBassMatch = bRootC === bassChroma ? 1 : 0
    if (aBassMatch !== bBassMatch) return bBassMatch - aBassMatch

    return a.symbol.length - b.symbol.length
  })
}

export interface ExtensionOption {
  symbol: string
  category: 'diatonic' | 'altered'
  flavorZh: string
  flavorEn: string
}

export interface DiatonicChord {
  degreeIndex: number
  roman: string
  symbol: string
  root: string
  notes: string[]
  chromas: number[]
  intervals: string[]
  degreeLabels: string[]
  harmonicFunction: HarmonicFunction
  diatonicExtensions: ExtensionOption[]
  alteredExtensions: ExtensionOption[]
}

const MAJOR_FUNCTIONS: HarmonicFunction[] = [
  'tonic',
  'subdominant',
  'tonic',
  'subdominant',
  'dominant',
  'tonic',
  'dominant',
]

const MINOR_FUNCTIONS: HarmonicFunction[] = [
  'tonic',
  'subdominant',
  'tonic',
  'subdominant',
  'dominant',
  'subdominant',
  'dominant',
]

const MAJOR_ROMAN_TRIADS = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']
const MAJOR_ROMAN_SEVENTHS = ['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7']

const MINOR_ROMAN_TRIADS = ['i', 'ii°', 'bIII', 'iv', 'v', 'bVI', 'bVII']
const MINOR_ROMAN_SEVENTHS = ['i7', 'iiø7', 'bIIImaj7', 'iv7', 'v7', 'bVImaj7', 'bVII7']

const HARMONIC_MINOR_ROMAN_TRIADS = ['i', 'ii°', 'bIII+', 'iv', 'V', 'bVI', 'vii°']
const HARMONIC_MINOR_ROMAN_SEVENTHS = [
  'im(maj7)',
  'iiø7',
  'bIIImaj7#5',
  'iv7',
  'V7',
  'bVImaj7',
  'vii°7',
]

/** Format tonal interval (e.g. '1P', '3m', '5P', '7m') into readable guitar degree ('R', 'b3', '5', 'b7') */
export function formatIntervalLabel(interval: string): string {
  const map: Record<string, string> = {
    '1P': 'R',
    '2m': 'b2',
    '2M': '2',
    '2A': '#2',
    '3m': 'b3',
    '3M': '3',
    '4P': '4',
    '4A': '#4',
    '5d': 'b5',
    '5P': '5',
    '5A': '#5',
    '6m': 'b6',
    '6M': '6',
    '7d': 'bb7',
    '7m': 'b7',
    '7M': '7',
    '9m': 'b9',
    '9M': '9',
    '9A': '#9',
    '11P': '11',
    '11A': '#11',
    '13m': 'b13',
    '13M': '13',
  }
  return map[interval] ?? interval
}

function normalizeDisplaySymbol(rawSymbol: string): string {
  return rawSymbol
    .replace(/mMaj7$/, 'm(maj7)')
    .replace(/maj7#5$/, 'maj7#5')
    .replace(/m7b5$/, 'm7b5')
    .replace(/dim$/, 'dim')
    .trim()
}

/** Normalize symbols before feeding to tonal (tonal prefers mMaj7 over m(maj7)) */
export function toTonalSymbol(symbol: string): string {
  return symbol
    .replace(/m\(maj7\)/g, 'mMaj7')
    .replace(/6\/9/g, '69')
    .trim()
}

function buildExtensions(
  root: string,
  quality: string,
  isDominantDegree: boolean,
): { diatonic: ExtensionOption[]; altered: ExtensionOption[] } {
  if (quality === 'Major' && isDominantDegree) {
    return {
      diatonic: [
        { symbol: `${root}7`, category: 'diatonic', flavorZh: '標準屬七', flavorEn: 'Dominant 7' },
        { symbol: `${root}9`, category: 'diatonic', flavorZh: 'Funk / 爵士', flavorEn: 'Funk / Jazz' },
        { symbol: `${root}sus4`, category: 'diatonic', flavorZh: '懸留過渡', flavorEn: 'Suspended' },
        { symbol: `${root}13`, category: 'diatonic', flavorZh: '豐厚解決', flavorEn: 'Lush Dom' },
      ],
      altered: [
        { symbol: `${root}7b9`, category: 'altered', flavorZh: '暗黑張力', flavorEn: 'Dark tension' },
        { symbol: `${root}7#9`, category: 'altered', flavorZh: 'Hendrix / 藍調', flavorEn: 'Hendrix / Blues' },
        { symbol: `${root}7#11`, category: 'altered', flavorZh: 'Lydian Dom', flavorEn: 'Lydian Dom' },
        { symbol: `${root}7b13`, category: 'altered', flavorZh: '爵士解決感', flavorEn: 'Jazz resolve' },
      ],
    }
  }

  if (quality === 'Major') {
    return {
      diatonic: [
        { symbol: `${root}maj7`, category: 'diatonic', flavorZh: '柔和都會', flavorEn: 'Lush / City' },
        { symbol: `${root}maj9`, category: 'diatonic', flavorZh: '爵士都會九', flavorEn: 'Jazz / City 9' },
        { symbol: `${root}maj13`, category: 'diatonic', flavorZh: '華麗大十三', flavorEn: 'Lush Maj13' },
        { symbol: `${root}add9`, category: 'diatonic', flavorZh: '清亮流行', flavorEn: 'Bright pop' },
        { symbol: `${root}sus2`, category: 'diatonic', flavorZh: '開放空氣感', flavorEn: 'Open airy' },
        { symbol: `${root}sus4`, category: 'diatonic', flavorZh: '懸留推進', flavorEn: 'Suspended' },
        { symbol: `${root}6`, category: 'diatonic', flavorZh: '溫暖復古', flavorEn: 'Warm retro' },
      ],
      altered: [
        { symbol: `${root}maj7#11`, category: 'altered', flavorZh: '夢幻 Lydian', flavorEn: 'Dreamy Lydian' },
        { symbol: `${root}6/9`, category: 'altered', flavorZh: '溫暖爵士', flavorEn: 'Warm jazz' },
        { symbol: `${root}7`, category: 'altered', flavorZh: '藍調屬化', flavorEn: 'Bluesy Dom' },
      ],
    }
  }

  if (quality === 'Minor') {
    return {
      diatonic: [
        { symbol: `${root}m7`, category: 'diatonic', flavorZh: '順滑柔和', flavorEn: 'Smooth minor' },
        { symbol: `${root}m9`, category: 'diatonic', flavorZh: 'Neo-Soul', flavorEn: 'Neo-Soul' },
        { symbol: `${root}madd9`, category: 'diatonic', flavorZh: '抒情清透', flavorEn: 'Lyrical' },
        { symbol: `${root}m11`, category: 'diatonic', flavorZh: '現代寬廣', flavorEn: 'Modern wide' },
      ],
      altered: [
        { symbol: `${root}m6`, category: 'altered', flavorZh: 'Dorian 韻味', flavorEn: 'Dorian color' },
        { symbol: `${root}m13`, category: 'altered', flavorZh: '爵士小十三', flavorEn: 'Jazz m13' },
        { symbol: `${root}m(maj7)`, category: 'altered', flavorZh: '懸疑 / 電影感', flavorEn: 'Noir / Cinema' },
      ],
    }
  }

  if (quality === 'Augmented') {
    return {
      diatonic: [
        { symbol: `${root}aug`, category: 'diatonic', flavorZh: '增三懸浮', flavorEn: 'Augmented' },
        { symbol: `${root}maj7#5`, category: 'diatonic', flavorZh: '和聲小調張力', flavorEn: 'Harmonic tension' },
      ],
      altered: [
        { symbol: `${root}7#5`, category: 'altered', flavorZh: '增屬解決', flavorEn: 'Aug Dominant' },
      ],
    }
  }

  // Diminished / Half-diminished
  return {
    diatonic: [
      { symbol: `${root}m7b5`, category: 'diatonic', flavorZh: '半減七', flavorEn: 'Half-dim' },
      { symbol: `${root}dim7`, category: 'diatonic', flavorZh: '全減七過渡', flavorEn: 'Passing dim7' },
    ],
    altered: [
      { symbol: `${root}7b9`, category: 'altered', flavorZh: '變化屬替代', flavorEn: 'Altered Dom' },
    ],
  }
}

export function getChordInfo(symbol: string) {
  const tonalSym = toTonalSymbol(symbol)
  const info = Chord.get(tonalSym)
  const notes = info.notes.map((n) => Note.simplify(n))
  const chromas = notes.map((n) => Note.chroma(n) ?? 0)
  const degreeLabels = info.intervals.map(formatIntervalLabel)
  return {
    symbol: normalizeDisplaySymbol(symbol),
    root: info.tonic ? Note.simplify(info.tonic) : notes[0] ?? '',
    notes,
    chromas,
    intervals: info.intervals,
    degreeLabels,
    quality: info.quality,
  }
}

export function getDiatonicChords(
  root: RootKey,
  mode: Mode,
  complexity: ChordComplexity,
): DiatonicChord[] {
  if (mode === 'major') {
    const keyInfo = Key.majorKey(root)
    const rawList = complexity === 'triad' ? keyInfo.triads : keyInfo.chords
    const romans = complexity === 'triad' ? MAJOR_ROMAN_TRIADS : MAJOR_ROMAN_SEVENTHS

    return rawList.map((rawSymbol, idx) => {
      const parsed = getChordInfo(rawSymbol)
      const ext = buildExtensions(parsed.root, parsed.quality, idx === 4)
      return {
        degreeIndex: idx,
        roman: romans[idx],
        symbol: parsed.symbol,
        root: parsed.root,
        notes: parsed.notes,
        chromas: parsed.chromas,
        intervals: parsed.intervals,
        degreeLabels: parsed.degreeLabels,
        harmonicFunction: MAJOR_FUNCTIONS[idx],
        diatonicExtensions: ext.diatonic,
        alteredExtensions: ext.altered,
      }
    })
  }

  if (mode === 'harmonicMinor') {
    const keyInfo = Key.minorKey(root).harmonic
    const rawList = complexity === 'triad' ? keyInfo.triads : keyInfo.chords
    const romans =
      complexity === 'triad'
        ? HARMONIC_MINOR_ROMAN_TRIADS
        : HARMONIC_MINOR_ROMAN_SEVENTHS

    return rawList.map((rawSymbol, idx) => {
      const parsed = getChordInfo(rawSymbol)
      const ext = buildExtensions(parsed.root, parsed.quality, idx === 4)
      return {
        degreeIndex: idx,
        roman: romans[idx],
        symbol: parsed.symbol,
        root: parsed.root,
        notes: parsed.notes,
        chromas: parsed.chromas,
        intervals: parsed.intervals,
        degreeLabels: parsed.degreeLabels,
        harmonicFunction: MINOR_FUNCTIONS[idx],
        diatonicExtensions: ext.diatonic,
        alteredExtensions: ext.altered,
      }
    })
  }

  const keyInfo = Key.minorKey(root).natural
  const rawList = complexity === 'triad' ? keyInfo.triads : keyInfo.chords
  const romans = complexity === 'triad' ? MINOR_ROMAN_TRIADS : MINOR_ROMAN_SEVENTHS

  return rawList.map((rawSymbol, idx) => {
    const parsed = getChordInfo(rawSymbol)
    const ext = buildExtensions(parsed.root, parsed.quality, idx === 6)
    return {
      degreeIndex: idx,
      roman: romans[idx],
      symbol: parsed.symbol,
      root: parsed.root,
      notes: parsed.notes,
      chromas: parsed.chromas,
      intervals: parsed.intervals,
      degreeLabels: parsed.degreeLabels,
      harmonicFunction: MINOR_FUNCTIONS[idx],
      diatonicExtensions: ext.diatonic,
      alteredExtensions: ext.altered,
    }
  })
}

export function getKeyScaleNotes(
  root: RootKey,
  mode: Mode,
): { notes: string[]; chromas: number[] } {
  const rawNotes =
    mode === 'major'
      ? Key.majorKey(root).scale
      : mode === 'harmonicMinor'
        ? Key.minorKey(root).harmonic.scale
        : Key.minorKey(root).natural.scale
  const notes = rawNotes.map((n) => Note.simplify(n))
  const chromas = notes.map((n) => Note.chroma(n) ?? 0)
  return { notes, chromas }
}

/** Map any note name to our canonical 12 ROOT_KEYS */
export function toRootKey(noteName: string): RootKey {
  const targetChroma = Note.chroma(noteName)
  const found = ROOT_KEYS.find((k) => Note.chroma(k) === targetChroma)
  return found ?? 'C'
}

export function getRelativeKey(root: RootKey, mode: Mode): { root: RootKey; mode: Mode } {
  if (mode === 'major') {
    const rel = Key.majorKey(root).minorRelative
    return { root: toRootKey(rel), mode: 'minor' }
  }
  const rel = Key.minorKey(root).relativeMajor
  return { root: toRootKey(rel), mode: 'major' }
}

export function getParallelKey(root: RootKey, mode: Mode): { root: RootKey; mode: Mode } {
  return { root, mode: mode === 'major' ? 'minor' : 'major' }
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

/** Spell a MIDI note cleanly using chord/scale note names when available */
export function spellMidiNote(
  midi: number,
  preferredNotes: string[],
  preferFlats = false,
): string {
  const chroma = ((midi % 12) + 12) % 12
  const matched = preferredNotes.find((n) => Note.chroma(n) === chroma)
  if (matched) return matched
  return preferFlats ? FLAT_NAMES[chroma] : SHARP_NAMES[chroma]
}

/** Transpose a chord symbol by semitones (used for Capo shape calculation) */
export function transposeChordSymbol(
  chordSymbol: string,
  semitones: number,
  preferFlats = false,
): string {
  if (semitones === 0) return chordSymbol
  const tonalSym = toTonalSymbol(chordSymbol)
  const info = Chord.get(tonalSym)
  if (!info.tonic) return chordSymbol
  const origChroma = Note.chroma(info.tonic)
  if (origChroma === undefined) return chordSymbol
  const nextChroma = (((origChroma + semitones) % 12) + 12) % 12
  const nextRoot = preferFlats ? FLAT_NAMES[nextChroma] : SHARP_NAMES[nextChroma]
  // Preserve display suffix from original symbol
  const suffix = chordSymbol.slice(info.tonic.length)
  return `${nextRoot}${suffix}`
}

/** Suggest guitar-friendly open-key Capo positions (C, G, D, A, E for major; Am, Em, Dm for minor) */
export interface CapoSuggestion {
  capo: number
  playedKey: RootKey
}

export function getCapoSuggestions(root: RootKey, mode: Mode): CapoSuggestion[] {
  const friendlyKeys: RootKey[] =
    mode === 'major' ? ['C', 'G', 'D', 'A', 'E'] : ['A', 'E', 'D', 'G', 'C']
  const rootChroma = Note.chroma(root) ?? 0
  const suggestions: CapoSuggestion[] = []

  for (const fk of friendlyKeys) {
    const fkChroma = Note.chroma(fk) ?? 0
    const capo = (rootChroma - fkChroma + 12) % 12
    if (capo >= 1 && capo <= 7) {
      suggestions.push({ capo, playedKey: fk })
    }
  }
  return suggestions.sort((a, b) => a.capo - b.capo).slice(0, 3)
}

/** Generate fallback playable midi notes for a chord symbol if no guitar voicing is selected */
export function getFallbackChordMidi(chordSymbol: string): number[] {
  const info = getChordInfo(chordSymbol)
  if (info.notes.length === 0) return [48, 52, 55]
  const rootChroma = Note.chroma(info.notes[0]) ?? 0
  const rootMidi = rootChroma >= 4 ? 36 + rootChroma : 48 + rootChroma
  const result = [rootMidi]
  for (let i = 1; i < info.notes.length; i++) {
    const c = Note.chroma(info.notes[i]) ?? 0
    let midi = rootMidi + ((c - rootChroma + 12) % 12)
    if (midi <= result[result.length - 1]) midi += 12
    result.push(midi)
  }
  return result
}

/**
 * Flip a chord symbol cleanly between Major and Minor quality (preserving slash bass).
 * Examples: C <-> Cm, Cmaj7/C7 <-> Cm7, Cadd9 <-> Cmadd9, G/B <-> Gm/B.
 */
export function toggleChordMajorMinor(symbol: string): string {
  const trimmed = symbol.trim()
  const slashIdx = trimmed.indexOf('/')
  const mainPart = slashIdx >= 0 ? trimmed.slice(0, slashIdx) : trimmed
  const bassPart = slashIdx >= 0 ? trimmed.slice(slashIdx) : ''

  const match = mainPart.match(/^([A-G][#b]?)(.*)$/)
  if (!match) return symbol

  const root = match[1]
  const suffix = match[2]

  let nextSuffix: string
  if (suffix === '') nextSuffix = 'm'
  else if (suffix === 'm') nextSuffix = ''
  else if (suffix === 'maj7' || suffix === 'M7' || suffix === '7') nextSuffix = 'm7'
  else if (suffix === 'm7') nextSuffix = 'maj7'
  else if (suffix === 'maj9' || suffix === '9') nextSuffix = 'm9'
  else if (suffix === 'm9') nextSuffix = 'maj9'
  else if (suffix === 'add9') nextSuffix = 'madd9'
  else if (suffix === 'madd9') nextSuffix = 'add9'
  else if (suffix === '6') nextSuffix = 'm6'
  else if (suffix === 'm6') nextSuffix = '6'
  else if (suffix === 'm(maj7)' || suffix === 'm11') nextSuffix = 'maj7'
  else if (suffix === 'm7b5' || suffix === 'dim' || suffix === 'dim7') nextSuffix = ''
  else if (suffix.startsWith('maj')) nextSuffix = 'm7'
  else if (suffix.startsWith('m')) nextSuffix = suffix.slice(1)
  else nextSuffix = 'm'

  return `${root}${nextSuffix}${bassPart}`
}

const COMMON_SEARCH_SUFFIXES = [
  '',
  'm',
  '7',
  'maj7',
  'm7',
  'add9',
  'sus4',
  'sus2',
  '6',
  'm6',
  '9',
  'maj9',
  'm9',
  'm7b5',
  'dim7',
  'dim',
  'aug',
  '5',
  '7sus4',
  '6/9',
  'm(maj7)',
  '7b9',
  '7#9',
  'maj7#11',
] as const

/** Suggest valid guitar chord symbols from a user's quick search query (case-insensitive) */
export function searchChordSuggestions(rawQuery: string, limit = 8): string[] {
  const q = rawQuery.trim()
  if (!q) return []

  const slashIdx = q.indexOf('/')
  const mainRaw = slashIdx >= 0 ? q.slice(0, slashIdx) : q
  const bassRaw = slashIdx >= 0 ? q.slice(slashIdx + 1) : ''

  const match = mainRaw.match(/^([a-gA-G][#b]?)(.*)$/)
  if (!match) return []

  const root = match[1][0].toUpperCase() + match[1].slice(1)
  const rest = match[2]
  const normalizedBass =
    bassRaw.length > 0 ? bassRaw[0].toUpperCase() + bassRaw.slice(1) : ''
  const normalizedExact =
    slashIdx >= 0
      ? normalizedBass
        ? `${root}${rest}/${normalizedBass}`
        : `${root}${rest}`
      : `${root}${rest}`

  const results: string[] = []
  const seen = new Set<string>()
  const pushIfValid = (sym: string) => {
    if (seen.has(sym)) return
    const info = getChordInfo(sym)
    if (info.notes.length > 0) {
      seen.add(sym)
      results.push(sym)
    }
  }

  // Exact match first if valid
  pushIfValid(normalizedExact)

  // If user isn't typing a slash bass, suggest matching common qualities
  if (slashIdx < 0) {
    const lowerRest = rest.toLowerCase()
    for (const sfx of COMMON_SEARCH_SUFFIXES) {
      if (results.length >= limit) break
      if (lowerRest === '' || sfx.toLowerCase().startsWith(lowerRest)) {
        pushIfValid(`${root}${sfx}`)
      }
    }
  }

  return results.slice(0, limit)
}

export interface DetectedKeyResult {
  rootKey: RootKey
  mode: Mode
  score: number
}

/**
 * Automatically detect the most likely musical key (RootKey + Mode)
 * from a list of chord symbols using diatonic function matching,
 * scale-tone coverage, and tonic start/end cadence heuristics.
 */
export function detectKeyFromChords(
  chordSymbols: string[],
): DetectedKeyResult | null {
  const parsedChords = chordSymbols
    .map((sym) => {
      const info = getChordInfo(sym)
      if (info.notes.length === 0 || !info.root) return null
      const rootChroma = Note.chroma(info.root)
      if (rootChroma === undefined) return null
      return {
        symbol: sym,
        rootChroma,
        quality: info.quality,
        chromas: info.chromas,
        isDominant7: /7(?!.*maj)/i.test(sym) && info.quality === 'Major',
      }
    })
    .filter((c): c is NonNullable<typeof c> => c !== null)

  if (parsedChords.length === 0) return null

  const modes: Mode[] = ['major', 'minor', 'harmonicMinor']
  let best: DetectedKeyResult | null = null

  for (const candidateRoot of ROOT_KEYS) {
    const rootKeyChroma = Note.chroma(candidateRoot) ?? 0
    for (const candidateMode of modes) {
      const scaleChromas = new Set(getKeyScaleNotes(candidateRoot, candidateMode).chromas)
      const diatonicTriads = getDiatonicChords(candidateRoot, candidateMode, 'triad')
      const diatonicMap = new Map<
        number,
        { degreeIndex: number; quality: string }
      >()
      for (const dc of diatonicTriads) {
        const c = Note.chroma(dc.root)
        if (c !== undefined) {
          diatonicMap.set(c, {
            degreeIndex: dc.degreeIndex,
            quality: getChordInfo(dc.symbol).quality,
          })
        }
      }

      let score = 0
      let hasHarmonicLeadingToneDom = false

      parsedChords.forEach((ch, idx) => {
        const inScaleCount = ch.chromas.filter((c) => scaleChromas.has(c)).length
        const outScaleCount = ch.chromas.length - inScaleCount
        score += (inScaleCount / Math.max(1, ch.chromas.length)) * 2.2 - outScaleCount * 1.4

        const dia = diatonicMap.get(ch.rootChroma)
        if (dia) {
          if (dia.quality === ch.quality) {
            score += 4
            if (dia.degreeIndex === 0) score += 1.4
            if (dia.degreeIndex === 4) {
              score += 1.0
              if (candidateMode === 'harmonicMinor' && ch.quality === 'Major') {
                hasHarmonicLeadingToneDom = true
              }
            }
            if (dia.degreeIndex === 3) score += 0.5
          } else if (
            candidateMode === 'minor' &&
            dia.degreeIndex === 4 &&
            ch.quality === 'Major'
          ) {
            // V or V7 borrowed from harmonic minor is very common in minor keys
            score += 2.2
          } else {
            score += 0.6
          }
        }

        // First & last chord tonic resolution heuristic
        const isFirst = idx === 0
        const isLast = idx === parsedChords.length - 1
        if ((isFirst || isLast) && ch.rootChroma === rootKeyChroma) {
          const expectedTonicQuality =
            candidateMode === 'major' ? 'Major' : 'Minor'
          if (ch.quality === expectedTonicQuality) {
            score += isFirst ? 2.4 : 2.6
          }
        }

        // Cadence bonus: V -> I or V7 -> I
        if (idx > 0) {
          const prev = parsedChords[idx - 1]
          const prevRel = (prev.rootChroma - rootKeyChroma + 12) % 12
          if (
            prevRel === 7 &&
            prev.quality === 'Major' &&
            ch.rootChroma === rootKeyChroma
          ) {
            score += 2.2
          }
        }
      })

      // Prefer natural minor over harmonicMinor unless V (major) is actually present
      if (candidateMode === 'harmonicMinor' && !hasHarmonicLeadingToneDom) {
        score -= 1.8
      }

      if (!best || score > best.score) {
        best = { rootKey: candidateRoot, mode: candidateMode, score }
      }
    }
  }

  return best
}
