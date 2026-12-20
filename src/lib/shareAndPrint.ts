import type { ProgressionSlot } from '../components/ProgressionBar'
import { TRANSLATIONS } from '../i18n'
import {
  ROOT_KEYS,
  transposeChordSymbol,
  type Mode,
  type RootKey,
  type TuningId,
} from './musicTheory'
import {
  buildCustomVoicing,
  getGuitarVoicings,
  isValidPositionLock,
} from './voicings'
import { RHYTHM_PATTERNS, type RhythmId, type TimeSignature } from './rhythms'
import type { BassStyle, DrumStyle } from './backingTrack'

export interface ShareState {
  rootKey: RootKey
  mode: Mode
  bpm: number
  timeSignature: TimeSignature
  rhythmId: RhythmId
  capo: number
  tuningId: TuningId
  drumStyle: DrumStyle
  bassStyle: BassStyle
  sectionA: ProgressionSlot[]
  sectionB: ProgressionSlot[]
}

export interface PrintableChordSheetOptions extends ShareState {
  preferFlats: boolean
  lang: 'zh' | 'en'
  title?: string
  summary?: string
  sectionALabel?: string
  sectionBLabel?: string
}

function encodeUtf8Base64(value: string): string {
  const bytes = new TextEncoder().encode(value)
  let binary = ''
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function decodeUtf8Base64(value: string): string {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export function encodeShareUrl(state: ShareState): string {
  const url = new URL(window.location.href)
  // A positional payload avoids repeating object keys for every slot and keeps links compact.
  const packSlots = (slots: ProgressionSlot[]) => slots.map((slot) => [
    slot.symbol,
    slot.roman ?? '',
    slot.beats ?? 2,
    slot.voicingFilter ?? 'all',
    slot.voicingIndex ?? 0,
    slot.positionLock ?? 'free',
    slot.stringSetFilter ?? 'all',
  ])
  const payload = [
    1,
    state.rootKey,
    state.mode,
    state.bpm,
    state.timeSignature,
    state.rhythmId,
    state.capo,
    state.tuningId,
    state.drumStyle,
    state.bassStyle,
    packSlots(state.sectionA),
    packSlots(state.sectionB),
  ]
  const encoded = encodeUtf8Base64(JSON.stringify(payload))
  url.searchParams.set('share', encoded)
  return url.toString()
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function decodeSlots(value: unknown): ProgressionSlot[] | null {
  if (!Array.isArray(value) || value.length > 16) return null
  const slots: ProgressionSlot[] = []
  for (const item of value) {
    if (!isRecord(item) || typeof item.symbol !== 'string') return null
    slots.push({
      id: typeof item.id === 'string' ? item.id : `shared-${slots.length}`,
      symbol: item.symbol,
      ...(typeof item.roman === 'string' ? { roman: item.roman } : {}),
      ...(typeof item.beats === 'number' && item.beats > 0
        ? { beats: item.beats }
        : {}),
      ...(item.voicingFilter === 'all' ||
      item.voicingFilter === 'standard' ||
      item.voicingFilter === 'drop2' ||
      item.voicingFilter === 'drop2Rootless'
        ? { voicingFilter: item.voicingFilter }
        : {}),
      ...(typeof item.voicingIndex === 'number' && item.voicingIndex >= 0
        ? { voicingIndex: Math.floor(item.voicingIndex) }
        : {}),
      ...(isValidPositionLock(item.positionLock)
        ? { positionLock: item.positionLock }
        : {}),
      ...(item.stringSetFilter === 'all' ||
      item.stringSetFilter === '4-3-2-1' ||
      item.stringSetFilter === '5-4-3-2' ||
      item.stringSetFilter === '6-5-4-3'
        ? { stringSetFilter: item.stringSetFilter }
        : {}),
    })
  }
  return slots
}

export function decodeShareFromLocation(): ShareState | null {
  if (typeof window === 'undefined') return null
  const encoded = new URLSearchParams(window.location.search).get('share')
  if (!encoded) return null
  try {
    const raw: unknown = JSON.parse(decodeUtf8Base64(encoded))
    const decoded: unknown = Array.isArray(raw) && raw[0] === 1
      ? {
          rootKey: raw[1],
          mode: raw[2],
          bpm: raw[3],
          timeSignature: raw[4],
          rhythmId: raw[5],
          capo: raw[6],
          tuningId: raw[7],
          drumStyle: raw[8],
          bassStyle: raw[9],
          sectionA: Array.isArray(raw[10])
            ? raw[10].map((row, index) => Array.isArray(row) ? ({
                id: `shared-a-${index}`,
                symbol: row[0],
                roman: row[1],
                beats: row[2],
                voicingFilter: row[3],
                voicingIndex: row[4],
                positionLock: row[5],
                stringSetFilter: row[6],
              }) : null)
            : raw[10],
          sectionB: Array.isArray(raw[11])
            ? raw[11].map((row, index) => Array.isArray(row) ? ({
                id: `shared-b-${index}`,
                symbol: row[0],
                roman: row[1],
                beats: row[2],
                voicingFilter: row[3],
                voicingIndex: row[4],
                positionLock: row[5],
                stringSetFilter: row[6],
              }) : null)
            : raw[11],
        }
      : raw
    if (!isRecord(decoded)) return null
    const sectionA = decodeSlots(decoded.sectionA)
    const sectionB = decodeSlots(decoded.sectionB)
    if (
      !sectionA ||
      !sectionB ||
      !ROOT_KEYS.includes(decoded.rootKey as RootKey) ||
      !['major', 'minor', 'harmonicMinor'].includes(String(decoded.mode)) ||
      !['4/4', '3/4', '6/8'].includes(String(decoded.timeSignature)) ||
      !RHYTHM_PATTERNS.some((pattern) => pattern.id === decoded.rhythmId) ||
      !['standard', 'dropD', 'eb', 'dadgad'].includes(String(decoded.tuningId)) ||
      !['off', 'pop_rock', 'jazz_swing', 'bossa', 'lofi', 'waltz'].includes(
        String(decoded.drumStyle),
      ) ||
      !['off', 'root', 'walking'].includes(String(decoded.bassStyle)) ||
      typeof decoded.bpm !== 'number' ||
      decoded.bpm < 40 ||
      decoded.bpm > 240 ||
      typeof decoded.capo !== 'number' ||
      decoded.capo < 0 ||
      decoded.capo > 24
    ) {
      return null
    }
    return {
      rootKey: decoded.rootKey as RootKey,
      mode: decoded.mode as Mode,
      bpm: Math.round(decoded.bpm),
      timeSignature: decoded.timeSignature as TimeSignature,
      rhythmId: decoded.rhythmId as RhythmId,
      capo: Math.floor(decoded.capo),
      tuningId: decoded.tuningId as TuningId,
      drumStyle: decoded.drumStyle as DrumStyle,
      bassStyle: decoded.bassStyle as BassStyle,
      sectionA,
      sectionB,
    }
  } catch {
    return null
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    return entities[char]
  })
}

function chordDiagram(
  slot: ProgressionSlot,
  options: PrintableChordSheetOptions,
): string {
  const shape = transposeChordSymbol(slot.symbol, -options.capo, options.preferFlats)
  const voicing = slot.customFrets
    ? buildCustomVoicing(slot.customFrets, options.tuningId)
    : getGuitarVoicings(
        shape,
        slot.voicingFilter ?? 'all',
        slot.positionLock ?? 'free',
        options.tuningId,
        slot.stringSetFilter ?? 'all',
      ).voicings[slot.voicingIndex ?? 0]
  if (!voicing) {
    return `<div class="diagram-empty">${options.lang === 'zh' ? '無可用指型' : 'No voicing'}</div>`
  }

  const x = (stringIndex: number) => 15 + stringIndex * 18
  const top = 26
  const bottom = 128
  const baseFret = voicing.minFret > 0 ? voicing.minFret : 1
  const fretY = (fret: number) => top + ((fret - baseFret + 0.5) / 5) * (bottom - top)
  const strings = Array.from({ length: 6 }, (_, index) =>
    `<line x1="${x(index)}" y1="${top}" x2="${x(index)}" y2="${bottom}" class="string"/>`,
  ).join('')
  const frets = Array.from({ length: 6 }, (_, index) => {
    const y = top + ((bottom - top) * index) / 5
    return `<line x1="15" y1="${y}" x2="105" y2="${y}" class="fret${index === 0 && baseFret === 1 ? ' nut' : ''}"/>`
  }).join('')
  const marks = Array.from({ length: 6 }, (_, stringIndex) => {
    const fret = voicing.frets[stringIndex] ?? null
    if (fret === null) {
      return `<text x="${x(stringIndex)}" y="16" text-anchor="middle" class="mark">×</text>`
    }
    if (fret === 0) {
      return `<circle cx="${x(stringIndex)}" cy="16" r="3" class="open"/>`
    }
    if (fret < baseFret || fret >= baseFret + 5) return ''
    return `<circle cx="${x(stringIndex)}" cy="${fretY(fret)}" r="5" class="dot"/>`
  }).join('')

  return `<svg class="chord-diagram" viewBox="0 0 120 145" role="img" aria-label="${escapeHtml(slot.symbol)} chord diagram">
    <text x="110" y="${top + 8}" class="fret-label">${baseFret > 1 ? `${baseFret}fr` : ''}</text>
    ${strings}${frets}${marks}
    <text x="15" y="142" text-anchor="middle" class="string-label">6</text><text x="33" y="142" text-anchor="middle" class="string-label">5</text><text x="51" y="142" text-anchor="middle" class="string-label">4</text><text x="69" y="142" text-anchor="middle" class="string-label">3</text><text x="87" y="142" text-anchor="middle" class="string-label">2</text><text x="105" y="142" text-anchor="middle" class="string-label">1</text>
  </svg>`
}

function renderChordChart(
  name: string,
  slots: ProgressionSlot[],
  beatsPerMeasure: number,
): string {
  if (!slots.length) return ''

  const measures: { fragments: { symbol: string; roman?: string; beats: number }[]; usedBeats: number }[] = []
  slots.forEach((slot) => {
    let remaining = Number.isFinite(slot.beats) && (slot.beats ?? 0) > 0
      ? slot.beats ?? 2
      : 2
    while (remaining > 0.000001) {
      let measure = measures[measures.length - 1]
      if (!measure || measure.usedBeats >= beatsPerMeasure - 0.000001) {
        measure = { fragments: [], usedBeats: 0 }
        measures.push(measure)
      }
      const fragmentBeats = Math.min(remaining, beatsPerMeasure - measure.usedBeats)
      measure.fragments.push({ symbol: slot.symbol, roman: slot.roman, beats: fragmentBeats })
      measure.usedBeats += fragmentBeats
      remaining -= fragmentBeats
    }
  })

  const rows = Array.from({ length: Math.ceil(measures.length / 4) }, (_, rowIndex) => {
    const rowMeasures = measures.slice(rowIndex * 4, rowIndex * 4 + 4)
    const cells = rowMeasures.map((measure, columnIndex) => {
      const measureNumber = rowIndex * 4 + columnIndex + 1
      const fragments = measure.fragments.map((fragment) => `<span class="chart-chord" style="flex:${fragment.beats} 1 0%">
        <strong>${escapeHtml(fragment.symbol)}</strong>${fragment.roman ? `<small>${escapeHtml(fragment.roman)}</small>` : ''}
      </span>`).join('')
      return `<div class="chart-measure${measureNumber === measures.length ? ' section-end' : ''}"><span class="measure-number">${measureNumber}</span><div class="measure-chords">${fragments}</div></div>`
    }).join('')
    return `<div class="measure-row">${cells}</div>`
  }).join('')

  return `<section class="chart-subsection"><h3>${escapeHtml(name)}</h3>${rows}</section>`
}

export function openPrintableChordSheet(options: PrintableChordSheetOptions): void {
  const win = window.open('', '_blank')
  if (!win) return
  const modeLabel =
    options.mode === 'major'
      ? options.lang === 'zh' ? '大調' : 'Major'
      : options.mode === 'minor'
        ? options.lang === 'zh' ? '自然小調' : 'Natural Minor'
        : options.lang === 'zh' ? '和聲小調' : 'Harmonic Minor'
  const rhythm = RHYTHM_PATTERNS.find((pattern) => pattern.id === options.rhythmId)
  const rhythmLabel = rhythm
    ? options.lang === 'zh' ? rhythm.labelZh : rhythm.labelEn
    : options.rhythmId
  const translations = TRANSLATIONS[options.lang]
  const labels = options.lang === 'zh'
    ? { key: '曲調', bpm: 'BPM', meter: '拍號', capo: 'Capo', strum: '刷法', sectionA: options.sectionALabel ?? 'Section A', sectionB: options.sectionBLabel ?? 'Section B', beats: '拍', degree: '級數', fretDiagram: '和弦指型圖' }
    : { key: 'Key', bpm: 'BPM', meter: 'Time Signature', capo: 'Capo', strum: 'Strumming', sectionA: options.sectionALabel ?? 'Section A', sectionB: options.sectionBLabel ?? 'Section B', beats: 'beats', degree: 'Degree', fretDiagram: 'Chord diagrams' }
  const beatsPerMeasure = options.timeSignature === '4/4' ? 4 : options.timeSignature === '3/4' ? 3 : 6
  const renderSection = (name: string, slots: ProgressionSlot[]) => {
    if (!slots.length) return ''
    const cards = slots.map((slot, index) => `<article class="chord-card">
      <div class="chord-heading"><span class="number">${index + 1}</span><strong>${escapeHtml(slot.symbol)}</strong></div>
      <div class="degree">${escapeHtml(labels.degree)}: ${escapeHtml(slot.roman ?? '—')} · ${slot.beats ?? 2} ${escapeHtml(labels.beats)}</div>
      ${chordDiagram(slot, options)}
    </article>`).join('')
    return `<section class="diagram-subsection"><h3>${escapeHtml(name)}</h3><div class="chord-grid">${cards}</div></section>`
  }
  const renderChartSection = (name: string, slots: ProgressionSlot[]) =>
    renderChordChart(name, slots, beatsPerMeasure)
  const sheetTitle = options.title?.trim() || `FretDock · ${options.rootKey} ${modeLabel}`
  const sheetSummary = options.summary?.trim()
  const html = `<!doctype html><html lang="${options.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(sheetTitle)}</title><style>
    *{box-sizing:border-box}html,body{margin:0;background:#fff;color:#111;font:14px/1.45 Arial,"Noto Sans TC",sans-serif}body{padding:24px}.sheet{max-width:1050px;margin:0 auto}.sheet-kind{margin:0 0 4px;color:#555;font-size:11px}h1{font-size:24px;margin:0 0 7px}.sheet-summary{max-width:780px;margin:0 0 12px;color:#444;line-height:1.6}h2{font-size:18px;margin:26px 0 10px;padding-bottom:5px;border-bottom:1px solid #aaa}h3{font-size:14px;margin:15px 0 6px}.meta{display:flex;flex-wrap:wrap;gap:7px 20px;padding:10px 12px;border:1px solid #bbb;border-radius:6px}.meta span{white-space:nowrap}.toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:18px;padding:10px;border:1px solid #bbb;border-radius:6px}.toolbar button{border:1px solid #888;border-radius:4px;background:#fff;color:#111;padding:6px 9px;font:inherit;font-size:12px;cursor:pointer}.toolbar button[aria-pressed="true"]{background:#222;color:#fff;border-color:#222}.toolbar .print-button{margin-left:auto;background:#222;color:#fff}.chord-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.chord-card{min-height:205px;border:1px solid #bbb;border-radius:6px;padding:10px;text-align:center;break-inside:avoid}.chord-heading{display:flex;align-items:center;justify-content:center;gap:8px;font-size:18px}.number{font-size:11px;color:#555}.degree{font-size:12px;color:#444;margin:3px 0}.chord-diagram{width:118px;height:145px}.string,.fret{stroke:#222;stroke-width:1}.fret{stroke:#777}.nut{stroke:#111;stroke-width:3}.dot{fill:#111}.open{fill:none;stroke:#111;stroke-width:1.5}.mark{font-size:12px;fill:#111}.fret-label,.string-label{font-size:8px;fill:#444}.diagram-empty{height:145px;display:grid;place-items:center;color:#555;font-size:12px}.measure-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));break-inside:avoid}.chart-measure{position:relative;min-width:0;min-height:64px;border-left:1.5px solid #111;border-bottom:1px solid #aaa;padding:16px 4px 5px}.chart-measure.section-end{border-right:4px double #111}.measure-number{position:absolute;top:1px;left:4px;font-size:9px;color:#666}.measure-chords{display:flex;align-items:center;min-height:34px}.chart-chord{display:flex;min-width:0;flex-direction:column;align-items:center;justify-content:center;padding:2px;overflow:hidden;text-align:center}.chart-chord strong{max-width:100%;font-size:17px;line-height:1.15;overflow-wrap:anywhere}.chart-chord small{font-size:9px;color:#555}@media(max-width:700px){.chord-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.toolbar .print-button{margin-left:0}}@media print{body{padding:8mm}.no-print{display:none!important}.chord-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}.chord-card{min-height:190px}.chart-measure{min-height:56px}}
    body.mode-chart .diagram-section,body.mode-diagrams .chart-section{display:none!important}
  </style></head><body class="mode-both"><main class="sheet"><div class="toolbar no-print" role="toolbar" aria-label="${escapeHtml(translations.printModeBoth)}"><button type="button" data-print-mode="both" aria-pressed="true">${escapeHtml(translations.printModeBoth)}</button><button type="button" data-print-mode="chart" aria-pressed="false">${escapeHtml(translations.printModeChart)}</button><button type="button" data-print-mode="diagrams" aria-pressed="false">${escapeHtml(translations.printModeDiagrams)}</button><button type="button" class="print-button" id="print-now">${escapeHtml(translations.printNow)}</button></div><p class="sheet-kind">${options.lang === 'zh' ? '吉他和弦練習譜' : 'Guitar chord lead sheet'}</p><h1>${escapeHtml(sheetTitle)}</h1>${sheetSummary ? `<p class="sheet-summary">${escapeHtml(sheetSummary)}</p>` : ''}<div class="meta"><span><b>${escapeHtml(labels.key)}:</b> ${escapeHtml(options.rootKey)} ${escapeHtml(modeLabel)}</span><span><b>${escapeHtml(labels.bpm)}:</b> ${options.bpm}</span><span><b>${escapeHtml(labels.meter)}:</b> ${escapeHtml(options.timeSignature)}</span><span><b>${escapeHtml(labels.capo)}:</b> ${options.capo || (options.lang === 'zh' ? '無' : 'Off')}</span><span><b>${escapeHtml(labels.strum)}:</b> ${escapeHtml(rhythmLabel)}</span></div><section class="chart-section"><h2>${escapeHtml(translations.printChordChart)}</h2>${renderChartSection(labels.sectionA, options.sectionA)}${renderChartSection(labels.sectionB, options.sectionB)}</section><section class="diagram-section"><h2>${escapeHtml(labels.fretDiagram)}</h2>${renderSection(labels.sectionA, options.sectionA)}${renderSection(labels.sectionB, options.sectionB)}</section></main><script>document.querySelectorAll('[data-print-mode]').forEach(button=>button.addEventListener('click',()=>{const mode=button.dataset.printMode;document.body.className='mode-'+mode;document.querySelectorAll('[data-print-mode]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)))}));document.getElementById('print-now').addEventListener('click',()=>window.print());window.addEventListener('load',()=>window.setTimeout(()=>window.print(),250))</script></body></html>`
  win.document.open()
  win.document.write(html)
  win.document.close()
}
