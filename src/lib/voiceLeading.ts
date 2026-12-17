import type { ProgressionSlot } from '../components/ProgressionBar'
import { transposeChordSymbol, type TuningId } from './musicTheory'
import { buildCustomVoicing, getGuitarVoicings } from './voicings'

export interface VoiceLeadingOptions {
  capo: number
  tuningId: TuningId
  preferFlats: boolean
}

export interface VoiceLeadingResult {
  slots: ProgressionSlot[]
  beforeAverageFretMovement: number
  afterAverageFretMovement: number
}

interface Candidate {
  index: number
  fretCenter: number | null
  topMidi: number | null
  midiNotes: number[]
}

const COMMON_TONE_REWARD = 2

function candidatesForSlot(
  slot: ProgressionSlot,
  { capo, tuningId, preferFlats }: VoiceLeadingOptions,
): Candidate[] {
  if (slot.customFrets) {
    const voicing = buildCustomVoicing(slot.customFrets, tuningId)
    const playedFrets = voicing.frets.filter(
      (fret): fret is number => fret !== null,
    )
    return [
      {
        index: slot.voicingIndex ?? 0,
        fretCenter: playedFrets.length
          ? playedFrets.reduce((sum, fret) => sum + fret, 0) / playedFrets.length
          : null,
        topMidi: voicing.midiNotes.length
          ? Math.max(...voicing.midiNotes) + capo
          : null,
        midiNotes: voicing.midiNotes.map((midi) => midi + capo),
      },
    ]
  }
  const shape = transposeChordSymbol(slot.symbol, -capo, preferFlats)
  const { voicings } = getGuitarVoicings(
    shape,
    slot.voicingFilter ?? 'all',
    slot.positionLock ?? 'free',
    tuningId,
    slot.stringSetFilter ?? 'all',
  )
  return voicings.map((voicing, index) => {
    const playedFrets = voicing.frets.filter(
      (fret): fret is number => fret !== null,
    )
    return {
      index,
      fretCenter: playedFrets.length
        ? playedFrets.reduce((sum, fret) => sum + fret, 0) / playedFrets.length
        : null,
      topMidi: voicing.midiNotes.length
        ? Math.max(...voicing.midiNotes) + capo
        : null,
      midiNotes: voicing.midiNotes.map((midi) => midi + capo),
    }
  })
}

function averageFretMovement(candidates: Candidate[][], indices: number[]): number {
  if (indices.length < 2) return 0
  let distance = 0
  let transitions = 0
  for (let i = 1; i < indices.length; i++) {
    const previous = candidates[i - 1][indices[i - 1]]
    const current = candidates[i][indices[i]]
    if (previous?.fretCenter === null || current?.fretCenter === null) continue
    if (previous && current) {
      distance += Math.abs(current.fretCenter - previous.fretCenter)
      transitions++
    }
  }
  return transitions ? distance / transitions : 0
}

function transitionCost(previous: Candidate, current: Candidate): number {
  const fretMovement =
    previous.fretCenter === null || current.fretCenter === null
      ? 0
      : Math.abs(current.fretCenter - previous.fretCenter)
  const topNoteJump =
    previous.topMidi === null || current.topMidi === null
      ? 0
      : Math.abs(current.topMidi - previous.topMidi)
  const commonTones = previous.midiNotes.filter((note) =>
    current.midiNotes.includes(note),
  ).length
  return fretMovement + topNoteJump - commonTones * COMMON_TONE_REWARD
}

/** Pick the globally smoothest available voicing for each chord in a progression. */
export function optimizeProgressionVoiceLeading(
  slots: ProgressionSlot[],
  options: VoiceLeadingOptions,
): VoiceLeadingResult {
  const candidates = slots.map((slot) => {
    const choices = candidatesForSlot(slot, options)
    return choices.length
      ? choices
      : [{ index: slot.voicingIndex ?? 0, fretCenter: null, topMidi: null, midiNotes: [] }]
  })
  const beforeAverageFretMovement = averageFretMovement(
    candidates,
    candidates.map((choices, i) => {
      const index = slots[i].voicingIndex ?? 0
      return choices.length > 1 ? index % choices.length : 0
    }),
  )

  if (slots.length < 2) {
    return {
      slots: slots.map((slot) => ({ ...slot })),
      beforeAverageFretMovement,
      afterAverageFretMovement: beforeAverageFretMovement,
    }
  }

  const costs: number[][] = candidates.map((choices) =>
    choices.map(() => Number.POSITIVE_INFINITY),
  )
  const previousIndices: number[][] = candidates.map((choices) =>
    choices.map(() => -1),
  )
  // Anchor slot 0 to the user's currently chosen voicing (e.g. a high-fret shape)
  // so every subsequent chord voice-leads smoothly from that starting position.
  const firstSlotChoiceCount = candidates[0].length
  const anchoredFirstIdx =
    firstSlotChoiceCount > 0
      ? Math.max(0, (slots[0].voicingIndex ?? 0) % firstSlotChoiceCount)
      : 0
  costs[0] = candidates[0].map((_, idx) =>
    idx === anchoredFirstIdx ? 0 : Number.POSITIVE_INFINITY,
  )

  for (let slotIndex = 1; slotIndex < candidates.length; slotIndex++) {
    candidates[slotIndex].forEach((current, currentIndex) => {
      candidates[slotIndex - 1].forEach((previous, previousIndex) => {
        const cost =
          costs[slotIndex - 1][previousIndex] +
          transitionCost(previous, current)
        if (cost < costs[slotIndex][currentIndex]) {
          costs[slotIndex][currentIndex] = cost
          previousIndices[slotIndex][currentIndex] = previousIndex
        }
      })
    })
  }

  const path = new Array<number>(slots.length)
  path[slots.length - 1] = costs[slots.length - 1].reduce(
    (bestIndex, cost, index, all) => (cost < all[bestIndex] ? index : bestIndex),
    0,
  )
  for (let i = slots.length - 1; i > 0; i--) {
    path[i - 1] = previousIndices[i][path[i]]
  }

  const optimizedSlots = slots.map((slot, i) => ({
    ...slot,
    voicingIndex: candidates[i][path[i]]?.index ?? slot.voicingIndex ?? 0,
  }))

  return {
    slots: optimizedSlots,
    beforeAverageFretMovement,
    afterAverageFretMovement: averageFretMovement(candidates, path),
  }
}
