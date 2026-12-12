import { Note } from 'tonal'
import type { RootKey } from './musicTheory'

export type ScaleCategory = 'pentatonic' | 'modes' | 'advanced'

export type ScaleId =
  | 'minor_pentatonic'
  | 'major_pentatonic'
  | 'minor_blues'
  | 'major_blues'
  | 'ionian'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'aeolian'
  | 'locrian'
  | 'harmonic_minor'
  | 'melodic_minor'
  | 'whole_tone'

export interface ScaleDef {
  id: ScaleId
  category: ScaleCategory
  labelZh: string
  labelEn: string
  vibeZh: string
  vibeEn: string
  /** Semitone offsets from root (0..11) */
  semitones: number[]
  /** Degree label for each semitone offset */
  degrees: string[]
  /** Characteristic / Blue-note semitones to highlight with a special accent */
  characteristicSemitones: number[]
}

export const SCALE_DEFINITIONS: ScaleDef[] = [
  // Pentatonic & Blues
  {
    id: 'minor_pentatonic',
    category: 'pentatonic',
    labelZh: '小調五聲 (Minor Pentatonic)',
    labelEn: 'Minor Pentatonic',
    vibeZh: '搖滾 / 流行 / 藍調萬用 Solo',
    vibeEn: 'Rock / Pop / Blues staple',
    semitones: [0, 3, 5, 7, 10],
    degrees: ['R', 'b3', '4', '5', 'b7'],
    characteristicSemitones: [],
  },
  {
    id: 'major_pentatonic',
    category: 'pentatonic',
    labelZh: '大調五聲 (Major Pentatonic)',
    labelEn: 'Major Pentatonic',
    vibeZh: '鄉村 / 民謠 / 明亮抒情',
    vibeEn: 'Bright / Country / Pop',
    semitones: [0, 2, 4, 7, 9],
    degrees: ['R', '2', '3', '5', '6'],
    characteristicSemitones: [],
  },
  {
    id: 'minor_blues',
    category: 'pentatonic',
    labelZh: '小調藍調 (Minor Blues)',
    labelEn: 'Minor Blues',
    vibeZh: '加入藍調音 b5，經典騷味',
    vibeEn: 'Classic blues with b5 blue note',
    semitones: [0, 3, 5, 6, 7, 10],
    degrees: ['R', 'b3', '4', 'b5', '5', 'b7'],
    characteristicSemitones: [6],
  },
  {
    id: 'major_blues',
    category: 'pentatonic',
    labelZh: '大調藍調 (Major Blues)',
    labelEn: 'Major Blues',
    vibeZh: '加入 b3 滑音，輕快微醺',
    vibeEn: 'Upbeat blues with b3 passing tone',
    semitones: [0, 2, 3, 4, 7, 9],
    degrees: ['R', '2', 'b3', '3', '5', '6'],
    characteristicSemitones: [3],
  },

  // 7 Church Modes
  {
    id: 'ionian',
    category: 'modes',
    labelZh: '大調音階 (Ionian)',
    labelEn: 'Major (Ionian)',
    vibeZh: '陽光自然大調',
    vibeEn: 'Bright natural major',
    semitones: [0, 2, 4, 5, 7, 9, 11],
    degrees: ['R', '2', '3', '4', '5', '6', '7'],
    characteristicSemitones: [],
  },
  {
    id: 'dorian',
    category: 'modes',
    labelZh: 'Dorian（爵士／Funk 小調）',
    labelEn: 'Dorian',
    vibeZh: '帶大六度 (6) 的帥氣現代小調',
    vibeEn: 'Cool jazz/funk minor (nat 6)',
    semitones: [0, 2, 3, 5, 7, 9, 10],
    degrees: ['R', '2', 'b3', '4', '5', '6', 'b7'],
    characteristicSemitones: [9],
  },
  {
    id: 'phrygian',
    category: 'modes',
    labelZh: 'Phrygian（異國／金屬）',
    labelEn: 'Phrygian',
    vibeZh: '帶降二度 (b2) 的西班牙／暗黑張力',
    vibeEn: 'Spanish / dark tension (b2)',
    semitones: [0, 1, 3, 5, 7, 8, 10],
    degrees: ['R', 'b2', 'b3', '4', '5', 'b6', 'b7'],
    characteristicSemitones: [1],
  },
  {
    id: 'lydian',
    category: 'modes',
    labelZh: 'Lydian（夢幻電影感）',
    labelEn: 'Lydian',
    vibeZh: '帶升四度 (#4) 的飄浮奇幻感',
    vibeEn: 'Dreamy cinematic float (#4)',
    semitones: [0, 2, 4, 6, 7, 9, 11],
    degrees: ['R', '2', '3', '#4', '5', '6', '7'],
    characteristicSemitones: [6],
  },
  {
    id: 'mixolydian',
    category: 'modes',
    labelZh: 'Mixolydian（搖滾／屬七）',
    labelEn: 'Mixolydian',
    vibeZh: '帶降七度 (b7) 的藍調搖滾大調',
    vibeEn: 'Dominant rock / bluesy major (b7)',
    semitones: [0, 2, 4, 5, 7, 9, 10],
    degrees: ['R', '2', '3', '4', '5', '6', 'b7'],
    characteristicSemitones: [10],
  },
  {
    id: 'aeolian',
    category: 'modes',
    labelZh: '自然小調 (Aeolian)',
    labelEn: 'Natural Minor (Aeolian)',
    vibeZh: '經典抒情憂鬱小調',
    vibeEn: 'Classic emotional minor',
    semitones: [0, 2, 3, 5, 7, 8, 10],
    degrees: ['R', '2', 'b3', '4', '5', 'b6', 'b7'],
    characteristicSemitones: [8],
  },
  {
    id: 'locrian',
    category: 'modes',
    labelZh: 'Locrian（半減七張力）',
    labelEn: 'Locrian',
    vibeZh: '對應 m7b5 的極度懸疑張力 (b2, b5)',
    vibeEn: 'Half-diminished tension (b2, b5)',
    semitones: [0, 1, 3, 5, 6, 8, 10],
    degrees: ['R', 'b2', 'b3', '4', 'b5', 'b6', 'b7'],
    characteristicSemitones: [1, 6],
  },

  // Advanced / Jazz
  {
    id: 'harmonic_minor',
    category: 'advanced',
    labelZh: '和聲小調 (Harmonic Minor)',
    labelEn: 'Harmonic Minor',
    vibeZh: '古典／新古典金屬／戲劇大七度 (7)',
    vibeEn: 'Neoclassical / dramatic maj7',
    semitones: [0, 2, 3, 5, 7, 8, 11],
    degrees: ['R', '2', 'b3', '4', '5', 'b6', '7'],
    characteristicSemitones: [11],
  },
  {
    id: 'melodic_minor',
    category: 'advanced',
    labelZh: '旋律小調 (Melodic Minor)',
    labelEn: 'Melodic Minor (Jazz)',
    vibeZh: '現代爵士小調 (6, 7)',
    vibeEn: 'Modern jazz minor (nat 6, 7)',
    semitones: [0, 2, 3, 5, 7, 9, 11],
    degrees: ['R', '2', 'b3', '4', '5', '6', '7'],
    characteristicSemitones: [9, 11],
  },
  {
    id: 'whole_tone',
    category: 'advanced',
    labelZh: '全音音階 (Whole Tone)',
    labelEn: 'Whole Tone',
    vibeZh: '夢幻懸浮／屬七增音過渡',
    vibeEn: 'Dreamy floating / augmented dom',
    semitones: [0, 2, 4, 6, 8, 10],
    degrees: ['R', '2', '3', '#4', '#5', 'b7'],
    characteristicSemitones: [6, 8],
  },
]

export function getScaleDef(id: ScaleId): ScaleDef {
  return SCALE_DEFINITIONS.find((s) => s.id === id) ?? SCALE_DEFINITIONS[0]
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

export interface ScaleMapData {
  def: ScaleDef
  root: RootKey
  soundingRootChroma: number
  shapeRootChroma: number
  /** Map from shape chroma (0..11) -> degree label ('R', 'b3', ...) */
  shapeChromaToDegree: Map<number, string>
  /** Set of shape chromas that are characteristic/blue notes */
  characteristicShapeChromas: Set<number>
  /** Sounding note names in order */
  soundingNotes: string[]
  /** Ascending MIDI notes (root to octave) for audio audition */
  auditionMidiNotes: number[]
}

export interface CagedBoxRange {
  box: 1 | 2 | 3 | 4 | 5
  label: string
  minFret: number
  maxFret: number
}

/**
 * Compute the 5 classic guitar pentatonic/scale box fret windows (Box 1..5)
 * anchored to the root on the 6th string (low E, MIDI 40) within frets 0..19.
 */
export function getCagedBoxRanges(
  shapeRootChroma: number,
  lowStringOpenMidi = 40,
): CagedBoxRange[] {
  const openChroma = ((lowStringOpenMidi % 12) + 12) % 12
  // Root fret on 6th string (prefer fret 1..12 so Box 1 sits comfortably)
  let rootFret = (shapeRootChroma - openChroma + 12) % 12
  if (rootFret === 0) rootFret = 12

  // Standard 5 box offsets relative to 6th-string root (Minor/Major Pentatonic & 3NPS coverage)
  const offsets: [number, number][] = [
    [0, 3],   // Box 1 (E-shape root)
    [2, 6],   // Box 2 (D-shape)
    [5, 8],   // Box 3 (C-shape)
    [7, 11],  // Box 4 (A-shape)
    [9, 13],  // Box 5 (G-shape)
  ]

  return offsets.map(([dMin, dMax], idx) => {
    let minFret = rootFret + dMin
    let maxFret = rootFret + dMax
    // Wrap high boxes down an octave so all 5 boxes stay playable within frets 0..15
    if (minFret >= 12) {
      minFret -= 12
      maxFret -= 12
    }
    return {
      box: (idx + 1) as 1 | 2 | 3 | 4 | 5,
      label: `Box ${idx + 1}`,
      minFret: Math.max(0, minFret),
      maxFret: Math.min(22, maxFret),
    }
  })
}

export function buildScaleMapData(
  root: RootKey,
  scaleId: ScaleId,
  capo: number,
  preferFlats: boolean,
): ScaleMapData {
  const def = getScaleDef(scaleId)
  const soundingRootChroma = Note.chroma(root) ?? 0
  const shapeRootChroma = (((soundingRootChroma - capo) % 12) + 12) % 12
  const names = preferFlats ? FLAT_NAMES : SHARP_NAMES

  const shapeChromaToDegree = new Map<number, string>()
  const characteristicShapeChromas = new Set<number>()
  const soundingNotes: string[] = []

  // Base octave around MIDI 48-59 (C3..B3) for pleasant guitar audition
  const baseMidi = soundingRootChroma >= 4 ? 48 + soundingRootChroma - 12 : 48 + soundingRootChroma
  const auditionMidiNotes: number[] = []

  def.semitones.forEach((semi, idx) => {
    const soundingChroma = (soundingRootChroma + semi) % 12
    const shapeChroma = (shapeRootChroma + semi) % 12
    shapeChromaToDegree.set(shapeChroma, def.degrees[idx] ?? '')
    if (def.characteristicSemitones.includes(semi)) {
      characteristicShapeChromas.add(shapeChroma)
    }
    soundingNotes.push(names[soundingChroma])
    auditionMidiNotes.push(baseMidi + semi)
  })
  // Add octave root at the end of audition
  auditionMidiNotes.push(baseMidi + 12)

  return {
    def,
    root,
    soundingRootChroma,
    shapeRootChroma,
    shapeChromaToDegree,
    characteristicShapeChromas,
    soundingNotes,
    auditionMidiNotes,
  }
}
