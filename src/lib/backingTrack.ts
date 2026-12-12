import { Note } from 'tonal'
import { getChordInfo } from './musicTheory'

export type DrumStyle =
  | 'off'
  | 'pop_rock'
  | 'synth_pop'
  | 'funk'
  | 'neosoul'
  | 'jazz_swing'
  | 'bossa'
  | 'lofi'
  | 'disco'
  | 'waltz'

export type BassStyle = 'off' | 'root' | 'walking' | 'synth_8th' | 'funk_octave'

export type DrumPiece = 'kick' | 'snare' | 'hat' | 'open_hat' | 'ride' | 'rim' | 'clap'

export interface DrumHitEvent {
  /** Sub-beat offset within the current beat (0 <= offset < 1) */
  offsetBeats: number
  piece: DrumPiece
  velocity: number
}

export interface BassHitEvent {
  offsetBeats: number
  midi: number
  durationBeats: number
  velocity: number
}

/**
 * Return studio drum hits for a single beat (beatInBar: 0..barLength-1).
 * Works seamlessly across 4/4, 3/4, and 6/8 progressions.
 */
export function getDrumHitsForBeat(
  style: DrumStyle,
  beatInBar: number,
  barLength: number,
): DrumHitEvent[] {
  if (style === 'off') return []
  const b = ((beatInBar % barLength) + barLength) % barLength

  if (style === 'pop_rock') {
    const hits: DrumHitEvent[] = [
      { offsetBeats: 0, piece: 'hat', velocity: b % 2 === 0 ? 0.58 : 0.44 },
      { offsetBeats: 0.5, piece: 'hat', velocity: 0.36 },
    ]
    if (b === 0 || (barLength >= 4 && b === 2)) {
      hits.push({ offsetBeats: 0, piece: 'kick', velocity: b === 0 ? 0.94 : 0.82 })
    }
    if (b === 1 || (barLength >= 4 && b === 3)) {
      hits.push({ offsetBeats: 0, piece: 'snare', velocity: 0.84 })
    }
    return hits
  }

  if (style === 'synth_pop') {
    // Driving 80s / modern Synth Pop: four-on-the-floor kick, snare + clap on 2 & 4, crisp 16th hats
    const hits: DrumHitEvent[] = [
      { offsetBeats: 0, piece: 'kick', velocity: b === 0 ? 0.95 : 0.84 },
      { offsetBeats: 0, piece: 'hat', velocity: 0.44 },
      { offsetBeats: 0.25, piece: 'hat', velocity: 0.26 },
      { offsetBeats: 0.5, piece: b % 2 === 1 ? 'open_hat' : 'hat', velocity: 0.52 },
      { offsetBeats: 0.75, piece: 'hat', velocity: 0.3 },
    ]
    if (b === 1 || (barLength >= 4 && b === 3)) {
      hits.push({ offsetBeats: 0, piece: 'snare', velocity: 0.86 })
      hits.push({ offsetBeats: 0.01, piece: 'clap', velocity: 0.72 })
    }
    return hits
  }

  if (style === 'funk') {
    // Tight syncopated 16th-note Funk groove with ghost snares & open hi-hat accents
    const hits: DrumHitEvent[] = [
      { offsetBeats: 0, piece: 'hat', velocity: 0.56 },
      { offsetBeats: 0.25, piece: 'hat', velocity: 0.26 },
      { offsetBeats: 0.5, piece: b === 3 ? 'open_hat' : 'hat', velocity: 0.5 },
      { offsetBeats: 0.75, piece: 'hat', velocity: 0.3 },
    ]
    if (b === 0) {
      hits.push({ offsetBeats: 0, piece: 'kick', velocity: 0.95 })
      hits.push({ offsetBeats: 0.75, piece: 'kick', velocity: 0.68 })
    } else if (b === 1) {
      hits.push({ offsetBeats: 0, piece: 'snare', velocity: 0.88 })
      hits.push({ offsetBeats: 0.75, piece: 'snare', velocity: 0.28 }) // ghost note
    } else if (b === 2) {
      hits.push({ offsetBeats: 0.25, piece: 'snare', velocity: 0.26 }) // ghost note
      hits.push({ offsetBeats: 0.5, piece: 'kick', velocity: 0.86 })
    } else {
      hits.push({ offsetBeats: 0, piece: 'snare', velocity: 0.86 })
      hits.push({ offsetBeats: 0.5, piece: 'kick', velocity: 0.62 })
    }
    return hits
  }

  if (style === 'neosoul') {
    // Laid-back Neo-Soul / R&B pocket with slightly swung hats & syncopated kick
    const hits: DrumHitEvent[] = [
      { offsetBeats: 0, piece: 'hat', velocity: 0.42 },
      { offsetBeats: 0.58, piece: 'hat', velocity: 0.3 },
    ]
    if (b === 0) {
      hits.push({ offsetBeats: 0, piece: 'kick', velocity: 0.92 })
    } else if (b === 1) {
      hits.push({ offsetBeats: 0.03, piece: 'snare', velocity: 0.76 })
      hits.push({ offsetBeats: 0.03, piece: 'rim', velocity: 0.55 })
    } else if (b === 2) {
      hits.push({ offsetBeats: 0.55, piece: 'kick', velocity: 0.78 })
      hits.push({ offsetBeats: 0.82, piece: 'kick', velocity: 0.58 })
    } else {
      hits.push({ offsetBeats: 0.03, piece: 'snare', velocity: 0.74 })
      hits.push({ offsetBeats: 0.6, piece: 'open_hat', velocity: 0.35 })
    }
    return hits
  }

  if (style === 'disco') {
    // Classic Disco four-on-the-floor + off-beat open hi-hat + clap
    const hits: DrumHitEvent[] = [
      { offsetBeats: 0, piece: 'kick', velocity: b === 0 ? 0.94 : 0.85 },
      { offsetBeats: 0, piece: 'hat', velocity: 0.34 },
      { offsetBeats: 0.5, piece: 'open_hat', velocity: 0.62 },
    ]
    if (b === 1 || (barLength >= 4 && b === 3)) {
      hits.push({ offsetBeats: 0, piece: 'snare', velocity: 0.78 })
      hits.push({ offsetBeats: 0, piece: 'clap', velocity: 0.76 })
    }
    return hits
  }

  if (style === 'jazz_swing') {
    // Classic Spang-a-Lang jazz ride pattern + hi-hat chick on 2 & 4
    const hits: DrumHitEvent[] = [
      { offsetBeats: 0, piece: 'ride', velocity: b % 2 === 0 ? 0.65 : 0.72 },
    ]
    if (b % 2 === 1) {
      hits.push({ offsetBeats: 0, piece: 'hat', velocity: 0.58 })
      hits.push({ offsetBeats: 0.66, piece: 'ride', velocity: 0.48 })
    }
    if (b === 0) {
      hits.push({ offsetBeats: 0, piece: 'kick', velocity: 0.45 })
    }
    return hits
  }

  if (style === 'bossa') {
    const hits: DrumHitEvent[] = [
      { offsetBeats: 0, piece: 'hat', velocity: 0.38 },
      { offsetBeats: 0.5, piece: 'hat', velocity: 0.28 },
    ]
    if (b === 0 || b === 2) {
      hits.push({ offsetBeats: 0, piece: 'kick', velocity: 0.84 })
      hits.push({ offsetBeats: 0.75, piece: 'kick', velocity: 0.6 })
    }
    if (b === 0 || b === 2) {
      hits.push({ offsetBeats: 0, piece: 'rim', velocity: 0.82 })
    }
    if (b === 1) {
      hits.push({ offsetBeats: 0.5, piece: 'rim', velocity: 0.78 })
    }
    if (b === 3) {
      hits.push({ offsetBeats: 0.5, piece: 'rim', velocity: 0.74 })
    }
    return hits
  }

  if (style === 'lofi') {
    const hits: DrumHitEvent[] = [
      { offsetBeats: 0, piece: 'hat', velocity: 0.32 },
      { offsetBeats: 0.58, piece: 'hat', velocity: 0.24 },
    ]
    if (b === 0) {
      hits.push({ offsetBeats: 0, piece: 'kick', velocity: 0.88 })
    }
    if (b === 1 || b === 3) {
      hits.push({ offsetBeats: 0, piece: 'snare', velocity: 0.64 })
    }
    if (b === 2) {
      hits.push({ offsetBeats: 0.5, piece: 'kick', velocity: 0.74 })
    }
    return hits
  }

  // Waltz (3/4 or 6/8 feel)
  const hits: DrumHitEvent[] = [
    { offsetBeats: 0, piece: 'ride', velocity: b === 0 ? 0.68 : 0.48 },
  ]
  if (b === 0) {
    hits.push({ offsetBeats: 0, piece: 'kick', velocity: 0.82 })
  } else {
    hits.push({ offsetBeats: 0, piece: 'hat', velocity: 0.44 })
  }
  return hits
}

function getBassRootMidi(chordSymbol: string): number {
  const info = getChordInfo(chordSymbol)
  const rootName = info.root || 'C'
  const chroma = Note.chroma(rootName) ?? 0
  // Keep bass in C2..B2 (MIDI 36..47) so it punches clearly on laptop/phone speakers
  return 36 + chroma
}

/**
 * Return MIDI note for Auto Bass on a given beat within a slot (legacy single-note helper).
 */
export function getBassMidiForBeat(
  style: BassStyle,
  chordSymbol: string,
  nextChordSymbol: string | null,
  beatInSlot: number,
  slotBeats: number,
): number | null {
  const hits = getBassHitsForBeat(style, chordSymbol, nextChordSymbol, beatInSlot, slotBeats)
  return hits[0]?.midi ?? null
}

/**
 * Return rhythmic Bass hit events (with sub-beat offsets and full musical sustain durations).
 */
export function getBassHitsForBeat(
  style: BassStyle,
  chordSymbol: string,
  nextChordSymbol: string | null,
  beatInSlot: number,
  slotBeats: number,
): BassHitEvent[] {
  if (style === 'off') return []
  const rootMidi = getBassRootMidi(chordSymbol)

  if (style === 'root') {
    if (beatInSlot === 0) {
      const holdBeats = slotBeats >= 4 ? 2.0 : Math.max(1.0, slotBeats)
      return [{ offsetBeats: 0, midi: rootMidi, durationBeats: holdBeats * 0.96, velocity: 0.9 }]
    }
    if (slotBeats >= 4 && beatInSlot === 2) {
      const holdBeats = Math.max(1.0, slotBeats - 2)
      return [{ offsetBeats: 0, midi: rootMidi + 7, durationBeats: holdBeats * 0.94, velocity: 0.82 }]
    }
    if (slotBeats >= 6 && beatInSlot === 4) {
      return [{ offsetBeats: 0, midi: rootMidi, durationBeats: (slotBeats - 4) * 0.94, velocity: 0.84 }]
    }
    return []
  }

  if (style === 'synth_8th') {
    // Driving Synth Pop 8th-note bass pulse (root + occasional octave lift on off-beat)
    const isLastBeat = beatInSlot === slotBeats - 1
    return [
      { offsetBeats: 0, midi: rootMidi, durationBeats: 0.48, velocity: 0.9 },
      {
        offsetBeats: 0.5,
        midi: isLastBeat ? rootMidi + 12 : rootMidi,
        durationBeats: 0.48,
        velocity: isLastBeat ? 0.82 : 0.74,
      },
    ]
  }

  if (style === 'funk_octave') {
    // Syncopated Funk octave & 5th bass groove
    const cycle = beatInSlot % 4
    if (cycle === 0) {
      return [
        { offsetBeats: 0, midi: rootMidi, durationBeats: 0.72, velocity: 0.94 },
        { offsetBeats: 0.75, midi: rootMidi + 12, durationBeats: 0.35, velocity: 0.8 },
      ]
    }
    if (cycle === 1) {
      return [{ offsetBeats: 0.5, midi: rootMidi, durationBeats: 0.48, velocity: 0.84 }]
    }
    if (cycle === 2) {
      return [
        { offsetBeats: 0, midi: rootMidi + 7, durationBeats: 0.48, velocity: 0.82 },
        { offsetBeats: 0.5, midi: rootMidi + 12, durationBeats: 0.48, velocity: 0.86 },
      ]
    }
    const approach =
      nextChordSymbol && getBassRootMidi(nextChordSymbol) !== rootMidi
        ? getBassRootMidi(nextChordSymbol) > rootMidi
          ? getBassRootMidi(nextChordSymbol) - 1
          : getBassRootMidi(nextChordSymbol) + 1
        : rootMidi + 10
    return [{ offsetBeats: 0.5, midi: approach, durationBeats: 0.48, velocity: 0.82 }]
  }

  // Walking bass: quarter-note melodic bass line with smooth full-beat sustain
  if (beatInSlot === 0) {
    return [{ offsetBeats: 0, midi: rootMidi, durationBeats: 0.96, velocity: 0.88 }]
  }

  const info = getChordInfo(chordSymbol)
  const isMinor = info.quality === 'Minor' || info.quality === 'Diminished'
  const thirdOffset = isMinor ? 3 : 4
  const fifthOffset = info.quality === 'Diminished' ? 6 : 7

  if (beatInSlot === slotBeats - 1 && nextChordSymbol) {
    const nextRoot = getBassRootMidi(nextChordSymbol)
    if (nextRoot !== rootMidi) {
      const approach = nextRoot > rootMidi ? nextRoot - 1 : nextRoot + 1
      return [{ offsetBeats: 0, midi: approach, durationBeats: 0.96, velocity: 0.84 }]
    }
    return [{ offsetBeats: 0, midi: rootMidi + 7, durationBeats: 0.96, velocity: 0.84 }]
  }

  const cycle = beatInSlot % 4
  const noteMidi =
    cycle === 1
      ? rootMidi + thirdOffset
      : cycle === 2
        ? rootMidi + fifthOffset
        : rootMidi + (isMinor ? 10 : 9)
  return [{ offsetBeats: 0, midi: noteMidi, durationBeats: 0.96, velocity: 0.84 }]
}
