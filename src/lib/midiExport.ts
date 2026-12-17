import type { ProgressionSlot } from '../components/ProgressionBar'
import {
  getFallbackChordMidi,
  transposeChordSymbol,
  type TuningId,
} from './musicTheory'
import {
  createMultiChordArpState,
  resolveSlotRhythmEvents,
  type RhythmEvent,
  type RhythmId,
  type TimeSignature,
} from './rhythms'
import { getCustomFretsSoundingMidi, getGuitarVoicings } from './voicings'
import {
  getBassMidiForBeat,
  getDrumHitsForBeat,
  type BassStyle,
  type DrumPiece,
  type DrumStyle,
} from './backingTrack'

/** Encode an integer as MIDI Variable-Length Quantity (VLQ) */
function encodeVLQ(value: number): number[] {
  let v = Math.max(0, Math.floor(value))
  const bytes: number[] = [v & 0x7f]
  v >>= 7
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80)
    v >>= 7
  }
  return bytes
}

function uint32BE(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]
}

function uint16BE(n: number): number[] {
  return [(n >>> 8) & 0xff, n & 0xff]
}

interface ScheduledMidiNote {
  startTick: number
  endTick: number
  note: number
  velocity: number
}

function expandEventToNotes(
  midiNotes: number[],
  ev: RhythmEvent,
  startTick: number,
  tpq: number,
): ScheduledMidiNote[] {
  if (midiNotes.length === 0) return []
  const durTicks = Math.max(24, Math.round(ev.durationBeats * tpq))
  const vel = Math.round(Math.min(120, Math.max(35, ev.intensity * 96)))
  const out: ScheduledMidiNote[] = []

  const pushStaggered = (
    notes: number[],
    staggerTicks: number,
    duration: number,
    baseVel: number,
  ) => {
    notes.forEach((n, idx) => {
      const s = startTick + idx * staggerTicks
      out.push({
        startTick: s,
        endTick: s + duration,
        note: Math.max(0, Math.min(127, n)),
        velocity: Math.max(30, baseVel - idx * 2),
      })
    })
  }

  switch (ev.action) {
    case 'down':
      pushStaggered(midiNotes, 14, durTicks, vel)
      break
    case 'up': {
      const top = midiNotes.slice(-Math.min(4, midiNotes.length)).reverse()
      pushStaggered(top, 11, durTicks, Math.round(vel * 0.85))
      break
    }
    case 'mute': {
      const top = midiNotes.slice(-Math.min(4, midiNotes.length))
      pushStaggered(top, 6, 36, Math.round(vel * 0.55))
      break
    }
    case 'bass':
      pushStaggered([midiNotes[0]], 0, durTicks, vel)
      break
    case 'pluck': {
      const target = midiNotes.length > 4 ? midiNotes.slice(1) : midiNotes
      pushStaggered(target, 4, durTicks, vel)
      break
    }
    case 'arp': {
      const idx = (ev.arpIndex ?? 0) % midiNotes.length
      pushStaggered([midiNotes[idx]], 0, durTicks, vel)
      break
    }
  }

  return out
}

export interface MidiExportOptions {
  slots: ProgressionSlot[]
  bpm: number
  timeSignature?: TimeSignature
  rhythmId: RhythmId
  capo: number
  tuningId: TuningId
  preferFlats: boolean
  drumStyle?: DrumStyle
  bassStyle?: BassStyle
  filename?: string
}

/** Build a Standard MIDI File (SMF Format 1) with separate backing tracks. */
export function buildProgressionMidi(options: MidiExportOptions): Uint8Array {
  const {
    slots,
    bpm,
    rhythmId,
    capo,
    tuningId,
    preferFlats,
    drumStyle = 'off',
    bassStyle = 'off',
  } = options
  const timeSignature: TimeSignature = options.timeSignature ?? '4/4'
  const TPQ = 480
  const ticksPerBeat = timeSignature === '6/8' ? TPQ / 2 : TPQ
  const barStep =
    timeSignature === '3/4'
      ? 3
      : timeSignature === '6/8'
        ? rhythmId === 'one_strum' ? 6 : 3
        : 4
  const arpFlowState = createMultiChordArpState()
  const guitarNotes: ScheduledMidiNote[] = []
  const bassNotes: ScheduledMidiNote[] = []
  const drumNotes: ScheduledMidiNote[] = []
  const drumBarLength = timeSignature === '3/4' ? 3 : timeSignature === '6/8' ? 6 : 4
  const gmDrumNotes: Record<DrumPiece, number> = {
    kick: 36,
    snare: 38,
    hat: 42,
    open_hat: 46,
    ride: 51,
    rim: 37,
    clap: 39,
  }
  let cursorBeats = 0

  for (let slotIndex = 0; slotIndex < slots.length; slotIndex++) {
    const slot = slots[slotIndex]
    const slotBeats = slot.beats ?? 2
    let midiNotes: number[]
    if (slot.customFrets) {
      const customMidis = getCustomFretsSoundingMidi(slot.customFrets, tuningId, capo)
      midiNotes =
        customMidis.length > 0 ? customMidis : getFallbackChordMidi(slot.symbol)
    } else {
      const shapeSym = transposeChordSymbol(slot.symbol, -capo, preferFlats)
      const voicings = getGuitarVoicings(
        shapeSym,
        slot.voicingFilter ?? 'all',
        slot.positionLock ?? 'free',
        tuningId,
        slot.stringSetFilter ?? 'all',
      ).voicings
      const voicing = voicings[slot.voicingIndex ?? 0] ?? voicings[0]
      midiNotes = voicing?.midiNotes.length
        ? voicing.midiNotes.map((midi) => midi + capo)
        : getFallbackChordMidi(slot.symbol)
    }
    const slotEndTick = Math.round((cursorBeats + slotBeats) * ticksPerBeat)
    const slotEvents = resolveSlotRhythmEvents(
      rhythmId,
      midiNotes,
      slotIndex,
      slotBeats,
      barStep,
      arpFlowState,
    )
    for (const event of slotEvents) {
      const startTick = Math.round((cursorBeats + event.offsetBeats) * ticksPerBeat)
      for (const note of expandEventToNotes(midiNotes, event, startTick, ticksPerBeat)) {
        guitarNotes.push({
          ...note,
          endTick: Math.min(note.endTick, Math.max(note.startTick + 24, slotEndTick - 8)),
        })
      }
    }

    if (bassStyle !== 'off' || drumStyle !== 'off') {
      const nextChord = slots[slotIndex + 1]?.symbol ?? null
      for (let beat = 0; beat < slotBeats; beat++) {
        const absoluteBeat = cursorBeats + beat
        const beatTick = Math.round(absoluteBeat * ticksPerBeat)
        if (bassStyle !== 'off') {
          const midi = getBassMidiForBeat(bassStyle, slot.symbol, nextChord, beat, slotBeats)
          if (midi !== null) {
            const durationBeats = bassStyle === 'walking' ? 0.92 : 1.75
            bassNotes.push({
              startTick: beatTick,
              endTick: Math.min(
                beatTick + Math.round(durationBeats * ticksPerBeat),
                Math.max(beatTick + 24, slotEndTick - 8),
              ),
              note: Math.max(0, Math.min(127, midi)),
              velocity: 92,
            })
          }
        }
        if (drumStyle !== 'off') {
          const hits = getDrumHitsForBeat(
            drumStyle,
            absoluteBeat % drumBarLength,
            drumBarLength,
          )
          for (const hit of hits) {
            const startTick = Math.round((absoluteBeat + hit.offsetBeats) * ticksPerBeat)
            drumNotes.push({
              startTick,
              endTick: startTick + Math.max(24, Math.round(ticksPerBeat * 0.16)),
              note: gmDrumNotes[hit.piece],
              velocity: Math.max(1, Math.min(127, Math.round(hit.velocity * 115))),
            })
          }
        }
      }
    }
    cursorBeats += slotBeats
  }

  interface RawMidiEvent {
    tick: number
    order: number
    bytes: number[]
  }
  const makeTrack = (
    name: string,
    notes: ScheduledMidiNote[],
    channel: number,
    program?: number,
    metaEvents: number[][] = [],
  ): number[] => {
    const events: RawMidiEvent[] = []
    const trackName = Array.from(new TextEncoder().encode(name))
    events.push({
      tick: 0,
      order: 0,
      bytes: [0xff, 0x03, ...encodeVLQ(trackName.length), ...trackName],
    })
    metaEvents.forEach((bytes) => events.push({ tick: 0, order: 0, bytes }))
    if (program !== undefined) {
      events.push({ tick: 0, order: 1, bytes: [0xc0 | channel, program] })
    }
    for (const note of notes) {
      events.push({
        tick: note.startTick,
        order: 3,
        bytes: [0x90 | channel, note.note, note.velocity],
      })
      events.push({
        tick: note.endTick,
        order: 2,
        bytes: [0x80 | channel, note.note, 0],
      })
    }
    events.sort((a, b) => (a.tick !== b.tick ? a.tick - b.tick : a.order - b.order))
    const data: number[] = []
    let previousTick = 0
    for (const event of events) {
      data.push(...encodeVLQ(Math.max(0, event.tick - previousTick)), ...event.bytes)
      previousTick = event.tick
    }
    data.push(0x00, 0xff, 0x2f, 0x00)
    return [0x4d, 0x54, 0x72, 0x6b, ...uint32BE(data.length), ...data]
  }

  const timeSignatureBytes =
    timeSignature === '3/4'
      ? [0xff, 0x58, 0x04, 3, 2, 24, 8]
      : timeSignature === '6/8'
        ? [0xff, 0x58, 0x04, 6, 3, 24, 8]
        : [0xff, 0x58, 0x04, 4, 2, 24, 8]
  const microsecondsPerQuarter = Math.round(60_000_000 / Math.max(40, Math.min(240, bpm)))
  const tempoBytes = [
    0xff, 0x51, 0x03,
    (microsecondsPerQuarter >>> 16) & 0xff,
    (microsecondsPerQuarter >>> 8) & 0xff,
    microsecondsPerQuarter & 0xff,
  ]
  const tracks = [
    makeTrack('Tempo & Time Signature', [], 0, undefined, [tempoBytes, timeSignatureBytes]),
    makeTrack('Acoustic Guitar Steel', guitarNotes, 0, 25),
  ]
  if (bassStyle !== 'off') {
    // GM Electric Bass (Finger) is patch 33 in 1-based numbering.
    tracks.push(makeTrack('Electric Bass Finger', bassNotes, 1, 32))
  }
  if (drumStyle !== 'off') tracks.push(makeTrack('GM Drums', drumNotes, 9))

  const header = [
    0x4d, 0x54, 0x68, 0x64,
    ...uint32BE(6),
    ...uint16BE(1),
    ...uint16BE(tracks.length),
    ...uint16BE(TPQ),
  ]
  return new Uint8Array([...header, ...tracks.flat()])
}

export function downloadProgressionMidi(options: MidiExportOptions): void {
  if (options.slots.length === 0) return
  const bytes = buildProgressionMidi(options)
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const blob = new Blob([copy], { type: 'audio/midi' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = options.filename ?? 'fretdock-progression.mid'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
