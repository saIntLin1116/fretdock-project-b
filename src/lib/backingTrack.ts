import { Note } from 'tonal'
import { getChordInfo } from './musicTheory'

export type DrumStyle = 'off' | 'pop_rock' | 'jazz_swing' | 'bossa' | 'lofi' | 'waltz'
export type BassStyle = 'off' | 'root' | 'walking'
export type DrumPiece = 'kick' | 'snare' | 'hat' | 'ride' | 'rim'

export interface DrumHitEvent {
  /** Sub-beat offset within the current beat (0 <= offset < 1) */
  offsetBeats: number
  piece: DrumPiece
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
      { offsetBeats: 0, piece: 'hat', velocity: b % 2 === 0 ? 0.55 : 0.42 },
      { offsetBeats: 0.5, piece: 'hat', velocity: 0.35 },
    ]
    if (b === 0 || (barLength >= 4 && b === 2)) {
      hits.push({ offsetBeats: 0, piece: 'kick', velocity: b === 0 ? 0.92 : 0.8 })
    }
    if (b === 1 || (barLength >= 4 && b === 3)) {
      hits.push({ offsetBeats: 0, piece: 'snare', velocity: 0.82 })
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
      { offsetBeats: 0, piece: 'hat', velocity: 0.36 },
      { offsetBeats: 0.5, piece: 'hat', velocity: 0.28 },
    ]
    if (b === 0 || b === 2) {
      hits.push({ offsetBeats: 0, piece: 'kick', velocity: 0.82 })
      hits.push({ offsetBeats: 0.75, piece: 'kick', velocity: 0.58 })
    }
    if (b === 0 || b === 2) {
      hits.push({ offsetBeats: 0, piece: 'rim', velocity: 0.68 })
    }
    if (b === 1) {
      hits.push({ offsetBeats: 0.5, piece: 'rim', velocity: 0.64 })
    }
    if (b === 3) {
      hits.push({ offsetBeats: 0.5, piece: 'rim', velocity: 0.6 })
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
      hits.push({ offsetBeats: 0, piece: 'snare', velocity: 0.62 })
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
 * Return MIDI note for Auto Bass on a given beat within a slot (or null if resting).
 */
export function getBassMidiForBeat(
  style: BassStyle,
  chordSymbol: string,
  nextChordSymbol: string | null,
  beatInSlot: number,
  slotBeats: number,
): number | null {
  if (style === 'off') return null
  const rootMidi = getBassRootMidi(chordSymbol)

  if (style === 'root') {
    if (beatInSlot === 0) return rootMidi
    if (slotBeats >= 4 && beatInSlot === 2) return rootMidi + 7 // 5th bounce
    if (slotBeats >= 6 && beatInSlot === 3) return rootMidi
    return null
  }

  // Walking bass: quarter-note melodic bass line connecting to next chord's root
  if (beatInSlot === 0) return rootMidi

  const info = getChordInfo(chordSymbol)
  const isMinor = info.quality === 'Minor' || info.quality === 'Diminished'
  const thirdOffset = isMinor ? 3 : 4
  const fifthOffset = info.quality === 'Diminished' ? 6 : 7

  // On the last beat of the slot, play a chromatic approach note into the next chord's root
  if (beatInSlot === slotBeats - 1 && nextChordSymbol) {
    const nextRoot = getBassRootMidi(nextChordSymbol)
    if (nextRoot !== rootMidi) {
      const approach = nextRoot > rootMidi ? nextRoot - 1 : nextRoot + 1
      return approach
    }
    return rootMidi + 7
  }

  const cycle = beatInSlot % 4
  if (cycle === 1) return rootMidi + thirdOffset
  if (cycle === 2) return rootMidi + fifthOffset
  return rootMidi + (isMinor ? 10 : 9)
}
