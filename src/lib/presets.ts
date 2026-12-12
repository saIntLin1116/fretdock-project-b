import { Note } from 'tonal'
import {
  getDiatonicChords,
  type Mode,
  type RootKey,
} from './musicTheory'
import type { ProgressionSlot } from '../components/ProgressionBar'

export interface ProgressionPresetDef {
  id: string
  labelZh: string
  labelEn: string
  build: (rootKey: RootKey, mode: Mode) => Omit<ProgressionSlot, 'id'>[]
}

const FLAT_SCALE = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const SHARP_SCALE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT_ROOTS = new Set<RootKey>(['F', 'Bb', 'Eb', 'Ab', 'Db'])

function noteAt(root: RootKey, semitones: number, preferFlats: boolean): string {
  const base = Note.chroma(root) ?? 0
  const idx = (((base + semitones) % 12) + 12) % 12
  return preferFlats ? FLAT_SCALE[idx] : SHARP_SCALE[idx]
}

function makeSlot(
  symbol: string,
  roman: string,
  beats = 2,
  voicingFilter: 'all' | 'standard' | 'drop2' = 'all',
): Omit<ProgressionSlot, 'id'> {
  return {
    symbol,
    roman,
    beats,
    voicingFilter,
    voicingIndex: 0,
    positionLock: 'free',
  }
}

export const PROGRESSION_PRESETS: ProgressionPresetDef[] = [
  {
    id: 'pop_1564',
    labelZh: '流行萬能 (I - V - vi - IV)',
    labelEn: 'Pop Anthem (I - V - vi - IV)',
    build: (root, mode) => {
      const c = getDiatonicChords(root, mode, 'triad')
      return [0, 4, 5, 3].map((i) => makeSlot(c[i].symbol, c[i].roman, 2))
    },
  },
  {
    id: 'jpop_royal',
    labelZh: '日系王道 (IVmaj7 - V7 - iii7 - vi7)',
    labelEn: 'J-Pop Royal Road (IVmaj7 - V7 - iii7 - vi7)',
    build: (root, mode) => {
      const c = getDiatonicChords(root, mode, 'seventh')
      return [3, 4, 2, 5].map((i) => makeSlot(c[i].symbol, c[i].roman, 2))
    },
  },
  {
    id: 'jazz_2516',
    labelZh: '爵士經典 (ii7 - V7 - Imaj7 - vi7)',
    labelEn: 'Jazz Turnaround (ii7 - V7 - Imaj7 - vi7)',
    build: (root, mode) => {
      const c = getDiatonicChords(root, mode, 'seventh')
      return [1, 4, 0, 5].map((i) => makeSlot(c[i].symbol, c[i].roman, 2, 'drop2'))
    },
  },
  {
    id: 'citypop_4321',
    labelZh: 'City Pop 都會 (IVmaj7 - iii7 - ii7 - Imaj7)',
    labelEn: 'City Pop (IVmaj7 - iii7 - ii7 - Imaj7)',
    build: (root, mode) => {
      const c = getDiatonicChords(root, mode, 'seventh')
      return [3, 2, 1, 0].map((i) => makeSlot(c[i].symbol, c[i].roman, 2, 'drop2'))
    },
  },
  {
    id: 'neosoul_altered',
    labelZh: 'Neo-Soul 張力 (ii9 - V7b13 - Imaj7 - V7#9/ii)',
    labelEn: 'Neo-Soul (ii9 - V7b13 - Imaj7 - V7#9/ii)',
    build: (root, mode) => {
      const c7 = getDiatonicChords(root, mode, 'seventh')
      const iiRoot = c7[1].root
      const vRoot = c7[4].root
      const viRoot = c7[5].root
      return [
        makeSlot(`${iiRoot}m9`, 'ii9', 2),
        makeSlot(`${vRoot}7b13`, 'V7b13', 2),
        makeSlot(c7[0].symbol, c7[0].roman, 2, 'drop2'),
        makeSlot(`${viRoot}7#9`, 'V7#9/ii', 2),
      ]
    },
  },
  {
    id: 'borrowed_iv',
    labelZh: '抒情小四級 (I - V7/vi - IV - iv)',
    labelEn: 'Emotional Minor IV (I - III7 - IV - iv)',
    build: (root, mode) => {
      const pf = FLAT_ROOTS.has(root)
      const c = getDiatonicChords(root, mode, 'triad')
      const iiiRoot = noteAt(root, 4, pf)
      const ivRoot = noteAt(root, 5, pf)
      return [
        makeSlot(c[0].symbol, c[0].roman, 2),
        makeSlot(`${iiiRoot}7`, 'V7/vi', 2),
        makeSlot(c[3].symbol, c[3].roman, 2),
        makeSlot(`${ivRoot}m`, 'iv', 2),
      ]
    },
  },
  {
    id: 'epic_modal',
    labelZh: '史詩借用 (I - bVII - bVI - V)',
    labelEn: 'Epic Modal Mix (I - bVII - bVI - V)',
    build: (root, mode) => {
      const c = getDiatonicChords(root, mode, 'triad')
      const bVII = noteAt(root, 10, true)
      const bVI = noteAt(root, 8, true)
      const V = noteAt(root, 7, FLAT_ROOTS.has(root))
      return [
        makeSlot(c[0].symbol, c[0].roman, 2),
        makeSlot(bVII, 'bVII', 2),
        makeSlot(bVI, 'bVI', 2),
        makeSlot(V, 'V', 2),
      ]
    },
  },
  {
    id: 'canon_8bar',
    labelZh: '卡農 8 小節 (I - V - vi - iii - IV - I - IV - V)',
    labelEn: 'Canon 8-Bar (I - V - vi - iii - IV - I - IV - V)',
    build: (root, mode) => {
      const c = getDiatonicChords(root, mode, 'triad')
      return [0, 4, 5, 2, 3, 0, 3, 4].map((i) => makeSlot(c[i].symbol, c[i].roman, 2))
    },
  },
  {
    id: 'doowop_1645',
    labelZh: '50s 復古抒情 (I - vi - IV - V)',
    labelEn: '50s Ballad (I - vi - IV - V)',
    build: (root, mode) => {
      const c = getDiatonicChords(root, mode, 'triad')
      return [0, 5, 3, 4].map((i) => makeSlot(c[i].symbol, c[i].roman, 2))
    },
  },
  {
    id: 'harmonic_minor_drama',
    labelZh: '和聲小調戲劇 (i - iv - bVI - V7)',
    labelEn: 'Harmonic Minor Drama (i - iv - bVI - V7)',
    build: (root) => {
      const c = getDiatonicChords(root, 'harmonicMinor', 'triad')
      const v7Root = c[4].root
      return [
        makeSlot(c[0].symbol, 'i', 2),
        makeSlot(c[3].symbol, 'iv', 2),
        makeSlot(c[5].symbol, 'bVI', 2),
        makeSlot(`${v7Root}7`, 'V7', 2),
      ]
    },
  },
]
