import { Note } from 'tonal'
import type { ChordComplexity, DiatonicChord, Mode, RootKey } from './musicTheory'

export type SubstitutionCategory =
  | 'sameFunction'
  | 'modalInterchange'
  | 'secondaryDominant'
  | 'tritoneAndPassing'

export interface ChordSubstitution {
  symbol: string
  roman: string
  category: SubstitutionCategory
  tipZh: string
  tipEn: string
}

const FLAT_SCALE = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const SHARP_SCALE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT_ROOTS = new Set<RootKey>(['F', 'Bb', 'Eb', 'Ab', 'Db'])

function noteAtOffset(root: RootKey, semitones: number, preferFlats: boolean): string {
  const base = Note.chroma(root) ?? 0
  const idx = (((base + semitones) % 12) + 12) % 12
  return preferFlats ? FLAT_SCALE[idx] : SHARP_SCALE[idx]
}

export function getChordSubstitutions(
  rootKey: RootKey,
  mode: Mode,
  complexity: ChordComplexity,
  diatonicChords: DiatonicChord[],
  degreeIndex: number,
): ChordSubstitution[] {
  const preferFlats = FLAT_ROOTS.has(rootKey) || mode !== 'major'
  const results: ChordSubstitution[] = []
  const current = diatonicChords[degreeIndex]
  if (!current) return results

  const is7 = complexity === 'seventh'
  const add = (item: ChordSubstitution) => {
    if (
      item.symbol !== current.symbol &&
      !results.some((r) => r.symbol === item.symbol)
    ) {
      results.push(item)
    }
  }

  // 1. Same-function substitutions (diatonic relatives)
  const sameFnPairs: Record<number, { idx: number; tipZh: string; tipEn: string }[]> = {
    0: [
      { idx: 5, tipZh: '轉為柔和感性（關係小調代理）', tipEn: 'Softer emotional tonic (relative minor)' },
      { idx: 2, tipZh: '帶點空靈感的主音替代', tipEn: 'Airy, bittersweet tonic substitute' },
    ],
    1: [
      { idx: 3, tipZh: '更直接明亮的下屬推進', tipEn: 'Brighter, more direct subdominant' },
    ],
    2: [
      { idx: 0, tipZh: '回到穩定的主音解決', tipEn: 'Resolve back to stable tonic' },
      { idx: 5, tipZh: '往下延伸的小調氛圍', tipEn: 'Deeper minor tonic color' },
    ],
    3: [
      { idx: 1, tipZh: '更柔和、帶爵士感的下屬代理', tipEn: 'Smoother jazz-leaning subdominant' },
    ],
    4: [
      { idx: 6, tipZh: '更緊湊的導音解決張力', tipEn: 'Tighter leading-tone tension' },
    ],
    5: [
      { idx: 0, tipZh: '轉回明亮穩定的主音', tipEn: 'Lift into bright stable tonic' },
      { idx: 3, tipZh: '展開副歌張力的下屬感', tipEn: 'Open up into warm subdominant' },
    ],
    6: [
      { idx: 4, tipZh: '更厚實明確的屬音解決', tipEn: 'Stronger classic dominant push' },
    ],
  }

  for (const pair of sameFnPairs[degreeIndex] ?? []) {
    const target = diatonicChords[pair.idx]
    if (target) {
      add({
        symbol: target.symbol,
        roman: target.roman,
        category: 'sameFunction',
        tipZh: pair.tipZh,
        tipEn: pair.tipEn,
      })
    }
  }

  // 2. Modal Interchange / Borrowed Chords
  if (mode === 'major') {
    const ivRoot = noteAtOffset(rootKey, 5, preferFlats)
    const bVIRoot = noteAtOffset(rootKey, 8, true)
    const bVIIRoot = noteAtOffset(rootKey, 10, true)
    const bIIIRoot = noteAtOffset(rootKey, 3, true)

    if (degreeIndex === 3 || degreeIndex === 1) {
      add({
        symbol: `${ivRoot}${is7 ? 'm6' : 'm'}`,
        roman: is7 ? 'iv6' : 'iv',
        category: 'modalInterchange',
        tipZh: '流行神級借用：接回 I 有溫柔哀傷的收尾感',
        tipEn: 'Classic borrowed minor 4th — poignant pull back to I',
      })
      add({
        symbol: `${bVIRoot}${is7 ? 'maj7' : ''}`,
        roman: is7 ? 'bVImaj7' : 'bVI',
        category: 'modalInterchange',
        tipZh: '史詩電影感，常接 bVII → I',
        tipEn: 'Cinematic lift, pairs great with bVII → I',
      })
    } else if (degreeIndex === 4 || degreeIndex === 6) {
      add({
        symbol: `${bVIIRoot}${is7 ? '7' : ''}`,
        roman: is7 ? 'bVII7' : 'bVII',
        category: 'modalInterchange',
        tipZh: '搖滾／日系流行最愛，取代 V 柔和回到 I',
        tipEn: 'Backdoor dominant — warm rock/J-pop return to I',
      })
      add({
        symbol: `${ivRoot}${is7 ? 'm7' : 'm'}`,
        roman: is7 ? 'iv7' : 'iv',
        category: 'modalInterchange',
        tipZh: '取代屬音，做出不落俗套的溫柔收束',
        tipEn: 'Plagal minor cadence instead of V',
      })
    } else {
      add({
        symbol: `${bIIIRoot}${is7 ? 'maj7' : ''}`,
        roman: is7 ? 'bIIImaj7' : 'bIII',
        category: 'modalInterchange',
        tipZh: '借自平行小調的英倫搖滾／獨立色彩',
        tipEn: 'Parallel minor lift — indie / Britpop color',
      })
      add({
        symbol: `${bVIRoot}${is7 ? 'maj7' : ''}`,
        roman: is7 ? 'bVImaj7' : 'bVI',
        category: 'modalInterchange',
        tipZh: '戲劇性轉折，瞬間打破順階單調感',
        tipEn: 'Dramatic modal color shift',
      })
    }
  } else {
    // Minor / Harmonic Minor borrowed chords
    const IVRoot = noteAtOffset(rootKey, 5, preferFlats)
    const VRoot = noteAtOffset(rootKey, 7, preferFlats)
    const IRoot = noteAtOffset(rootKey, 0, preferFlats)

    if (degreeIndex === 3 || degreeIndex === 1) {
      add({
        symbol: `${IVRoot}${is7 ? '7' : ''}`,
        roman: is7 ? 'IV7' : 'IV',
        category: 'modalInterchange',
        tipZh: 'Dorian 明亮大四級（Funk / 都會小調必備）',
        tipEn: 'Bright Dorian major IV — Funk / Neo-Soul staple',
      })
    }
    if (degreeIndex === 4 && mode === 'minor') {
      add({
        symbol: `${VRoot}7`,
        roman: 'V7',
        category: 'modalInterchange',
        tipZh: '借自和聲小調：強力導音解決回 i',
        tipEn: 'Harmonic minor dominant — strong pull back to i',
      })
    }
    if (degreeIndex === 0) {
      add({
        symbol: `${IRoot}${is7 ? 'maj7' : ''}`,
        roman: is7 ? 'Imaj7' : 'I',
        category: 'modalInterchange',
        tipZh: '皮卡第大三和弦：小調結尾轉為溫暖釋放',
        tipEn: 'Picardy third — bright emotional release',
      })
    }
  }

  // 3. Secondary Dominant (V7 of the current degree, or V7/vi when on tonic)
  if (degreeIndex !== 0) {
    const chordRootChroma = Note.chroma(current.root) ?? 0
    const secDomChroma = (chordRootChroma + 7) % 12
    const secDomRoot = preferFlats ? FLAT_SCALE[secDomChroma] : SHARP_SCALE[secDomChroma]
    add({
      symbol: `${secDomRoot}7`,
      roman: `V7/${current.roman.replace(/maj7|7|ø7|°7|°/g, '')}`,
      category: 'secondaryDominant',
      tipZh: `放在 ${current.symbol} 前一拍，製造強烈推進感`,
      tipEn: `Place right before ${current.symbol} for strong forward pull`,
    })
  } else if (diatonicChords[5]) {
    const viRootChroma = Note.chroma(diatonicChords[5].root) ?? 0
    const vOfViRoot = (preferFlats ? FLAT_SCALE : SHARP_SCALE)[(viRootChroma + 7) % 12]
    add({
      symbol: `${vOfViRoot}7`,
      roman: 'V7/vi',
      category: 'secondaryDominant',
      tipZh: `流行金曲橋段：接向 ${diatonicChords[5].symbol} 的黃金過門`,
      tipEn: `Pop/J-pop staple leading smoothly into ${diatonicChords[5].symbol}`,
    })
  }

  // 4. Tritone Sub & Passing Diminished
  const currentChroma = Note.chroma(current.root) ?? 0
  if (degreeIndex === 4) {
    const tritoneRoot = FLAT_SCALE[(currentChroma + 6) % 12]
    add({
      symbol: `${tritoneRoot}7`,
      roman: 'bII7',
      category: 'tritoneAndPassing',
      tipZh: '三全音代理：半音下行滑回主音（超爵士）',
      tipEn: 'Tritone sub — smooth chromatic bass resolution to I',
    })
  } else {
    const passingDimRoot = SHARP_SCALE[(currentChroma + 11) % 12]
    add({
      symbol: `${passingDimRoot}dim7`,
      roman: `#dim7`,
      category: 'tritoneAndPassing',
      tipZh: `半音上行經過減七和弦，順滑帶入 ${current.symbol}`,
      tipEn: `Chromatic passing dim7 sliding into ${current.symbol}`,
    })
  }

  return results
}

export interface BorrowedChordChip {
  symbol: string
  roman: string
}

/** Always-available palette of common out-of-key borrowed chords for the current key */
export function getKeyBorrowedPalette(
  rootKey: RootKey,
  mode: Mode,
  complexity: ChordComplexity,
): BorrowedChordChip[] {
  const is7 = complexity === 'seventh'
  const pf = FLAT_ROOTS.has(rootKey)

  if (mode === 'major') {
    const bII = noteAtOffset(rootKey, 1, true)
    const bIII = noteAtOffset(rootKey, 3, true)
    const iv = noteAtOffset(rootKey, 5, pf)
    const bVI = noteAtOffset(rootKey, 8, true)
    const bVII = noteAtOffset(rootKey, 10, true)
    return [
      { symbol: `${bIII}${is7 ? 'maj7' : ''}`, roman: is7 ? 'bIIImaj7' : 'bIII' },
      { symbol: `${iv}${is7 ? 'm6' : 'm'}`, roman: is7 ? 'iv6' : 'iv' },
      { symbol: `${bVI}${is7 ? 'maj7' : ''}`, roman: is7 ? 'bVImaj7' : 'bVI' },
      { symbol: `${bVII}${is7 ? '7' : ''}`, roman: is7 ? 'bVII7' : 'bVII' },
      { symbol: `${bII}7`, roman: 'bII7' },
    ]
  }

  // Minor / Harmonic Minor borrowed palette
  const I = noteAtOffset(rootKey, 0, pf)
  const bII = noteAtOffset(rootKey, 1, true)
  const IV = noteAtOffset(rootKey, 5, pf)
  const V = noteAtOffset(rootKey, 7, pf)
  const bVII = noteAtOffset(rootKey, 10, true)
  return [
    { symbol: `${I}${is7 ? 'maj7' : ''}`, roman: is7 ? 'Imaj7' : 'I' },
    { symbol: `${bII}${is7 ? 'maj7' : ''}`, roman: is7 ? 'bIImaj7' : 'bII' },
    { symbol: `${IV}${is7 ? '7' : ''}`, roman: is7 ? 'IV7' : 'IV' },
    { symbol: `${V}7`, roman: 'V7' },
    { symbol: `${bVII}${is7 ? '7' : ''}`, roman: is7 ? 'bVII7' : 'bVII' },
  ]
}
