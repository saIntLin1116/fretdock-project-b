export type TimeSignature = '4/4' | '3/4' | '6/8'
export type MetronomeAccent = 4 | 3 | 1

export function getBeatOptionsForTimeSig(ts: TimeSignature): readonly number[] {
  if (ts === '3/4') return [1, 2, 3, 6] as const
  if (ts === '6/8') return [1, 3, 6, 12] as const
  return [1, 2, 3, 4, 8] as const
}

export function getDefaultBeatsForTimeSig(ts: TimeSignature): number {
  if (ts === '3/4') return 3
  if (ts === '6/8') return 6
  return 2
}

export type RhythmId =
  | 'one_strum'
  | 'pop_folk'
  | 'eighth_drive'
  | 'fingerstyle'
  | 'arp_wave_2'
  | 'arp_flow_chain'
  | 'arp_phrase_4'
  | 'funk_citypop'
  | 'bossa_nova'
  | 'neo_soul'
  | 'jazz_comp'
  | 'jazz_freddie'
  | 'jazz_charleston'
  | 'jazz_ballad'
  | 'jazz_waltz'

export type StrokeAction = 'down' | 'up' | 'mute' | 'bass' | 'pluck' | 'arp'

export interface RhythmEvent {
  /** Beat offset within a 4-beat bar (0 <= offsetBeats < 4) */
  offsetBeats: number
  action: StrokeAction
  /** Velocity multiplier 0.3..1.0 */
  intensity: number
  /** Note duration in beats (controls sustain vs staccato) */
  durationBeats: number
  /** For 'arp' action: index into chord's sorted midiNotes (wraps safely) */
  arpIndex?: number
}

export interface RhythmPatternDef {
  id: RhythmId
  labelZh: string
  labelEn: string
  events: RhythmEvent[]
}

export const RHYTHM_PATTERNS: RhythmPatternDef[] = [
  {
    id: 'one_strum',
    labelZh: '長音單刷 (One Strum)',
    labelEn: 'One Strum (Pad)',
    events: [{ offsetBeats: 0, action: 'down', intensity: 0.95, durationBeats: 3.8 }],
  },
  {
    id: 'pop_folk',
    labelZh: '萬能流行 (D - D U - U D U)',
    labelEn: 'Pop Folk (D - D U - U D U)',
    events: [
      { offsetBeats: 0, action: 'down', intensity: 1.0, durationBeats: 1.0 },
      { offsetBeats: 1, action: 'down', intensity: 0.88, durationBeats: 0.5 },
      { offsetBeats: 1.5, action: 'up', intensity: 0.68, durationBeats: 0.9 },
      { offsetBeats: 2.5, action: 'up', intensity: 0.72, durationBeats: 0.5 },
      { offsetBeats: 3, action: 'down', intensity: 0.88, durationBeats: 0.5 },
      { offsetBeats: 3.5, action: 'up', intensity: 0.68, durationBeats: 0.5 },
    ],
  },
  {
    id: 'eighth_drive',
    labelZh: '穩定八分推進 (8th Drive)',
    labelEn: '8th Note Drive',
    events: [
      { offsetBeats: 0, action: 'down', intensity: 1.0, durationBeats: 0.5 },
      { offsetBeats: 0.5, action: 'up', intensity: 0.58, durationBeats: 0.5 },
      { offsetBeats: 1, action: 'down', intensity: 0.92, durationBeats: 0.5 },
      { offsetBeats: 1.5, action: 'up', intensity: 0.58, durationBeats: 0.5 },
      { offsetBeats: 2, action: 'down', intensity: 0.9, durationBeats: 0.5 },
      { offsetBeats: 2.5, action: 'up', intensity: 0.58, durationBeats: 0.5 },
      { offsetBeats: 3, action: 'down', intensity: 0.94, durationBeats: 0.5 },
      { offsetBeats: 3.5, action: 'up', intensity: 0.62, durationBeats: 0.5 },
    ],
  },
  {
    id: 'fingerstyle',
    labelZh: '抒情分解指彈 (Arpeggio)',
    labelEn: 'Fingerstyle Arpeggio',
    events: [
      { offsetBeats: 0, action: 'arp', arpIndex: 0, intensity: 0.95, durationBeats: 1.8 },
      { offsetBeats: 0.5, action: 'arp', arpIndex: 1, intensity: 0.72, durationBeats: 1.2 },
      { offsetBeats: 1, action: 'arp', arpIndex: 2, intensity: 0.78, durationBeats: 1.2 },
      { offsetBeats: 1.5, action: 'arp', arpIndex: 3, intensity: 0.82, durationBeats: 1.2 },
      { offsetBeats: 2, action: 'arp', arpIndex: 2, intensity: 0.74, durationBeats: 1.2 },
      { offsetBeats: 2.5, action: 'arp', arpIndex: 1, intensity: 0.7, durationBeats: 1.0 },
      { offsetBeats: 3, action: 'arp', arpIndex: 3, intensity: 0.8, durationBeats: 1.0 },
      { offsetBeats: 3.5, action: 'arp', arpIndex: 2, intensity: 0.72, durationBeats: 0.8 },
    ],
  },
  {
    id: 'arp_wave_2',
    labelZh: '波浪琶音 (低→高折返)',
    labelEn: 'Wave Arpeggio (Up-Down)',
    events: [
      { offsetBeats: 0, action: 'arp', arpIndex: 0, intensity: 0.94, durationBeats: 1.3 },
      { offsetBeats: 0.5, action: 'arp', arpIndex: 1, intensity: 0.76, durationBeats: 1.1 },
      { offsetBeats: 1, action: 'arp', arpIndex: 2, intensity: 0.82, durationBeats: 1.1 },
      { offsetBeats: 1.5, action: 'arp', arpIndex: 3, intensity: 0.86, durationBeats: 1.1 },
      { offsetBeats: 2, action: 'arp', arpIndex: 4, intensity: 0.84, durationBeats: 1.1 },
      { offsetBeats: 2.5, action: 'arp', arpIndex: 5, intensity: 0.78, durationBeats: 1.0 },
      { offsetBeats: 3, action: 'arp', arpIndex: 4, intensity: 0.76, durationBeats: 0.9 },
      { offsetBeats: 3.5, action: 'arp', arpIndex: 3, intensity: 0.72, durationBeats: 0.8 },
    ],
  },
  {
    id: 'arp_flow_chain',
    labelZh: '多和弦流水接龍 (連續琶音)',
    labelEn: 'Continuous Flow Arpeggio (Voice-Led)',
    events: [
      { offsetBeats: 0, action: 'arp', arpIndex: 0, intensity: 0.92, durationBeats: 1.2 },
      { offsetBeats: 0.5, action: 'arp', arpIndex: 1, intensity: 0.76, durationBeats: 1.1 },
      { offsetBeats: 1, action: 'arp', arpIndex: 2, intensity: 0.82, durationBeats: 1.1 },
      { offsetBeats: 1.5, action: 'arp', arpIndex: 3, intensity: 0.78, durationBeats: 1.1 },
      { offsetBeats: 2, action: 'arp', arpIndex: 2, intensity: 0.84, durationBeats: 1.1 },
      { offsetBeats: 2.5, action: 'arp', arpIndex: 1, intensity: 0.75, durationBeats: 1.0 },
      { offsetBeats: 3, action: 'arp', arpIndex: 2, intensity: 0.8, durationBeats: 0.9 },
      { offsetBeats: 3.5, action: 'arp', arpIndex: 3, intensity: 0.74, durationBeats: 0.8 },
    ],
  },
  {
    id: 'arp_phrase_4',
    labelZh: '4和弦起承轉合琶音 (樂句)',
    labelEn: '4-Chord Phrase Arpeggio (Story)',
    events: [
      { offsetBeats: 0, action: 'arp', arpIndex: 0, intensity: 0.95, durationBeats: 1.4 },
      { offsetBeats: 0.5, action: 'arp', arpIndex: 1, intensity: 0.74, durationBeats: 1.1 },
      { offsetBeats: 1, action: 'arp', arpIndex: 2, intensity: 0.8, durationBeats: 1.1 },
      { offsetBeats: 1.5, action: 'arp', arpIndex: 3, intensity: 0.84, durationBeats: 1.1 },
      { offsetBeats: 2, action: 'arp', arpIndex: 2, intensity: 0.82, durationBeats: 1.1 },
      { offsetBeats: 2.5, action: 'arp', arpIndex: 3, intensity: 0.78, durationBeats: 1.0 },
      { offsetBeats: 3, action: 'arp', arpIndex: 2, intensity: 0.76, durationBeats: 0.9 },
      { offsetBeats: 3.5, action: 'arp', arpIndex: 1, intensity: 0.72, durationBeats: 0.8 },
    ],
  },
  {
    id: 'funk_citypop',
    labelZh: 'City Pop / Funk 切音',
    labelEn: 'City Pop / Funk 16th',
    events: [
      { offsetBeats: 0, action: 'down', intensity: 0.95, durationBeats: 0.45 },
      { offsetBeats: 0.75, action: 'up', intensity: 0.75, durationBeats: 0.25 },
      { offsetBeats: 1, action: 'mute', intensity: 0.8, durationBeats: 0.15 },
      { offsetBeats: 1.5, action: 'up', intensity: 0.78, durationBeats: 0.4 },
      { offsetBeats: 2, action: 'mute', intensity: 0.75, durationBeats: 0.15 },
      { offsetBeats: 2.5, action: 'down', intensity: 0.9, durationBeats: 0.45 },
      { offsetBeats: 3, action: 'mute', intensity: 0.82, durationBeats: 0.15 },
      { offsetBeats: 3.5, action: 'up', intensity: 0.76, durationBeats: 0.45 },
    ],
  },
  {
    id: 'bossa_nova',
    labelZh: 'Bossa Nova 切分',
    labelEn: 'Bossa Nova Comp',
    events: [
      { offsetBeats: 0, action: 'bass', intensity: 0.95, durationBeats: 1.5 },
      { offsetBeats: 0, action: 'pluck', intensity: 0.82, durationBeats: 0.6 },
      { offsetBeats: 0.75, action: 'pluck', intensity: 0.76, durationBeats: 0.65 },
      { offsetBeats: 1.5, action: 'pluck', intensity: 0.8, durationBeats: 0.45 },
      { offsetBeats: 2, action: 'bass', intensity: 0.9, durationBeats: 1.0 },
      { offsetBeats: 2.5, action: 'pluck', intensity: 0.82, durationBeats: 0.6 },
      { offsetBeats: 3, action: 'bass', intensity: 0.85, durationBeats: 0.9 },
      { offsetBeats: 3.5, action: 'pluck', intensity: 0.74, durationBeats: 0.45 },
    ],
  },
  {
    id: 'neo_soul',
    labelZh: 'Neo-Soul 搖擺抓拍',
    labelEn: 'Neo-Soul Swing Comp',
    events: [
      { offsetBeats: 0, action: 'down', intensity: 0.95, durationBeats: 1.2 },
      { offsetBeats: 0.66, action: 'mute', intensity: 0.62, durationBeats: 0.15 },
      { offsetBeats: 1.66, action: 'pluck', intensity: 0.86, durationBeats: 0.7 },
      { offsetBeats: 2.5, action: 'up', intensity: 0.68, durationBeats: 0.45 },
      { offsetBeats: 3, action: 'mute', intensity: 0.66, durationBeats: 0.15 },
      { offsetBeats: 3.66, action: 'pluck', intensity: 0.82, durationBeats: 0.45 },
    ],
  },
  {
    id: 'jazz_comp',
    labelZh: '爵士切分伴奏 (Jazz Comp)',
    labelEn: 'Jazz Syncopated Comp',
    events: [
      { offsetBeats: 0, action: 'pluck', intensity: 0.92, durationBeats: 1.1 },
      { offsetBeats: 1.66, action: 'pluck', intensity: 0.8, durationBeats: 0.55 },
      { offsetBeats: 2.66, action: 'pluck', intensity: 0.76, durationBeats: 0.5 },
      { offsetBeats: 3.66, action: 'pluck', intensity: 0.82, durationBeats: 0.45 },
    ],
  },
  {
    id: 'jazz_freddie',
    labelZh: '爵士四拍 Freddie Green',
    labelEn: 'Jazz Freddie Green (4-to-the-Bar)',
    events: [
      { offsetBeats: 0, action: 'down', intensity: 0.82, durationBeats: 0.42 },
      { offsetBeats: 1, action: 'down', intensity: 0.95, durationBeats: 0.42 },
      { offsetBeats: 2, action: 'down', intensity: 0.82, durationBeats: 0.42 },
      { offsetBeats: 3, action: 'down', intensity: 0.96, durationBeats: 0.42 },
    ],
  },
  {
    id: 'jazz_charleston',
    labelZh: '爵士查爾斯頓 (Charleston)',
    labelEn: 'Jazz Charleston Comp',
    events: [
      { offsetBeats: 0, action: 'pluck', intensity: 0.95, durationBeats: 0.9 },
      { offsetBeats: 1.66, action: 'pluck', intensity: 0.86, durationBeats: 1.8 },
    ],
  },
  {
    id: 'jazz_ballad',
    labelZh: '爵士慢板抒情 (Jazz Ballad)',
    labelEn: 'Jazz Ballad Spread',
    events: [
      { offsetBeats: 0, action: 'down', intensity: 0.88, durationBeats: 2.2 },
      { offsetBeats: 2, action: 'bass', intensity: 0.72, durationBeats: 1.6 },
      { offsetBeats: 2.5, action: 'arp', arpIndex: 1, intensity: 0.68, durationBeats: 1.2 },
      { offsetBeats: 3, action: 'arp', arpIndex: 2, intensity: 0.72, durationBeats: 1.0 },
      { offsetBeats: 3.5, action: 'arp', arpIndex: 3, intensity: 0.76, durationBeats: 0.8 },
    ],
  },
  {
    id: 'jazz_waltz',
    labelZh: '爵士圓舞曲 (Jazz Waltz)',
    labelEn: 'Jazz Waltz (Bass-Pluck-Pluck)',
    events: [
      { offsetBeats: 0, action: 'bass', intensity: 0.95, durationBeats: 1.0 },
      { offsetBeats: 1, action: 'pluck', intensity: 0.8, durationBeats: 0.6 },
      { offsetBeats: 2, action: 'pluck', intensity: 0.74, durationBeats: 0.6 },
      { offsetBeats: 3, action: 'pluck', intensity: 0.84, durationBeats: 0.5 },
    ],
  },
]

export function getRhythmPattern(id: RhythmId): RhythmPatternDef {
  return RHYTHM_PATTERNS.find((p) => p.id === id) ?? RHYTHM_PATTERNS[0]
}

export interface MultiChordArpState {
  lastMidi: number | null
  direction: 1 | -1
}

export function createMultiChordArpState(): MultiChordArpState {
  return { lastMidi: null, direction: 1 }
}

export function isMultiChordArpRhythm(id: RhythmId): boolean {
  return id === 'arp_wave_2' || id === 'arp_flow_chain' || id === 'arp_phrase_4'
}

/**
 * Resolve beat-level RhythmEvents for a progression slot across multi-chord arpeggio modes.
 * Mutates `flowState` when using `arp_flow_chain` so pitch contour flows smoothly across chords.
 */
export function resolveSlotRhythmEvents(
  rhythmId: RhythmId,
  midiNotes: number[],
  slotIndex: number,
  slotBeats: number,
  barStep: number,
  flowState?: MultiChordArpState,
): RhythmEvent[] {
  const sorted = [...midiNotes].sort((a, b) => a - b)
  const noteCount = sorted.length

  if (!isMultiChordArpRhythm(rhythmId) || noteCount === 0) {
    const pattern = getRhythmPattern(rhythmId)
    const out: RhythmEvent[] = []
    for (let barOffset = 0; barOffset < slotBeats; barOffset += barStep) {
      for (const ev of pattern.events) {
        if (ev.offsetBeats >= barStep - 0.01) continue
        const tBeats = barOffset + ev.offsetBeats
        if (tBeats >= slotBeats - 0.01) continue
        const effectiveEv =
          rhythmId === 'one_strum'
            ? { ...ev, durationBeats: Math.max(ev.durationBeats, barStep - 0.1) }
            : ev
        out.push({ ...effectiveEv, offsetBeats: tBeats })
      }
    }
    return out
  }

  const stepBeats = 0.5
  const totalSteps = Math.max(1, Math.floor(slotBeats / stepBeats + 0.001))
  const events: RhythmEvent[] = []

  if (rhythmId === 'arp_wave_2') {
    // Restart each chord from the lowest note, then reflect naturally at the top.
    const period = Math.max(1, (noteCount - 1) * 2)
    for (let i = 0; i < totalSteps; i++) {
      const offsetBeats = i * stepBeats
      if (offsetBeats >= slotBeats - 0.01) break
      const pos = i % period
      const triangle = pos < noteCount ? pos : period - pos
      const isDownbeat = i % 2 === 0
      events.push({
        offsetBeats,
        action: 'arp',
        arpIndex: triangle,
        intensity: i === 0 ? 0.94 : isDownbeat ? 0.82 : 0.72,
        durationBeats: Math.min(1.25, Math.max(0.55, slotBeats - offsetBeats)),
      })
    }
    return events
  }

  if (rhythmId === 'arp_flow_chain') {
    // Voice-led continuous flow across chords: pick nearest note to previous chord's last MIDI
    const state = flowState ?? createMultiChordArpState()
    let curIdx = 0

    if (state.lastMidi === null) {
      curIdx = 0
      state.direction = 1
    } else {
      let bestIdx = 0
      let bestScore = Infinity
      for (let idx = 0; idx < noteCount; idx++) {
        const diff = sorted[idx] - state.lastMidi
        const dist = Math.abs(diff)
        // Prefer stepping smoothly in current direction; avoid exact unison if another close note exists
        const dirPenalty =
          diff === 0 ? 1.8 : Math.sign(diff) === state.direction ? 0 : 1.1
        const score = dist + dirPenalty
        if (score < bestScore) {
          bestScore = score
          bestIdx = idx
        }
      }
      curIdx = bestIdx
      if (curIdx >= noteCount - 1) state.direction = -1
      else if (curIdx <= 0) state.direction = 1
    }

    for (let i = 0; i < totalSteps; i++) {
      const offsetBeats = i * stepBeats
      if (offsetBeats >= slotBeats - 0.01) break
      const safeIdx = Math.max(0, Math.min(noteCount - 1, curIdx))
      const isDownbeat = i % 2 === 0
      events.push({
        offsetBeats,
        action: 'arp',
        arpIndex: safeIdx,
        intensity: i === 0 ? 0.9 : isDownbeat ? 0.82 : 0.72,
        durationBeats: Math.min(1.2, Math.max(0.55, slotBeats - offsetBeats)),
      })
      state.lastMidi = sorted[safeIdx]

      if (noteCount > 1) {
        let nextIdx = safeIdx + state.direction
        if (nextIdx >= noteCount) {
          state.direction = -1
          nextIdx = Math.max(0, noteCount - 2)
        } else if (nextIdx < 0) {
          state.direction = 1
          nextIdx = Math.min(noteCount - 1, 1)
        }
        curIdx = nextIdx
      }
    }
    return events
  }

  // arp_phrase_4: 4-chord story phrase (起 / 承 / 轉 / 合)
  const hi = noteCount - 1
  const midHi = Math.max(0, noteCount - 2)
  const midLo = Math.min(hi, 1)
  const mid2 = Math.min(hi, 2)
  const phrasePos = slotIndex % 4

  const contours: number[][] = [
    // 0 (起): grounded bass + gentle rising unfold
    [0, midLo, mid2, midLo, mid2, hi, mid2, midLo],
    // 1 (承): forward mid-high momentum
    [0, mid2, midLo, hi, mid2, hi, midHi, mid2],
    // 2 (轉): bright upper-register shimmer wave
    [hi, midHi, hi, mid2, midHi, hi, midHi, mid2],
    // 3 (合): turnaround cascade leading cleanly back to slot 0
    [hi, midHi, mid2, midHi, mid2, midLo, mid2, 0],
  ]
  const contour = contours[phrasePos]

  for (let i = 0; i < totalSteps; i++) {
    const offsetBeats = i * stepBeats
    if (offsetBeats >= slotBeats - 0.01) break
    const arpIdx = contour[i % contour.length]
    const isTurnaroundEnd = phrasePos === 3 && i >= totalSteps - 2
    events.push({
      offsetBeats,
      action: 'arp',
      arpIndex: arpIdx,
      intensity:
        i === 0 ? 0.94 : isTurnaroundEnd ? 0.84 : i % 2 === 0 ? 0.8 : 0.72,
      durationBeats: Math.min(1.3, Math.max(0.55, slotBeats - offsetBeats)),
    })
  }
  return events
}
