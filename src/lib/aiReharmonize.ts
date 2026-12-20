import { Chord, Note } from 'tonal'
import type { Lang } from '../i18n'
import {
  getDiatonicChords,
  getChordInfo,
  ROOT_KEYS,
  type Mode,
  type RootKey,
  type TuningId,
} from './musicTheory'
import { getGuitarVoicings, type GuitarVoicing } from './voicings'
import { FIREBASE_AI_FUNCTION_URL } from './firebase'
import type { TimeSignature } from './rhythms'

export type AiStyleId =
  | 'citypop'
  | 'neosoul'
  | 'jazz'
  | 'jpop'
  | 'emotional'

export type AiArrangementMood = 'warm' | 'dreamy' | 'bold' | 'nostalgic'

export type AiTaskMode = 'reharmonize' | 'voicelead'

export type AiProviderPreference = 'auto' | 'gemini' | 'azure' | 'local'

export type AiProviderUsed = 'gemini' | 'azure-ai' | 'local-engine'

export interface AiReharmonizeChord {
  symbol: string
  beats: number
  reason: string
  voiceLeadNote?: string
  /** Computed guitar Voice Leading optimization */
  recommendedVoicingIndex?: number
  fretLabel?: string
  voicingTypeLabel?: string
  commonTones?: string[]
  halfStepMoves?: string[]
}

export interface AiReharmonizeResult {
  title: string
  summary: string
  voiceLeadingSummary: string
  soloScaleSuggestion: string
  practiceTip: string
  chords: AiReharmonizeChord[]
  provider: AiProviderUsed
  model: string
  fallbackNote?: string
  diagnosticDetail?: string
  authRequired?: boolean
}

export interface AiArrangementResult {
  title: string
  summary: string
  rootKey: RootKey
  mode: Mode
  bpm: number
  timeSignature: TimeSignature
  sectionA: AiReharmonizeChord[]
  sectionB: AiReharmonizeChord[]
  provider: AiProviderUsed
  model: string
  fallbackNote?: string
  authRequired?: boolean
}

export interface AiClientSettings {
  providerPreference: AiProviderPreference
  geminiApiKey: string
  azureEndpoint: string
  azureApiKey: string
  apiBaseUrl: string
}

const AI_SETTINGS_STORAGE_KEY = 'fretdock_ai_settings_v1'

export const DEFAULT_AI_SETTINGS: AiClientSettings = {
  providerPreference: 'auto',
  geminiApiKey: '',
  azureEndpoint: '',
  azureApiKey: '',
  apiBaseUrl: '',
}

export function loadAiSettings(): AiClientSettings {
  try {
    const raw = localStorage.getItem(AI_SETTINGS_STORAGE_KEY)
    if (!raw) return DEFAULT_AI_SETTINGS
    const parsed = JSON.parse(raw) as Partial<AiClientSettings> & {
      providerPreference?: string
    }
    const pref = parsed.providerPreference
    const safePref: AiProviderPreference =
      pref === 'gemini' || pref === 'azure' || pref === 'local' ? pref : 'auto'
    return {
      providerPreference: safePref,
      geminiApiKey: parsed.geminiApiKey ?? '',
      azureEndpoint: parsed.azureEndpoint ?? '',
      azureApiKey: parsed.azureApiKey ?? '',
      apiBaseUrl: parsed.apiBaseUrl ?? '',
    }
  } catch {
    return DEFAULT_AI_SETTINGS
  }
}

export function saveAiSettings(settings: AiClientSettings): void {
  try {
    localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // ignore storage errors
  }
}

export interface AiStylePreset {
  id: AiStyleId
  labelZh: string
  labelEn: string
  descZh: string
  descEn: string
}

export const AI_STYLE_PRESETS: readonly AiStylePreset[] = [
  {
    id: 'citypop',
    labelZh: 'City Pop 都會感',
    labelEn: 'City Pop',
    descZh: '大七、九音與斜線推進，清爽都會氛圍',
    descEn: 'Maj7, 9ths & glossy urban voice-leading',
  },
  {
    id: 'neosoul',
    labelZh: 'Neo-Soul / R&B',
    labelEn: 'Neo-Soul / R&B',
    descZh: 'm9、11 與三全音代理，醇厚律動感',
    descEn: 'Lush m9/11 voicings & tritone subs',
  },
  {
    id: 'jazz',
    labelZh: 'Jazz 2-5-1',
    labelEn: 'Jazz 2-5-1',
    descZh: '插入 ii7-V7 過門與變化屬和弦張力',
    descEn: 'Turnaround ii7-V7 & altered dominants',
  },
  {
    id: 'jpop',
    labelZh: '日系王道動漫',
    labelEn: 'J-Pop / Anime',
    descZh: '經過減七、副屬推進與副歌張力堆疊',
    descEn: 'Passing dim7, secondary dominants & lift',
  },
  {
    id: 'emotional',
    labelZh: '抒情電影氛圍',
    labelEn: 'Cinematic Ballad',
    descZh: 'add9、sus4 與調式互換 iv 小和弦',
    descEn: 'add9, sus4 & borrowed minor iv color',
  },
] as const

function normalizeSymbol(raw: string): string {
  return raw
    .trim()
    .replace(/Δ/g, 'maj')
    .replace(/ø/g, 'm7b5')
    .replace(/°/g, 'dim')
    .replace(/♭/g, 'b')
    .replace(/♯/g, '#')
    .replace(/\s+/g, '')
}

function voicingCenterFret(v: GuitarVoicing): number {
  return (v.minFret + v.maxFret) / 2
}

function voicingDistance(prev: GuitarVoicing, next: GuitarVoicing): number {
  const fretShift = Math.abs(voicingCenterFret(prev) - voicingCenterFret(next))
  // Reward shared MIDI notes or half-step voice-leading in upper voices
  let smoothBonus = 0
  for (const m2 of next.midiNotes) {
    let bestDiff = 12
    for (const m1 of prev.midiNotes) {
      const diff = Math.abs(m2 - m1)
      if (diff < bestDiff) bestDiff = diff
    }
    if (bestDiff === 0) smoothBonus += 1.4
    else if (bestDiff <= 2) smoothBonus += 0.9
  }
  return fretShift * 1.6 - smoothBonus
}

function formatFretSpan(v: GuitarVoicing): string {
  if (v.maxFret <= 3 && v.minFret === 0) return 'Open (0–3)'
  if (v.minFret === v.maxFret) return `Fret ${v.minFret}`
  return `Fret ${v.minFret}–${v.maxFret}`
}

function formatVoicingType(v: GuitarVoicing): string {
  if (v.type === 'drop2') return v.rootless ? 'Drop 2 RL' : 'Drop 2'
  if (v.type === 'shell') return 'Shell'
  return 'Std'
}

/**
 * Enriches every chord in an AI result with guitar Voice-Leading fret positions,
 * common tones, and half-step guide-tone motions from the previous chord.
 */
function enrichWithGuitarVoiceLeading(
  chords: AiReharmonizeChord[],
  tuningId: TuningId,
  preferFlats: boolean,
  anchorFret?: number,
): AiReharmonizeChord[] {
  let prevVoicing: GuitarVoicing | null = null
  let prevChromas: { chroma: number; name: string }[] = []

  return chords.map((chord) => {
    const { voicings } = getGuitarVoicings(chord.symbol, 'all', 'free', tuningId)
    let chosenIdx = 0
    let chosen: GuitarVoicing | null = voicings[0] ?? null

    if (voicings.length > 0 && prevVoicing) {
      let bestScore = Number.POSITIVE_INFINITY
      voicings.forEach((v, idx) => {
        const score = voicingDistance(prevVoicing!, v)
        if (score < bestScore) {
          bestScore = score
          chosenIdx = idx
          chosen = v
        }
      })
    } else if (voicings.length > 0) {
      if (typeof anchorFret === 'number' && Number.isFinite(anchorFret)) {
        // Honor the user's starting fret region (including high-fret voicings!)
        let bestDist = Number.POSITIVE_INFINITY
        voicings.forEach((v, idx) => {
          const dist = Math.abs(voicingCenterFret(v) - anchorFret)
          if (dist < bestDist) {
            bestDist = dist
            chosenIdx = idx
            chosen = v
          }
        })
      } else {
        // Pick a comfortable mid-low starting voicing (Fret 0-7)
        const comfyIdx = voicings.findIndex((v) => v.minFret <= 5 && v.maxFret <= 8)
        chosenIdx = comfyIdx >= 0 ? comfyIdx : 0
        chosen = voicings[chosenIdx] ?? voicings[0]
      }
    }

    const info = getChordInfo(chord.symbol)
    const curChromas = info.notes.map((n, i) => ({
      chroma: info.chromas[i] ?? Note.chroma(n) ?? 0,
      name: preferFlats ? Note.simplify(n) : Note.enharmonic(Note.simplify(n)) || n,
    }))

    const commonTones: string[] = []
    const halfStepMoves: string[] = []

    if (prevChromas.length > 0) {
      const seenCommon = new Set<number>()
      const seenMoves = new Set<string>()

      for (const cur of curChromas) {
        if (prevChromas.some((p) => p.chroma === cur.chroma)) {
          if (!seenCommon.has(cur.chroma)) {
            seenCommon.add(cur.chroma)
            commonTones.push(cur.name)
          }
        }
      }

      for (const prev of prevChromas) {
        if (seenCommon.has(prev.chroma)) continue
        for (const cur of curChromas) {
          if (seenCommon.has(cur.chroma)) continue
          const diff = (cur.chroma - prev.chroma + 12) % 12
          if (diff === 1 || diff === 11) {
            const label = `${prev.name}→${cur.name}`
            if (!seenMoves.has(label) && halfStepMoves.length < 2) {
              seenMoves.add(label)
              halfStepMoves.push(label)
            }
          }
        }
      }
    }

    prevVoicing = chosen
    prevChromas = curChromas

    return {
      ...chord,
      recommendedVoicingIndex: chosenIdx,
      fretLabel: chosen ? formatFretSpan(chosen) : undefined,
      voicingTypeLabel: chosen ? formatVoicingType(chosen) : undefined,
      commonTones: commonTones.slice(0, 3),
      halfStepMoves,
    }
  })
}

function validateAndSanitizeChords(
  rawChords: unknown,
  fallbackChords: { symbol: string; beats?: number }[],
  lang: Lang,
): AiReharmonizeChord[] {
  if (!Array.isArray(rawChords) || rawChords.length === 0) return []
  const cleaned: AiReharmonizeChord[] = []

  for (let i = 0; i < Math.min(rawChords.length, 12); i++) {
    const item = rawChords[i] as Partial<AiReharmonizeChord> | null
    if (!item || typeof item.symbol !== 'string') continue
    const candidate = normalizeSymbol(item.symbol)
    const info = getChordInfo(candidate)
    const fallbackSym = fallbackChords[Math.min(i, fallbackChords.length - 1)]?.symbol ?? 'C'
    const safeSymbol = info.notes.length >= 2 ? candidate : fallbackSym
    const rawBeats = Number(item.beats)
    const safeBeats =
      Number.isFinite(rawBeats) && rawBeats >= 1 && rawBeats <= 8
        ? Math.round(rawBeats)
        : (fallbackChords[Math.min(i, fallbackChords.length - 1)]?.beats ?? 4)
    const reason =
      typeof item.reason === 'string' && item.reason.trim().length > 0
        ? item.reason.trim()
        : lang === 'zh'
          ? '延伸和聲色彩並強化聲部連接。'
          : 'Enriches harmonic color and smooths voice leading.'
    const voiceLeadNote =
      typeof item.voiceLeadNote === 'string' && item.voiceLeadNote.trim().length > 0
        ? item.voiceLeadNote.trim()
        : undefined

    cleaned.push({ symbol: safeSymbol, beats: safeBeats, reason, voiceLeadNote })
  }
  return cleaned
}

function buildPrompts(params: {
  chords: { symbol: string; beats?: number; customNotes?: string[] }[]
  rootKey: RootKey
  mode: Mode
  style: AiStyleId
  taskMode: AiTaskMode
  prompt: string
  lang: Lang
}) {
  const languageRule =
    params.lang === 'zh'
      ? 'All text fields (title, summary, voiceLeadingSummary, soloScaleSuggestion, practiceTip, reason, voiceLeadNote) MUST be written in natural Traditional Chinese (繁體中文).'
      : 'All text fields (title, summary, voiceLeadingSummary, soloScaleSuggestion, practiceTip, reason, voiceLeadNote) MUST be written in concise, natural English.'

  const roleRule =
    params.taskMode === 'voicelead'
      ? 'Your focus is VOICE LEADING & HARMONIC CHECKUP: keep the core harmonic skeleton recognizable (or add subtle slash bass / passing extensions only where it dramatically smooths voice leading), and highlight common tones, half-step guide-tone lines (3rds & 7ths), and guitar fret economy.'
      : 'Your focus is STYLE REHARMONIZATION: transform the progression into the target musical style using tasteful extensions, secondary dominants, modal interchange, tritone subs, and smooth guitar voice leading.'

  const systemPrompt = [
    'You are FretDock AI Harmony & Voice-Leading Coach, an expert guitar arranger and music theory educator.',
    roleRule,
    'Use standard chord symbols compatible with tonal.js (e.g., Cmaj7, Am9, Dm7, G13, G7b9, E7, Fmaj7#11, C#dim7, G/B, Bm7b5). Avoid unicode symbols like Δ or ø; use maj7, m7b5, dim7 instead.',
    'Keep the total length between 4 and 12 slots.',
    languageRule,
    'Return ONLY a valid JSON object matching this exact schema (no markdown fences, no extra prose):',
    '{"title":"string","summary":"string","voiceLeadingSummary":"string","soloScaleSuggestion":"string","practiceTip":"string","chords":[{"symbol":"string","beats":4,"reason":"string","voiceLeadNote":"string"}]}',
  ].join('\n')

  const progText = params.chords
    .map((c, idx) => {
      const notesHint =
        c.customNotes && c.customNotes.length > 0
          ? ` [custom voicing notes: ${c.customNotes.join(', ')}]`
          : ''
      return `${idx + 1}. ${c.symbol}${notesHint} (${c.beats ?? 4} beats)`
    })
    .join(', ')

  const userPrompt = [
    `Key: ${params.rootKey} ${params.mode}`,
    `Task mode: ${params.taskMode}`,
    `Original progression: ${progText}`,
    `Target style preset: ${params.style}`,
    params.prompt.trim()
      ? `Additional user request: ${params.prompt.trim()}`
      : 'Additional user request: Make it musical, smooth on guitar fret positions, and clear for learners.',
  ].join('\n')

  return { systemPrompt, userPrompt }
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1].trim() : trimmed
  const firstBrace = candidate.indexOf('{')
  const lastBrace = candidate.lastIndexOf('}')
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error('Model response did not contain JSON')
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>
}

async function callAzureAiFoundryDirect(
  endpoint: string,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<{ data: Record<string, unknown>; model: string }> {
  const model = 'gpt-4o-mini'
  const url = endpoint.includes('/chat/completions')
    ? endpoint
    : `${endpoint.replace(/\/+$/, '')}/chat/completions`

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'api-key': apiKey,
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.7,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  })
  if (!res.ok) {
    throw new Error(`Azure AI Foundry HTTP ${res.status}`)
  }
  const json = (await res.json()) as {
    model?: string
    choices?: { message?: { content?: string } }[]
  }
  const content = json.choices?.[0]?.message?.content
  if (!content) throw new Error('Empty Azure AI Foundry response')
  return { data: extractJsonObject(content), model: json.model || model }
}

async function callGeminiDirect(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<{ data: Record<string, unknown>; model: string }> {
  const models = ['gemini-3.8-flash-lite', 'gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite']
  let lastErr = 'Gemini failed'

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`
    const thinkingConfigs: (Record<string, unknown> | undefined)[] = /^gemini-3/i.test(model)
      ? [{ thinkingLevel: 'minimal' }, { thinkingBudget: 0 }, { thinkingLevel: 'low' }, undefined]
      : /^gemini-2\.5/i.test(model)
        ? [{ thinkingBudget: 0 }, undefined]
        : [undefined]

    let res: Response | null = null
    for (const thinkingConfig of thinkingConfigs) {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.65,
            maxOutputTokens: 1200,
            responseMimeType: 'application/json',
            ...(thinkingConfig ? { thinkingConfig } : {}),
          },
        }),
      })
      if (res.status !== 400) break
    }
    if (res && res.ok) {
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[]
      }
      const content = json.candidates?.[0]?.content?.parts?.[0]?.text
      if (!content) {
        lastErr = `Empty response from ${model}`
        continue
      }
      return { data: extractJsonObject(content), model }
    }
    const status = res?.status ?? 0
    lastErr = `Gemini (${model}) HTTP ${status}`
    if (status !== 404 && status !== 503 && status !== 429) break
  }
  throw new Error(lastErr)
}

function parseRawResult(
  data: Record<string, unknown>,
  fallbackChords: { symbol: string; beats?: number }[],
  provider: AiProviderUsed,
  model: string,
  lang: Lang,
  tuningId: TuningId,
  rootKey: RootKey,
  anchorFret?: number,
): AiReharmonizeResult {
  const sanitized = validateAndSanitizeChords(data.chords, fallbackChords, lang)
  if (sanitized.length === 0) {
    throw new Error('No valid chords returned by model')
  }
  const preferFlats = ['F', 'Bb', 'Eb', 'Ab', 'Db'].includes(rootKey)
  const chords = enrichWithGuitarVoiceLeading(sanitized, tuningId, preferFlats, anchorFret)

  return {
    title:
      typeof data.title === 'string' && data.title.trim()
        ? data.title.trim()
        : lang === 'zh'
          ? 'AI 和聲改編與聲部導引'
          : 'AI Reharmonization & Voice Leading',
    summary:
      typeof data.summary === 'string' && data.summary.trim()
        ? data.summary.trim()
        : lang === 'zh'
          ? '已依指定風格強化延伸音與聲部推進。'
          : 'Enhanced chord extensions and voice-leading for the target style.',
    voiceLeadingSummary:
      typeof data.voiceLeadingSummary === 'string' && data.voiceLeadingSummary.trim()
        ? data.voiceLeadingSummary.trim()
        : lang === 'zh'
          ? '已透過吉他指板演算法自動配對相鄰最小移動把位，保留共同音並突顯導音半音連接。'
          : 'Auto-matched minimal-shift guitar voicings preserving common tones and guide-tone half-steps.',
    soloScaleSuggestion:
      typeof data.soloScaleSuggestion === 'string' && data.soloScaleSuggestion.trim()
        ? data.soloScaleSuggestion.trim()
        : lang === 'zh'
          ? `建議使用 ${rootKey} 大調五聲音階打底，在延伸和弦處強調 3 音與 7 音（Guide Tones）。`
          : `Anchor solos with ${rootKey} Pentatonic, targeting 3rds and 7ths on extended chords.`,
    practiceTip:
      typeof data.practiceTip === 'string' && data.practiceTip.trim()
        ? data.practiceTip.trim()
        : lang === 'zh'
          ? '套用時會自動帶入最佳 Voice Leading 把位，可直接按播放觀察指板移動！'
          : 'Applying auto-assigns optimal Voice-Leading fret positions—hit Play to watch smooth shifts.',
    chords,
    provider,
    model,
  }
}

function buildLocalSmartReharmonize(params: {
  chords: { symbol: string; beats?: number; customNotes?: string[] }[]
  rootKey: RootKey
  mode: Mode
  style: AiStyleId
  taskMode: AiTaskMode
  lang: Lang
  tuningId: TuningId
  anchorFret?: number
  fallbackNote?: string
  diagnosticDetail?: string
}): AiReharmonizeResult {
  const {
    chords,
    rootKey,
    mode,
    style,
    taskMode,
    lang,
    tuningId,
    anchorFret,
    fallbackNote,
    diagnosticDetail,
  } = params
  const preferFlats = ['F', 'Bb', 'Eb', 'Ab', 'Db'].includes(rootKey)
  const formatRoot = (note: string) => {
    const simplified = Note.simplify(note)
    if (!preferFlats && simplified.includes('b')) {
      return Note.enharmonic(simplified)
    }
    return simplified
  }

  const out: AiReharmonizeChord[] = []

  if (taskMode === 'voicelead') {
    chords.forEach((slot) => {
      const parsed = Chord.get(normalizeSymbol(slot.symbol))
      const tonic = parsed.tonic || slot.customNotes?.[0] || rootKey
      const beats = slot.beats ?? 4
      const upgraded =
        parsed.notes.length === 0
          ? `${tonic}maj7`
          : parsed.notes.length <= 3
            ? parsed.quality === 'Minor'
              ? `${tonic}m7`
              : `${tonic}maj7`
            : normalizeSymbol(slot.symbol)
      out.push({
        symbol: upgraded,
        beats,
        reason:
          lang === 'zh'
            ? `保留原進行骨架，以 ${upgraded} 強化 3 音與 7 音聲部導引線條。`
            : `Preserves core harmony while exposing 3rd/7th guide tones via ${upgraded}.`,
      })
    })
  } else {
    chords.forEach((slot, idx) => {
      const parsed = Chord.get(normalizeSymbol(slot.symbol))
      const tonic = parsed.tonic || slot.customNotes?.[0] || rootKey
      const quality = parsed.quality
      const beats = slot.beats ?? 4
      const isLast = idx === chords.length - 1
      const nextSlot = chords[idx + 1]
      const nextTonic = nextSlot
        ? Chord.get(normalizeSymbol(nextSlot.symbol)).tonic ||
          nextSlot.customNotes?.[0] ||
          null
        : null

      if (style === 'citypop') {
        if (quality === 'Minor') {
          out.push({
            symbol: `${tonic}m9`,
            beats,
            reason:
              lang === 'zh'
                ? `將 ${slot.symbol} 升級為 m9，增加都會夜色的柔軟九音色彩。`
                : `Upgrades ${slot.symbol} to m9 for a silky urban ninth color.`,
          })
        } else if (isLast) {
          const halfAbove = formatRoot(Note.transpose(tonic, '2m'))
          out.push({
            symbol: `${tonic}13`,
            beats: Math.max(2, Math.floor(beats / 2)),
            reason:
              lang === 'zh'
                ? `使用 13 和弦作為屬和弦，保留明亮又不刺耳的 City Pop 推力。`
                : `Uses a 13th dominant for bright, breezy City Pop resolution.`,
          })
          if (beats >= 2 && out.length < 11) {
            out.push({
              symbol: `${halfAbove}7`,
              beats: Math.max(2, Math.ceil(beats / 2)),
              reason:
                lang === 'zh'
                  ? `補上三全音代理過門 ${halfAbove}7，半音滑回主和弦更有律動感。`
                  : `Adds tritone-sub passing chord ${halfAbove}7 for a chromatic groove back home.`,
            })
          }
        } else {
          out.push({
            symbol: `${tonic}maj7`,
            beats,
            reason:
              lang === 'zh'
                ? `改為 ${tonic}maj7 大七和弦，讓和聲更寬廣、有日系都會透明感。`
                : `Turns ${slot.symbol} into ${tonic}maj7 for glossy, wide harmonic shimmer.`,
          })
        }
        return
      }

      if (style === 'neosoul') {
        if (quality === 'Minor') {
          out.push({
            symbol: `${tonic}m11`,
            beats,
            reason:
              lang === 'zh'
                ? `改用 ${tonic}m11，厚實的十一音是 Neo-Soul 招牌聲響。`
                : `Revoices as ${tonic}m11—the signature lush Neo-Soul minor color.`,
          })
        } else if (isLast) {
          out.push({
            symbol: `${tonic}7#9`,
            beats,
            reason:
              lang === 'zh'
                ? `結尾使用 ${tonic}7#9 變化屬和弦，營造微醺 R&B 張力。`
                : `Uses altered dominant ${tonic}7#9 for gritty, soulful tension.`,
          })
        } else {
          out.push({
            symbol: `${tonic}maj9`,
            beats,
            reason:
              lang === 'zh'
                ? `升級為 ${tonic}maj9，搭配電吉他清音與滑音極具醇厚感。`
                : `Upgrades to ${tonic}maj9 for warm R&B voicings and chord slides.`,
          })
        }
        return
      }

      if (style === 'jazz') {
        if (isLast) {
          const iiRoot = formatRoot(Note.transpose(tonic, '5P'))
          out.push({
            symbol: `${iiRoot}m7`,
            beats: Math.max(2, Math.floor(beats / 2)),
            reason:
              lang === 'zh'
                ? `在屬和弦前拆分出 ii7（${iiRoot}m7），建立經典爵士 2-5 推進。`
                : `Splits into ii7 (${iiRoot}m7) to set up a classic Jazz 2-5 cadence.`,
          })
          out.push({
            symbol: `${tonic}7b9`,
            beats: Math.max(2, Math.ceil(beats / 2)),
            reason:
              lang === 'zh'
                ? `使用 ${tonic}7b9 變化屬和弦，強化回到第一級的爵士解決張力。`
                : `Applies altered ${tonic}7b9 for authentic Jazz turnaround tension.`,
          })
        } else if (quality === 'Minor') {
          out.push({
            symbol: `${tonic}m7`,
            beats,
            reason:
              lang === 'zh'
                ? `轉為標準爵士小七和弦 ${tonic}m7，方便接續 Drop 2 把位。`
                : `Voiced as standard Jazz ${tonic}m7, ideal for Drop 2 comping.`,
          })
        } else {
          out.push({
            symbol: `${tonic}maj7`,
            beats,
            reason:
              lang === 'zh'
                ? `以大七和弦 ${tonic}maj7 鋪底，保持爵士和聲穩定度。`
                : `Establishes Jazz major-7th color with ${tonic}maj7.`,
          })
        }
        return
      }

      if (style === 'jpop') {
        if (quality === 'Major' && nextTonic && idx === 0 && out.length < 10) {
          const passingDim = formatRoot(Note.transpose(tonic, '2m'))
          out.push({
            symbol: `${tonic}maj7`,
            beats: Math.max(2, Math.floor(beats / 2)),
            reason:
              lang === 'zh'
                ? `以清亮的大七和弦開場，保留日系流行爽朗聽感。`
                : `Opens with bright ${tonic}maj7 for crisp J-Pop clarity.`,
          })
          out.push({
            symbol: `${passingDim}dim7`,
            beats: Math.max(2, Math.ceil(beats / 2)),
            reason:
              lang === 'zh'
                ? `加入半音經過減七 ${passingDim}dim7，經典動漫歌的低音上行推力。`
                : `Inserts passing ${passingDim}dim7 for classic anime chromatic bass lift.`,
          })
        } else if (quality === 'Minor') {
          out.push({
            symbol: `${tonic}m7`,
            beats,
            reason:
              lang === 'zh'
                ? `使用小七和弦柔化情緒轉折，讓旋律線更容易貼合。`
                : `Softens emotional turn with ${tonic}m7 to support vocal melodies.`,
          })
        } else if (isLast) {
          out.push({
            symbol: `${tonic}7sus4`,
            beats,
            reason:
              lang === 'zh'
                ? `以 ${tonic}7sus4 製造懸浮期待感，引爆下一段副歌。`
                : `Creates suspended lift with ${tonic}7sus4 leading into the chorus.`,
          })
        } else {
          out.push({
            symbol: `${tonic}add9`,
            beats,
            reason:
              lang === 'zh'
                ? `加入 add9 開放弦色彩，在木吉他與電吉他刷弦上都非常亮眼。`
                : `Adds sparkling add9 shimmer that rings beautifully on guitar.`,
          })
        }
        return
      }

      if (isLast) {
        const minorIv = formatRoot(Note.transpose(rootKey, '4P'))
        out.push({
          symbol: `${minorIv}m6`,
          beats,
          reason:
            lang === 'zh'
              ? `借用平行小調的 ivm6（${minorIv}m6）做調式互換，帶出催淚電影收尾感。`
              : `Borrows parallel minor ivm6 (${minorIv}m6) for a poignant cinematic resolution.`,
        })
      } else if (quality === 'Minor') {
        out.push({
          symbol: `${tonic}m9`,
          beats,
          reason:
            lang === 'zh'
              ? `以 ${tonic}m9 延展空間感，適合慢板指彈分解和弦。`
              : `Extends to ${tonic}m9 for spacious, introspective fingerpicking.`,
        })
      } else {
        out.push({
          symbol: `${tonic}add9`,
          beats,
          reason:
            lang === 'zh'
              ? `使用 ${tonic}add9 營造清澈開闊的敘事氛圍。`
              : `Uses ${tonic}add9 for an open, emotional storytelling feel.`,
        })
      }
    })
  }

  const enriched = enrichWithGuitarVoiceLeading(out.slice(0, 12), tuningId, preferFlats, anchorFret)
  const preset = AI_STYLE_PRESETS.find((p) => p.id === style) ?? AI_STYLE_PRESETS[0]

  return {
    title:
      taskMode === 'voicelead'
        ? lang === 'zh'
          ? 'Voice Leading 聲部導引健檢'
          : 'Voice Leading & Fret Economy Checkup'
        : lang === 'zh'
          ? `${preset.labelZh}・和聲改編`
          : `${preset.labelEn} Reharmonization`,
    summary:
      taskMode === 'voicelead'
        ? lang === 'zh'
          ? `保留 ${rootKey} ${mode} 原始骨架，自動計算每格最小把位移動距離，並標出共同音與半音導引。`
          : `Preserves your ${rootKey} ${mode} skeleton while optimizing minimal fret shifts and highlighting common tones.`
        : lang === 'zh'
          ? `針對 ${rootKey} 調原始進行套用「${preset.labelZh}」延伸音與代理和弦，並同步計算吉他最佳 Voice Leading 把位。`
          : `Reharmonized your ${rootKey} progression in ${preset.labelEn} style with optimized guitar Voice Leading.`,
    voiceLeadingSummary:
      lang === 'zh'
        ? '系統已從每格所有標準／Drop 2 指型中，挑選與前一格把位距離最小、共同音最多的連貫指型。'
        : 'Selected minimal-shift guitar voicings across standard & Drop 2 shapes to maximize common-tone continuity.',
    soloScaleSuggestion:
      lang === 'zh'
        ? `${rootKey} ${mode === 'major' ? '大調五聲 / Ionian' : '小調五聲 / Blues'} 音階打底，換和弦瞬間優先落在新和弦的 3 音或 7 音。`
        : `${rootKey} ${mode === 'major' ? 'Major Pentatonic / Ionian' : 'Minor Pentatonic / Blues'} — land on 3rds or 7ths on chord changes.`,
    practiceTip:
      lang === 'zh'
        ? '點擊「套用並鎖定 Voice Leading 把位」後直接播放，即可在指板上看到每格順暢換把！'
        : 'Apply with Voice-Leading fret positions locked and press Play to follow minimal hand movement on the fretboard.',
    chords: enriched,
    provider: 'local-engine',
    model: 'FretDock Harmony Engine',
    fallbackNote,
    diagnosticDetail,
  }
}

export async function requestAiReharmonize(params: {
  chords: { symbol: string; beats?: number; customNotes?: string[] }[]
  rootKey: RootKey
  mode: Mode
  tuningId: TuningId
  style: AiStyleId
  taskMode: AiTaskMode
  prompt: string
  lang: Lang
  settings: AiClientSettings
  anchorFret?: number
  isSignedIn?: boolean
  authToken?: string | null
}): Promise<AiReharmonizeResult> {
  const {
    chords,
    rootKey,
    mode,
    tuningId,
    style,
    taskMode,
    prompt,
    lang,
    settings,
    anchorFret,
    isSignedIn = false,
    authToken = null,
  } = params

  if (settings.providerPreference === 'local') {
    return buildLocalSmartReharmonize({
      chords,
      rootKey,
      mode,
      style,
      taskMode,
      lang,
      tuningId,
      anchorFret,
    })
  }

  const { systemPrompt, userPrompt } = buildPrompts({
    chords,
    rootKey,
    mode,
    style,
    taskMode,
    prompt,
    lang,
  })

  const errors: string[] = []
  const hasAzureDirect =
    Boolean(settings.azureEndpoint.trim()) && Boolean(settings.azureApiKey.trim())
  const hasDirectKeys = Boolean(settings.geminiApiKey.trim()) || hasAzureDirect
  const isExtension =
    typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:'

  if (hasDirectKeys) {
    const order: ('gemini' | 'azure')[] =
      settings.providerPreference === 'azure'
        ? ['azure']
        : settings.providerPreference === 'gemini'
          ? ['gemini']
          : ['gemini', 'azure']

    for (const p of order) {
      try {
        if (p === 'gemini' && settings.geminiApiKey.trim()) {
          const { data, model } = await callGeminiDirect(
            settings.geminiApiKey.trim(),
            systemPrompt,
            userPrompt,
          )
          return parseRawResult(data, chords, 'gemini', model, lang, tuningId, rootKey, anchorFret)
        }
        if (p === 'azure' && hasAzureDirect) {
          const { data, model } = await callAzureAiFoundryDirect(
            settings.azureEndpoint.trim(),
            settings.azureApiKey.trim(),
            systemPrompt,
            userPrompt,
          )
          return parseRawResult(data, chords, 'azure-ai', model, lang, tuningId, rootKey, anchorFret)
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err))
      }
    }
  }

  const baseUrl = settings.apiBaseUrl.trim().replace(/\/+$/, '')
  const firebaseEndpoint = FIREBASE_AI_FUNCTION_URL
  const useFirebaseFunction = Boolean(firebaseEndpoint) && !baseUrl

  // Guest mode when cloud AI requires Firebase sign-in: return friendly local trial immediately
  if (useFirebaseFunction && !isSignedIn) {
    return {
      ...buildLocalSmartReharmonize({
        chords,
        rootKey,
        mode,
        style,
        taskMode,
        lang,
        tuningId,
        anchorFret,
        fallbackNote:
          lang === 'zh'
            ? '目前為訪客離線試用模式（本地樂理引擎）。登入 Google 帳號即可啟用 Gemini 雲端 AI 編曲教練！'
            : 'Guest trial mode (Local Harmony Engine). Sign in with Google to unlock Gemini Cloud AI!',
      }),
      authRequired: true,
    }
  }

  const endpoint = useFirebaseFunction
    ? firebaseEndpoint
    : `${baseUrl}/api/ai-reharmonize`
  const canTryServerless = useFirebaseFunction || !isExtension || Boolean(baseUrl)

  if (canTryServerless) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          chords,
          rootKey,
          mode,
          style,
          taskMode,
          prompt,
          lang,
          providerPreference: settings.providerPreference,
        }),
      })
      if (res.ok) {
        const json = (await res.json()) as {
          provider: AiProviderUsed
          model: string
          result: Record<string, unknown>
        }
        return parseRawResult(
          json.result,
          chords,
          json.provider,
          json.model,
          lang,
          tuningId,
          rootKey,
          anchorFret,
        )
      }
      if (res.status === 401) {
        return {
          ...buildLocalSmartReharmonize({
            chords,
            rootKey,
            mode,
            style,
            taskMode,
            lang,
            tuningId,
            anchorFret,
            fallbackNote:
              lang === 'zh'
                ? '請先登入 Google 帳號以使用 Gemini 雲端 AI；本次先以本地樂理引擎提供試用結果。'
                : 'Sign in with Google to use Gemini Cloud AI — showing Local Harmony Engine result.',
          }),
          authRequired: true,
        }
      }
      const errBody = (await res.json().catch(() => null)) as { error?: string } | null
      errors.push(errBody?.error ? errBody.error : `Server HTTP ${res.status}`)
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err))
    }
  }

  const fallbackNote =
    lang === 'zh'
      ? '雲端 AI 暫時無法連線，已自動切換為 FretDock 本地樂理與 Voice Leading 引擎（可在右上角⚙檢查金鑰或引擎設定）。'
      : 'Cloud AI unreachable — seamlessly switched to FretDock Local Harmony & Voice-Leading Engine.'

  return buildLocalSmartReharmonize({
    chords,
    rootKey,
    mode,
    style,
    taskMode,
    lang,
    tuningId,
    anchorFret,
    fallbackNote,
    diagnosticDetail: errors.length > 0 ? errors.join(' | ') : undefined,
  })
}

export interface AiArrangementRequest {
  prompt: string
  style: AiStyleId
  mood?: AiArrangementMood
  localVariation?: number
  rootKey?: RootKey
  mode?: Mode
  bpm?: number
  timeSignature?: TimeSignature
  tuningId?: TuningId
  lang: Lang
  settings: AiClientSettings
  isSignedIn?: boolean
  authToken?: string | null
}

function arrangementMoodLabel(mood: AiArrangementMood | undefined, lang: Lang): string {
  const labels: Record<AiArrangementMood, { zh: string; en: string }> = {
    warm: { zh: '溫暖', en: 'warm' },
    dreamy: { zh: '夢幻', en: 'dreamy' },
    bold: { zh: '有力量', en: 'bold' },
    nostalgic: { zh: '懷舊', en: 'nostalgic' },
  }
  return labels[mood ?? 'nostalgic'][lang]
}

function buildArrangementPrompts(params: AiArrangementRequest): {
  systemPrompt: string
  userPrompt: string
} {
  const systemPrompt = [
    'You are FretDock AI, an expert guitar arranger who creates clear, playable chord arrangements for guitar learners.',
    'Create a fresh arrangement from the user idea. Return exactly four chords for sectionA (verse) and four chords for sectionB (chorus). Each chord represents one full measure and must use the requested time signature beat count.',
    'Choose a comfortable guitar key when the requested key is auto. Prefer common guitar-friendly chord symbols compatible with tonal.js. Avoid unicode symbols such as Δ or ø.',
    'Choose a tempo between 40 and 240 BPM. Keep title under 80 characters, summary under 240 characters, and each plain-language chord reason under 160 characters.',
    params.lang === 'zh'
      ? 'Write all text in natural Traditional Chinese. Explain listening or playing effects in everyday language without depending on theory jargon.'
      : 'Write all text in concise, natural English. Explain listening or playing effects in everyday language without depending on theory jargon.',
    'Return ONLY valid JSON matching this schema: {"title":"string","summary":"string","rootKey":"C","mode":"major","bpm":92,"timeSignature":"4/4","sectionA":[{"symbol":"Cmaj7","beats":4,"reason":"string"},{"symbol":"Am7","beats":4,"reason":"string"},{"symbol":"Fmaj7","beats":4,"reason":"string"},{"symbol":"G7","beats":4,"reason":"string"}],"sectionB":[{"symbol":"Fmaj7","beats":4,"reason":"string"},{"symbol":"G7","beats":4,"reason":"string"},{"symbol":"Cmaj7","beats":4,"reason":"string"},{"symbol":"Am7","beats":4,"reason":"string"}]}',
  ].join('\n')

  const userPrompt = [
    `Requested key: ${params.rootKey ?? 'auto'}`,
    `Requested mode: ${params.mode ?? 'auto'}`,
    `Requested mood: ${arrangementMoodLabel(params.mood, params.lang)}`,
    `Time signature: ${params.timeSignature ?? '4/4'}`,
    `Requested tempo: ${params.bpm ?? 'choose between 60 and 140 BPM'}`,
    `Target style preset: ${params.style}`,
    `User idea: ${params.prompt.trim() || 'Create a memorable, beginner-friendly guitar arrangement.'}`,
  ].join('\n')

  return { systemPrompt, userPrompt }
}

function parseArrangementResult(
  raw: unknown,
  params: AiArrangementRequest,
  provider: AiProviderUsed,
  model: string,
): AiArrangementResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('AI returned an invalid arrangement')
  }
  const data = raw as Record<string, unknown>
  const rootValue = params.rootKey ?? data.rootKey
  const modeValue = params.mode ?? data.mode
  const rootKey = typeof rootValue === 'string' && ROOT_KEYS.includes(rootValue as RootKey)
    ? rootValue as RootKey
    : null
  const mode = modeValue === 'major' || modeValue === 'minor' || modeValue === 'harmonicMinor'
    ? modeValue
    : null
  const timeSignature = params.timeSignature ?? data.timeSignature
  const validTimeSignature =
    timeSignature === '4/4' || timeSignature === '3/4' || timeSignature === '6/8'
      ? timeSignature
      : null
  const bpmValue = params.bpm ?? data.bpm
  if (
    !rootKey ||
    !mode ||
    !validTimeSignature ||
    typeof bpmValue !== 'number' ||
    !Number.isInteger(bpmValue) ||
    bpmValue < 40 ||
    bpmValue > 240
  ) {
    throw new Error('AI returned invalid arrangement settings')
  }

  const beatsPerMeasure = validTimeSignature === '3/4' ? 3 : validTimeSignature === '6/8' ? 6 : 4
  const normalizeSection = (value: unknown): AiReharmonizeChord[] => {
    if (!Array.isArray(value) || value.length !== 4) {
      throw new Error('AI must return four chords for each section')
    }
    return value.map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error('AI returned an invalid chord')
      }
      const chord = item as Record<string, unknown>
      const symbol = typeof chord.symbol === 'string' ? normalizeSymbol(chord.symbol) : ''
      const reason = typeof chord.reason === 'string' ? chord.reason.trim() : ''
      if (
        symbol.length === 0 ||
        symbol.length > 32 ||
        getChordInfo(symbol).notes.length < 2 ||
        reason.length === 0 ||
        reason.length > 160
      ) {
        throw new Error('AI returned an invalid chord symbol or explanation')
      }
      return { symbol, beats: beatsPerMeasure, reason }
    })
  }

  const unvoiced = [...normalizeSection(data.sectionA), ...normalizeSection(data.sectionB)]
  const preferFlats = ['F', 'Bb', 'Eb', 'Ab', 'Db'].includes(rootKey)
  const enriched = enrichWithGuitarVoiceLeading(unvoiced, params.tuningId ?? 'standard', preferFlats)
  const title = typeof data.title === 'string' ? data.title.trim() : ''
  const summary = typeof data.summary === 'string' ? data.summary.trim() : ''
  if (!title || title.length > 80 || !summary || summary.length > 240) {
    throw new Error('AI returned an invalid title or summary')
  }

  return {
    title,
    summary,
    rootKey,
    mode,
    bpm: bpmValue,
    timeSignature: validTimeSignature,
    sectionA: enriched.slice(0, 4),
    sectionB: enriched.slice(4, 8),
    provider,
    model,
  }
}

function buildLocalArrangement(
  params: AiArrangementRequest,
  note?: string,
  authRequired = false,
): AiArrangementResult {
  const rootKey = params.rootKey ?? 'C'
  const mode = params.mode ?? 'major'
  const timeSignature = params.timeSignature ?? '4/4'
  const bpm = params.bpm ?? 92
  const chords = getDiatonicChords(rootKey, mode, 'seventh')
  const orders: Record<AiStyleId, { sectionA: number[]; sectionB: number[] }> = {
    citypop: { sectionA: [0, 5, 3, 4], sectionB: [3, 4, 0, 5] },
    neosoul: { sectionA: [0, 3, 5, 4], sectionB: [5, 3, 0, 4] },
    jazz: { sectionA: [0, 5, 1, 4], sectionB: [1, 4, 0, 5] },
    jpop: { sectionA: [0, 4, 5, 3], sectionB: [3, 4, 0, 5] },
    emotional: { sectionA: [0, 5, 3, 4], sectionB: [5, 3, 0, 4] },
  }
  const alternateOrders: Record<AiStyleId, { sectionA: number[]; sectionB: number[] }> = {
    citypop: { sectionA: [0, 5, 1, 4], sectionB: [3, 4, 5, 0] },
    neosoul: { sectionA: [0, 5, 3, 4], sectionB: [5, 4, 0, 3] },
    jazz: { sectionA: [0, 5, 3, 4], sectionB: [5, 3, 0, 4] },
    jpop: { sectionA: [0, 4, 3, 5], sectionB: [3, 4, 5, 0] },
    emotional: { sectionA: [0, 3, 5, 4], sectionB: [5, 4, 0, 3] },
  }
  const adjustDegreeForMood: Record<AiArrangementMood, (degreeIndex: number) => number> = {
    warm: (degreeIndex) => degreeIndex === 4 ? 5 : degreeIndex,
    dreamy: (degreeIndex) => degreeIndex === 4 ? 5 : degreeIndex === 3 ? 1 : degreeIndex,
    bold: (degreeIndex) => [1, 2, 5].includes(degreeIndex) ? 4 : degreeIndex,
    nostalgic: (degreeIndex) => degreeIndex,
  }
  const adjustDegree = adjustDegreeForMood[params.mood ?? 'nostalgic']
  const variation = Math.abs(Math.trunc(params.localVariation ?? 0)) % 2
  const order = variation === 0 ? orders[params.style] : alternateOrders[params.style]
  const beats = timeSignature === '3/4' ? 3 : timeSignature === '6/8' ? 6 : 4
  const createSection = (indices: number[], sectionName: string) => {
    const adjustedDegrees: number[] = []
    indices.forEach((degreeIndex) => {
      const adjustedDegree = adjustDegree(degreeIndex)
      const previousDegree = adjustedDegrees.at(-1)
      if (adjustedDegree === previousDegree) {
        const fallbackDegree = [degreeIndex, 0, 3, 5, 4, 2, 1, 6]
          .find((candidate) => candidate !== previousDegree)
        adjustedDegrees.push(fallbackDegree ?? adjustedDegree)
      } else {
        adjustedDegrees.push(adjustedDegree)
      }
    })

    return adjustedDegrees.map((degreeIndex, index) => {
      const chord = chords[degreeIndex] ?? chords[index]
      return {
        symbol: chord?.symbol ?? rootKey,
        beats,
        reason:
          params.lang === 'zh'
            ? sectionName === 'verse'
              ? '主歌先用熟悉的和弦走向，讓旋律有空間展開。'
              : '副歌把和弦推向更明亮的方向，讓情緒自然抬高。'
            : sectionName === 'verse'
              ? 'The verse uses a familiar progression that leaves room for a melody.'
              : 'The chorus moves brighter to give the section a natural lift.',
      }
    })
  }
  const raw = {
    title: params.lang === 'zh' ? '本機和弦範例' : 'Local Chord Example',
    summary:
      params.lang === 'zh'
        ? '用熟悉的和弦鋪陳主歌，再讓副歌的情緒自然往上走。'
        : 'A familiar verse opens the arrangement before the chorus lifts the mood.',
    rootKey,
    mode,
    bpm,
    timeSignature,
    sectionA: createSection(order.sectionA, 'verse'),
    sectionB: createSection(order.sectionB, 'chorus'),
  }
  const result = parseArrangementResult(raw, params, 'local-engine', 'FretDock Local Arrangement')
  return {
    ...result,
    ...(note ? { fallbackNote: note } : {}),
    ...(authRequired ? { authRequired: true } : {}),
  }
}

export async function requestAiArrangement(
  params: AiArrangementRequest,
): Promise<AiArrangementResult> {
  const { settings, lang, isSignedIn = false, authToken = null } = params
  const tuningId = params.tuningId ?? 'standard'
  const localNote =
    lang === 'zh'
      ? '目前顯示依曲風和情緒組合的本機和弦範例；不會解讀自由文字。'
      : 'Showing a local example based on the selected style and mood; it does not interpret free-text prompts.'
  if (settings.providerPreference === 'local') {
    return buildLocalArrangement(params, localNote)
  }

  const { systemPrompt, userPrompt } = buildArrangementPrompts(params)
  const errors: string[] = []
  const hasAzureDirect = Boolean(settings.azureEndpoint.trim()) && Boolean(settings.azureApiKey.trim())
  const hasDirectKeys = Boolean(settings.geminiApiKey.trim()) || hasAzureDirect
  const order: ('gemini' | 'azure')[] =
    settings.providerPreference === 'azure'
      ? ['azure']
      : settings.providerPreference === 'gemini'
        ? ['gemini']
        : ['gemini', 'azure']

  if (hasDirectKeys) {
    for (const provider of order) {
      try {
        if (provider === 'gemini' && settings.geminiApiKey.trim()) {
          const { data, model } = await callGeminiDirect(
            settings.geminiApiKey.trim(),
            systemPrompt,
            userPrompt,
          )
          return parseArrangementResult(data, { ...params, tuningId }, 'gemini', model)
        }
        if (provider === 'azure' && hasAzureDirect) {
          const { data, model } = await callAzureAiFoundryDirect(
            settings.azureEndpoint.trim(),
            settings.azureApiKey.trim(),
            systemPrompt,
            userPrompt,
          )
          return parseArrangementResult(data, { ...params, tuningId }, 'azure-ai', model)
        }
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error))
      }
    }
  }

  const baseUrl = settings.apiBaseUrl.trim().replace(/\/+$/, '')
  const firebaseEndpoint = FIREBASE_AI_FUNCTION_URL
  const useFirebaseFunction = Boolean(firebaseEndpoint) && !baseUrl
  if (!isSignedIn && !hasDirectKeys && !baseUrl) {
    return buildLocalArrangement(
      params,
      lang === 'zh'
        ? '雲端 AI 需要登入 Google；目前先顯示本機和弦範例。'
        : 'Google sign-in is required for cloud AI; showing a local chord example.',
      true,
    )
  }

  const endpoint = useFirebaseFunction
    ? firebaseEndpoint
    : `${baseUrl}/api/ai-reharmonize`
  const isExtension = typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:'
  const canTryServerless = useFirebaseFunction || !isExtension || Boolean(baseUrl)
  if (canTryServerless) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (authToken) headers.Authorization = `Bearer ${authToken}`
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          chords: [],
          rootKey: params.rootKey ?? 'auto',
          mode: params.mode ?? 'auto',
          style: params.style,
          mood: params.mood ?? 'nostalgic',
          taskMode: 'generate',
          bpm: params.bpm,
          timeSignature: params.timeSignature ?? '4/4',
          prompt: params.prompt,
          lang,
          providerPreference: settings.providerPreference,
        }),
      })
      if (response.ok) {
        const payload = (await response.json()) as {
          provider: AiProviderUsed
          model: string
          result: unknown
        }
        return parseArrangementResult(
          payload.result,
          { ...params, tuningId },
          payload.provider,
          payload.model,
        )
      }
      if (response.status === 401) {
        return buildLocalArrangement(
          params,
          lang === 'zh'
            ? '請先登入 Google 使用雲端 AI；目前先顯示本機和弦範例。'
            : 'Sign in with Google to use cloud AI; showing a local chord example.',
          true,
        )
      }
      const body = (await response.json().catch(() => null)) as { error?: string } | null
      errors.push(body?.error ?? `Server HTTP ${response.status}`)
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error))
    }
  }

  return buildLocalArrangement(params, localNote)
}
