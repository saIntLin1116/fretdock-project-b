import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Gauge,
  Hand,
  HelpCircle,
  Loader2,
  Music2,
  Play,
  Plus,
  Radio,
  Repeat,
  RotateCcw,
  Save,
  Square,
  Timer,
  Trash2,
  Volume2,
  Youtube,
} from 'lucide-react'
import type { Lang } from '../i18n'
import { audioEngine } from '../lib/audio'
import { detectBpmFromTabAudio } from '../lib/bpmDetector'
import { setChordDragData } from '../lib/dnd'
import {
  GUITAR_TUNINGS,
  detectKeyFromChords,
  getChordInfo,
  transposeChordSymbol,
  type Mode,
  type RootKey,
  type TuningId,
} from '../lib/musicTheory'
import { getGuitarVoicings } from '../lib/voicings'
import { Tooltip } from './Tooltip'
import { VerticalChordBox } from './VerticalChordBox'

export interface SavedVideoLoop {
  id: string
  videoId: string
  name: string
  startSec: number
  endSec: number
  bpm: number
  chordsText: string
  updatedAt?: number
}

export interface ImportedStudioChord {
  symbol: string
  beats: number
  section?: string
}

interface YouTubePracticeProps {
  lang: Lang
  isActive: boolean
  capo?: number
  tuningId?: TuningId
  preferFlats?: boolean
  savedLoops?: SavedVideoLoop[]
  onSaveLoop?: (loop: SavedVideoLoop) => void
  onDeleteLoop?: (id: string) => void
  studioIsPlaying?: boolean
  studioPlayingIndex?: number | null
  studioPlayingSymbol?: string | null
  onImportToStudio: (chords: ImportedStudioChord[], bpm: number, autoPlay?: boolean) => void
  onAppendChordsToStudio?: (chords: ImportedStudioChord[]) => void
  onSaveChordDraft?: (
    name: string,
    chords: ImportedStudioChord[],
    bpm: number,
  ) => { rootKey: RootKey; mode: Mode } | null
  onToggleStudioPlay?: () => void
  onAuditionChord: (symbol: string) => void
}

interface YTPlayerInstance {
  destroy: () => void
  getCurrentTime: () => number
  getDuration: () => number
  getPlayerState?: () => number
  getVideoData?: () => { title?: string; video_id?: string }
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void
  setPlaybackRate: (rate: number) => void
  getAvailablePlaybackRates?: () => number[]
  playVideo: () => void
  pauseVideo: () => void
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId: string
          playerVars?: Record<string, string | number>
          events?: {
            onReady?: () => void
          }
        },
      ) => YTPlayerInstance
    }
    onYouTubeIframeAPIReady?: () => void
  }
}

const LOOPS_STORAGE_KEY = 'fretcraft_pro_yt_loops_v1'
const SESSION_STORAGE_KEY = 'fretcraft_pro_yt_session_v1'
const VIDEO_PROFILES_STORAGE_KEY = 'fretcraft_pro_yt_video_profiles_v1'
const MAX_VIDEO_PROFILES = 50
const SPEEDS = [0.5, 0.75, 0.85, 1.0, 1.15] as const

interface VideoProfile {
  videoId: string
  title?: string
  urlInput: string
  songBpm: number
  speed: number
  beat1OffsetSec: number
  metroBeatsPerBar: 4 | 3 | 1
  pointA: number | null
  pointB: number | null
  loopEnabled: boolean
  chordsText: string
  updatedAt: number
}

function loadVideoProfiles(): Record<string, VideoProfile> {
  try {
    const raw = localStorage.getItem(VIDEO_PROFILES_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, VideoProfile>
    }
  } catch {
    // ignore
  }
  return {}
}

function saveVideoProfile(profile: VideoProfile): void {
  try {
    const all = loadVideoProfiles()
    all[profile.videoId] = profile
    const entries = Object.entries(all)
    if (entries.length > MAX_VIDEO_PROFILES) {
      entries.sort((a, b) => (b[1].updatedAt ?? 0) - (a[1].updatedAt ?? 0))
      const trimmed: Record<string, VideoProfile> = {}
      for (const [k, v] of entries.slice(0, MAX_VIDEO_PROFILES)) {
        trimmed[k] = v
      }
      localStorage.setItem(VIDEO_PROFILES_STORAGE_KEY, JSON.stringify(trimmed))
    } else {
      localStorage.setItem(VIDEO_PROFILES_STORAGE_KEY, JSON.stringify(all))
    }
  } catch {
    // ignore
  }
}

interface YouTubeSessionState {
  urlInput: string
  videoId: string
  speed: number
  songBpm: number
  pointA: number | null
  pointB: number | null
  loopEnabled: boolean
  chordsText: string
  beat1OffsetSec: number
  metroBeatsPerBar: 4 | 3 | 1
  metroVolume: number
}

function loadSession(): YouTubeSessionState {
  const defaults: YouTubeSessionState = {
    urlInput: '',
    videoId: 'jfKfPfyJRdk',
    speed: 1.0,
    songBpm: 92,
    pointA: null,
    pointB: null,
    loopEnabled: false,
    chordsText: 'Am7 | Dm7 | G7 | Cmaj7',
    beat1OffsetSec: 0,
    metroBeatsPerBar: 4,
    metroVolume: 1.0,
  }
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return defaults
    const parsed = JSON.parse(raw) as Partial<YouTubeSessionState>
    return {
      urlInput: typeof parsed.urlInput === 'string' ? parsed.urlInput : defaults.urlInput,
      videoId:
        typeof parsed.videoId === 'string' && parsed.videoId.length === 11
          ? parsed.videoId
          : defaults.videoId,
      speed:
        typeof parsed.speed === 'number' && parsed.speed >= 0.25 && parsed.speed <= 2
          ? parsed.speed
          : defaults.speed,
      songBpm:
        typeof parsed.songBpm === 'number' && parsed.songBpm >= 20 && parsed.songBpm <= 300
          ? parsed.songBpm
          : defaults.songBpm,
      pointA: typeof parsed.pointA === 'number' ? parsed.pointA : null,
      pointB: typeof parsed.pointB === 'number' ? parsed.pointB : null,
      loopEnabled: Boolean(parsed.loopEnabled),
      chordsText:
        typeof parsed.chordsText === 'string' ? parsed.chordsText : defaults.chordsText,
      beat1OffsetSec:
        typeof parsed.beat1OffsetSec === 'number' && Number.isFinite(parsed.beat1OffsetSec)
          ? parsed.beat1OffsetSec
          : 0,
      metroBeatsPerBar:
        parsed.metroBeatsPerBar === 3 ? 3 : parsed.metroBeatsPerBar === 1 ? 1 : 4,
      metroVolume:
        typeof parsed.metroVolume === 'number' &&
        parsed.metroVolume >= 0.1 &&
        parsed.metroVolume <= 2.5
          ? parsed.metroVolume
          : 1.2,
    }
  } catch {
    return defaults
  }
}

function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed
  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`)
    const v = url.searchParams.get('v')
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v
    const parts = url.pathname.split('/').filter(Boolean)
    const last = parts[parts.length - 1]
    if (last && /^[a-zA-Z0-9_-]{11}$/.test(last)) return last
  } catch {
    // ignore invalid URL
  }
  return null
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${m}:${rem.toString().padStart(2, '0')}`
}

function loadLoops(): SavedVideoLoop[] {
  try {
    const raw = localStorage.getItem(LOOPS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed as SavedVideoLoop[]
  } catch {
    // ignore
  }
  return []
}

interface ParsedChordEvent {
  symbol: string
  beats: number
  barNumber: number
  startBeat: number
  endBeat: number
  section?: string
}

const SECTION_LABEL_RE =
  /^(?:前奏|主歌|導歌|預副歌|副歌|橋段|間奏|尾奏|結尾|反覆|過門|獨奏|intro|verse|pre[\s-]?chorus|chorus|bridge|interlude|solo|instrumental|outro|ending|tag|hook|coda|refrain|turnaround|vamp)(?:\s*[0-9A-Za-z一二三四五六七八九十]+)?$/i

function extractSectionHeader(line: string): {
  section: string
  rest: string
} | null {
  const trimmed = line.trim()
  if (!trimmed) return null

  // Bracketed section header: [Verse 1] or [副歌] | D | A |
  const bracketMatch = trimmed.match(/^\[([^\]]{1,24})\]\s*[:：]?\s*(.*)$/)
  if (bracketMatch) {
    const label = bracketMatch[1].trim()
    if (
      SECTION_LABEL_RE.test(label) ||
      /^[A-D][0-9]?$/i.test(label) ||
      /^section\s*[A-D0-9]+$/i.test(label)
    ) {
      return { section: label, rest: bracketMatch[2].trim() }
    }
  }

  // Colon-delimited header (standalone or inline): 導歌： / 結尾： | D | G | / Chorus: | D |
  const colonMatch = trimmed.match(/^([^|:：]{1,20})\s*[:：]\s*(.*)$/)
  if (colonMatch) {
    const label = colonMatch[1].trim()
    if (SECTION_LABEL_RE.test(label)) {
      return { section: label, rest: colonMatch[2].trim() }
    }
  }

  // Standalone section label without colon: 副歌 / Bridge / Verse 2
  if (SECTION_LABEL_RE.test(trimmed)) {
    return { section: trimmed, rest: '' }
  }

  return null
}

function sanitizeChordSheetChars(text: string): string {
  return text
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u00A0\u3000]/g, ' ')
    // Convert full-width ASCII letters, digits & symbols (Ａ-Ｚ, ａ-ｚ, ０-９, ｜, ／, ＃, etc.)
    .replace(/[\uFF01-\uFF5E]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
    )
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
}

function normalizeChordCase(raw: string): string {
  const s = sanitizeChordSheetChars(raw)
    .trim()
    .replace(/[△Δ]/g, 'maj7')
    .replace(/ø/g, 'm7b5')
    .replace(/°/g, 'dim')
  if (!s) return s

  const normalizeSuffix = (rest: string): string =>
    rest
      .replace(/maj/gi, 'maj')
      .replace(/min/gi, 'min')
      .replace(/sus/gi, 'sus')
      .replace(/add/gi, 'add')
      .replace(/dim/gi, 'dim')
      .replace(/aug/gi, 'aug')
      .replace(/no(?=[35])/gi, 'no')
      .replace(/B(?=(?:5|9|11|13)\b)/g, 'b')
      .replace(/^M(?=(?:7|9|11|13)?b5\b)/, 'm')

  const normalizeMain = (part: string): string => {
    // Support prefix accidental notation common in Taiwanese chord sheets: #F -> F#, #Fm7 -> F#m7, bB -> Bb
    const prefixAcc = part.match(/^([#b])([a-gA-G])(.*)$/)
    if (prefixAcc) {
      const acc = prefixAcc[1]
      const root = prefixAcc[2].toUpperCase()
      const rest = prefixAcc[3]
      return `${root}${acc}${normalizeSuffix(rest)}`
    }
    const m = part.match(/^([a-gA-G])([#bB]?)(.*)$/)
    if (!m) return part
    const root = m[1].toUpperCase()
    let acc = m[2]
    const rest = m[3]
    // Convert accidental uppercase B to lowercase b (e.g. BB -> Bb, EB -> Eb)
    if (acc === 'B') acc = 'b'
    return `${root}${acc}${normalizeSuffix(rest)}`
  }

  const normalizeBass = (part: string): string => {
    // Support prefix accidental in slash bass: D/#F -> D/F#, C/bE -> C/Eb
    const prefixAcc = part.match(/^([#b])([a-gA-G])$/)
    if (prefixAcc) {
      return `${prefixAcc[2].toUpperCase()}${prefixAcc[1]}`
    }
    const m = part.match(/^([a-gA-G])([#bB]?)$/)
    if (!m) return part
    return `${m[1].toUpperCase()}${m[2] === 'B' ? 'b' : m[2]}`
  }

  const slashIdx = s.indexOf('/')
  if (slashIdx > 0) {
    return `${normalizeMain(s.slice(0, slashIdx))}/${normalizeBass(s.slice(slashIdx + 1))}`
  }
  return normalizeMain(s)
}

/**
 * Normalize chord symbols inside free-form chord sheet text while preserving
 * exact string length (so cursor position never jumps while typing).
 */
function formatChordsTextCase(text: string): string {
  return text.replace(/[^\s|｜]+/g, (token) => {
    if (
      token === '.' ||
      token === '-' ||
      /^\d+$/.test(token) ||
      /^\[.*\]$/.test(token)
    ) {
      return token
    }
    const trailMatch = token.match(/^(.+?)([,，→]*)$/)
    if (!trailMatch) return token
    const body = trailMatch[1]
    const trail = trailMatch[2]

    const colonMatch = body.match(/^(.+?)([:：]\d*(?:\.\d*)?b?)$/i)
    if (colonMatch) {
      return `${normalizeChordCase(colonMatch[1])}${colonMatch[2]}${trail}`
    }
    const parenMatch = body.match(/^(.+?)([(\（]\d*(?:\.\d*)?b?[)\）])$/i)
    if (parenMatch) {
      return `${normalizeChordCase(parenMatch[1])}${parenMatch[2]}${trail}`
    }
    return `${normalizeChordCase(body)}${trail}`
  })
}

/**
 * Parses flexible chord timelines:
 * - Bar-based (`|`): `| Cmaj7 | Am7 D7 | Gmaj7 |` -> 1 chord/bar = barBeats, 2 chords/bar = barBeats/2 each
 * - Beat holds (`.` or `-`): `| Am7 . . D7 |` -> Am7 gets 3 beats, D7 gets 1 beat
 * - Explicit beats (`:N`, `:Nb`, `(N)`, `(Nb)`): `Cmaj7:4 Am7:2 D7:2` or `G(3b) D(1b)`
 * - Plain space-separated: `Am7 Dm7 G7 Cmaj7` -> equal barBeats per chord
 * - Supports pasting FretDock "Copy Sheet" output, full-width punctuation, and unicode ♯/♭/Δ/ø/°.
 */
function parseChordTimeline(text: string, barBeats = 4): ParsedChordEvent[] {
  const safeBarBeats = barBeats === 3 ? 3 : 4
  // Process line-by-line so mixed Chinese/English lyrics lines are cleanly ignored
  const lines = sanitizeChordSheetChars(text)
    .split(/\r?\n/)
    .filter((line) => !/^\s*\[FretDock\]/i.test(line))
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  if (lines.length === 0) return []

  const rawItems: { symbol: string; beats: number; section?: string }[] = []
  let currentSection: string | undefined = undefined

  const tryResolveChordSymbol = (rawSym: string): string | null => {
    const base = normalizeChordCase(rawSym)
    if (!base) return null
    if (getChordInfo(base).notes.length > 0) return base
    // Try common chord-sheet alias forms (e.g. m7-5 -> m7b5, C(add9) -> Cadd9)
    const aliased = base
      .replace(/m7-5/gi, 'm7b5')
      .replace(/-5\b/g, 'b5')
      .replace(/-9\b/g, 'b9')
      .replace(/\+9\b/g, '#9')
      .replace(/\+5\b/g, '#5')
      .replace(/\((add\d+|sus\d+|b5|#5|b9|#9|#11|b13)\)/gi, '$1')
    if (aliased !== base && getChordInfo(aliased).notes.length > 0) {
      return aliased
    }
    return null
  }

  const parseToken = (raw: string): { symbol: string; explicitBeats?: number } | null => {
    const clean = raw.trim().replace(/^[,→]+|[,→]+$/g, '')
    if (!clean) return null
    const colonMatch = clean.match(/^(.+?):(\d+(?:\.\d+)?)b?$/i)
    if (colonMatch) {
      const sym = tryResolveChordSymbol(colonMatch[1])
      const b = Number(colonMatch[2])
      if (sym && Number.isFinite(b) && b > 0) {
        return { symbol: sym, explicitBeats: Math.min(16, Math.max(0.5, b)) }
      }
    }
    const parenMatch = clean.match(/^(.+?)\((\d+(?:\.\d+)?)b?\)$/i)
    if (parenMatch) {
      const sym = tryResolveChordSymbol(parenMatch[1])
      const b = Number(parenMatch[2])
      if (sym && Number.isFinite(b) && b > 0) {
        return { symbol: sym, explicitBeats: Math.min(16, Math.max(0.5, b)) }
      }
    }
    const resolved = tryResolveChordSymbol(clean)
    if (resolved) {
      return { symbol: resolved }
    }
    return null
  }

  const splitChordTokens = (segment: string) =>
    segment
      .replace(/->|→|–|—/g, ' ')
      .split(/[\s,]+/)
      .filter(Boolean)

  for (const rawLine of lines) {
    const secHeader = extractSectionHeader(rawLine)
    let line = rawLine
    if (secHeader) {
      currentSection = secHeader.section
      line = secHeader.rest
      if (!line) continue
    }
    line = line.replace(/\[[^\]]+\]/g, ' ').trim()
    if (!line) continue
    if (line.includes('|')) {
      const bars = line
        .split('|')
        .map((s) => s.trim())
        .filter((s) => s.length > 0)

      for (const bar of bars) {
        const tokens = splitChordTokens(bar)
        const hasExplicit = tokens.some((tk) => /(?::\d|\(\d)/.test(tk))

        if (hasExplicit) {
          for (const tk of tokens) {
            const parsed = parseToken(tk)
            if (parsed) {
              rawItems.push({
                symbol: parsed.symbol,
                beats: parsed.explicitBeats ?? safeBarBeats / Math.max(1, tokens.length),
                section: currentSection,
              })
            }
          }
        } else {
          // Count chord + hold tokens inside the bar so `Am7 . . D7` gives 3 + 1 beats
          const validEntries: ({ kind: 'chord'; symbol: string } | { kind: 'hold' })[] = []
          for (const tk of tokens) {
            if (tk === '.' || tk === '-' || tk === '%') {
              if (validEntries.length > 0) validEntries.push({ kind: 'hold' })
              continue
            }
            const parsed = parseToken(tk)
            if (parsed) validEntries.push({ kind: 'chord', symbol: parsed.symbol })
          }
          if (validEntries.length === 0) continue
          const unitBeats = safeBarBeats / validEntries.length
          for (const entry of validEntries) {
            if (entry.kind === 'chord') {
              rawItems.push({
                symbol: entry.symbol,
                beats: unitBeats,
                section: currentSection,
              })
            } else if (rawItems.length > 0) {
              rawItems[rawItems.length - 1].beats += unitBeats
            }
          }
        }
      }
    } else {
      const tokens = splitChordTokens(line)
      if (tokens.length === 0) continue
      const parsedTokens = tokens.map((tk) =>
        tk === '.' || tk === '-' || tk === '%'
          ? { hold: true as const }
          : { hold: false as const, parsed: parseToken(tk) },
      )
      const chordCount = parsedTokens.filter((t) => !t.hold && t.parsed !== null).length
      if (chordCount === 0) continue
      // Skip lines that are predominantly lyrics (e.g. English sentence containing "A" or "Am")
      const nonHoldCount = parsedTokens.filter((t) => !t.hold).length
      if (nonHoldCount > 0 && chordCount / nonHoldCount < 0.5) continue

      for (const item of parsedTokens) {
        if (item.hold && rawItems.length > 0) {
          rawItems[rawItems.length - 1].beats += 1
          continue
        }
        if (!item.hold && item.parsed) {
          rawItems.push({
            symbol: item.parsed.symbol,
            beats: item.parsed.explicitBeats ?? safeBarBeats,
            section: currentSection,
          })
        }
      }
    }
  }

  let cursor = 0
  return rawItems.map((item) => {
    const rounded = Math.round(item.beats * 100) / 100
    const barNumber = Math.floor(cursor / safeBarBeats + 1e-6) + 1
    const ev: ParsedChordEvent = {
      symbol: item.symbol,
      beats: rounded,
      barNumber,
      startBeat: cursor,
      endBeat: cursor + rounded,
      ...(item.section ? { section: item.section } : {}),
    }
    cursor += rounded
    return ev
  })
}

export function YouTubePractice({
  lang,
  isActive,
  capo = 0,
  tuningId = 'standard',
  preferFlats = false,
  savedLoops: externalSavedLoops,
  onSaveLoop,
  onDeleteLoop,
  studioIsPlaying = false,
  studioPlayingIndex = null,
  studioPlayingSymbol = null,
  onImportToStudio,
  onAppendChordsToStudio,
  onSaveChordDraft,
  onToggleStudioPlay,
  onAuditionChord,
}: YouTubePracticeProps) {
  const isZh = lang === 'zh'
  const [initialSession] = useState<YouTubeSessionState>(loadSession)
  const [urlInput, setUrlInput] = useState(initialSession.urlInput)
  const [videoId, setVideoId] = useState<string>(initialSession.videoId)
  const [playerReady, setPlayerReady] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [speed, setSpeed] = useState<number>(initialSession.speed)
  const [pointA, setPointA] = useState<number | null>(initialSession.pointA)
  const [pointB, setPointB] = useState<number | null>(initialSession.pointB)
  const [loopEnabled, setLoopEnabled] = useState(initialSession.loopEnabled)
  const [progressiveSpeed, setProgressiveSpeed] = useState(false)
  const [loopCount, setLoopCount] = useState(0)

  // Song BPM + Tap Tempo + Chord Timeline + Synced Metronome + Auto BPM Detection
  const [songBpm, setSongBpm] = useState<number>(initialSession.songBpm)
  const [songBpmDraft, setSongBpmDraft] = useState<string>(String(initialSession.songBpm))
  const [targetBpmDraft, setTargetBpmDraft] = useState<string>(
    String(Math.max(15, Math.round(initialSession.songBpm * initialSession.speed))),
  )
  const tapTimesRef = useRef<number[]>([])
  const [chordsText, setChordsText] = useState(() =>
    formatChordsTextCase(initialSession.chordsText),
  )
  const [draftName, setDraftName] = useState('')
  const [draftSavedNotice, setDraftSavedNotice] = useState<string | null>(null)
  const [loopName, setLoopName] = useState('')
  const [internalSavedLoops, setInternalSavedLoops] = useState<SavedVideoLoop[]>(loadLoops)
  const isControlledLoops = externalSavedLoops !== undefined
  const savedLoops = isControlledLoops ? externalSavedLoops : internalSavedLoops
  const [metroEnabled, setMetroEnabled] = useState(false)
  const [metroBeatsPerBar, setMetroBeatsPerBar] = useState<4 | 3 | 1>(
    initialSession.metroBeatsPerBar,
  )
  const [beat1OffsetSec, setBeat1OffsetSec] = useState<number>(initialSession.beat1OffsetSec)
  const [metroVolume, setMetroVolume] = useState<number>(initialSession.metroVolume)
  const [activeBeatInBar, setActiveBeatInBar] = useState<number>(-1)
  const [detectingBpm, setDetectingBpm] = useState(false)
  const [detectProgress, setDetectProgress] = useState(0)
  const [detectLevel, setDetectLevel] = useState(0)
  const [detectNotice, setDetectNotice] = useState<string | null>(null)
  const detectAbortRef = useRef<AbortController | null>(null)
  const [selectedChordIdx, setSelectedChordIdx] = useState<number>(0)
  const [selectedChordIndices, setSelectedChordIndices] = useState<number[]>([])
  const [anchorChordIdx, setAnchorChordIdx] = useState<number | null>(null)
  const [previewVoicingIdx, setPreviewVoicingIdx] = useState<number>(0)
  const [previewDrop2, setPreviewDrop2] = useState<boolean>(false)
  const [videoTitle, setVideoTitle] = useState<string>(
    () => loadVideoProfiles()[initialSession.videoId]?.title ?? '',
  )
  const [recentVideos, setRecentVideos] = useState<VideoProfile[]>(() =>
    Object.values(loadVideoProfiles()).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)),
  )

  const playerHostRef = useRef<HTMLDivElement | null>(null)
  const playerRef = useRef<YTPlayerInstance | null>(null)
  const speedRef = useRef(speed)
  speedRef.current = speed
  const metroVolumeRef = useRef(metroVolume)
  metroVolumeRef.current = metroVolume

  const parsedChords = useMemo(
    () => parseChordTimeline(chordsText, metroBeatsPerBar === 3 ? 3 : 4),
    [chordsText, metroBeatsPerBar],
  )

  useEffect(() => {
    setSelectedChordIndices((prev) => {
      const valid = prev.filter((i) => i >= 0 && i < parsedChords.length)
      return valid.length === prev.length ? prev : valid
    })
  }, [parsedChords.length])

  const selectedOrderedChords = useMemo(() => {
    const sorted = [...new Set(selectedChordIndices)]
      .filter((i) => i >= 0 && i < parsedChords.length)
      .sort((a, b) => a - b)
    return sorted.map((i) => parsedChords[i])
  }, [selectedChordIndices, parsedChords])

  const handleSelectParsedChord = (
    globalIdx: number,
    symbol: string,
    opts: { shiftKey: boolean; metaOrCtrlKey: boolean },
  ) => {
    setSelectedChordIdx(globalIdx)
    setPreviewVoicingIdx(0)
    onAuditionChord(symbol)

    if (opts.shiftKey) {
      const anchor = anchorChordIdx ?? selectedChordIndices[0] ?? globalIdx
      const start = Math.min(anchor, globalIdx)
      const end = Math.max(anchor, globalIdx)
      const range: number[] = []
      for (let i = start; i <= end; i++) range.push(i)
      setSelectedChordIndices(range)
      return
    }

    if (opts.metaOrCtrlKey) {
      setAnchorChordIdx(globalIdx)
      setSelectedChordIndices((prev) =>
        prev.includes(globalIdx)
          ? prev.filter((i) => i !== globalIdx)
          : [...prev, globalIdx].sort((a, b) => a - b),
      )
      return
    }

    setAnchorChordIdx(globalIdx)
    setSelectedChordIndices([globalIdx])
  }

  const handleSelectSection = (
    sectionIndices: number[],
    metaOrCtrlKey: boolean,
  ) => {
    if (sectionIndices.length === 0) return
    setAnchorChordIdx(sectionIndices[0])
    setSelectedChordIdx(sectionIndices[0])
    if (metaOrCtrlKey) {
      setSelectedChordIndices((prev) => {
        const set = new Set(prev)
        const allIn = sectionIndices.every((i) => set.has(i))
        if (allIn) {
          sectionIndices.forEach((i) => set.delete(i))
        } else {
          sectionIndices.forEach((i) => set.add(i))
        }
        return [...set].sort((a, b) => a - b)
      })
    } else {
      setSelectedChordIndices(sectionIndices)
    }
  }

  const detectedKey = useMemo(
    () => detectKeyFromChords(parsedChords.map((c) => c.symbol)),
    [parsedChords],
  )

  const formatDetectedKeyLabel = (
    key: { rootKey: RootKey; mode: Mode } | null,
  ): string => {
    if (!key) return ''
    if (isZh) {
      const modeZh =
        key.mode === 'major'
          ? '大調'
          : key.mode === 'minor'
            ? '小調'
            : '和聲小調'
      return `${key.rootKey} ${modeZh}`
    }
    const modeEn =
      key.mode === 'major'
        ? 'Major'
        : key.mode === 'minor'
          ? 'Minor'
          : 'Harmonic Minor'
    return `${key.rootKey} ${modeEn}`
  }
  const totalChordBeats = useMemo(
    () => parsedChords.reduce((sum, c) => sum + c.beats, 0),
    [parsedChords],
  )
  const hasVariedChordBeats = useMemo(
    () => parsedChords.some((c) => c.beats !== (parsedChords[0]?.beats ?? 4)),
    [parsedChords],
  )

  // Persist current YouTube session so switching tabs / reloading never loses loaded URL or state
  useEffect(() => {
    try {
      const payload: YouTubeSessionState = {
        urlInput,
        videoId,
        speed,
        songBpm,
        pointA,
        pointB,
        loopEnabled,
        chordsText,
        beat1OffsetSec,
        metroBeatsPerBar,
        metroVolume,
      }
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload))
      // Also save per-video profile keyed by videoId so returning to any song restores its BPM/sync/chords
      if (videoId && videoId.length === 11) {
        saveVideoProfile({
          videoId,
          title: videoTitle || loadVideoProfiles()[videoId]?.title || undefined,
          urlInput,
          songBpm,
          speed,
          beat1OffsetSec,
          metroBeatsPerBar,
          pointA,
          pointB,
          loopEnabled,
          chordsText,
          updatedAt: Date.now(),
        })
        setRecentVideos(
          Object.values(loadVideoProfiles()).sort(
            (a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0),
          ),
        )
      }
    } catch {
      // ignore
    }
  }, [
    urlInput,
    videoId,
    videoTitle,
    speed,
    songBpm,
    pointA,
    pointB,
    loopEnabled,
    chordsText,
    beat1OffsetSec,
    metroBeatsPerBar,
    metroVolume,
  ])

  // Abort any in-progress tab audio capture on unmount
  useEffect(() => {
    return () => {
      detectAbortRef.current?.abort()
    }
  }, [])

  // Video-synced metronome engine (tracks YouTube original timeline so it auto-scales with any playback speed!)
  useEffect(() => {
    if (!isActive || !playerReady || !metroEnabled || songBpm <= 0) {
      setActiveBeatInBar(-1)
      return
    }

    const beatSec = 60 / songBpm
    let anchorVideoTime = 0
    let anchorWallMs = performance.now()
    let lastRawVideoTime = -1
    let lastTriggeredBeat = Number.NEGATIVE_INFINITY
    let initialized = false

    const tick = window.setInterval(() => {
      const p = playerRef.current
      if (!p) return
      let state = 0
      let rawTime = 0
      try {
        state = p.getPlayerState?.() ?? 0
        rawTime = p.getCurrentTime?.() ?? 0
      } catch {
        return
      }

      if (state !== 1) {
        initialized = false
        setActiveBeatInBar(-1)
        return
      }

      const now = performance.now()
      if (!initialized) {
        anchorVideoTime = rawTime
        anchorWallMs = now
        lastRawVideoTime = rawTime
        lastTriggeredBeat = Math.floor((rawTime - beat1OffsetSec) / beatSec)
        initialized = true
        return
      }

      // Smoothly interpolate between YouTube API time updates; re-anchor on seek/loop/drift
      const predicted = anchorVideoTime + ((now - anchorWallMs) / 1000) * speedRef.current
      if (Math.abs(rawTime - lastRawVideoTime) > 0.001) {
        lastRawVideoTime = rawTime
        if (Math.abs(rawTime - predicted) > 0.14) {
          anchorVideoTime = rawTime
          anchorWallMs = now
          lastTriggeredBeat = Math.floor((rawTime - beat1OffsetSec) / beatSec)
          return
        }
        anchorVideoTime = rawTime
        anchorWallMs = now
      }

      const estTime = anchorVideoTime + ((now - anchorWallMs) / 1000) * speedRef.current
      const beatIndex = Math.floor((estTime - beat1OffsetSec) / beatSec)

      if (beatIndex > lastTriggeredBeat) {
        lastTriggeredBeat = beatIndex
        const posInBar = ((beatIndex % metroBeatsPerBar) + metroBeatsPerBar) % metroBeatsPerBar
        audioEngine.playMetronomeClick(metroBeatsPerBar > 1 && posInBar === 0, metroVolumeRef.current)
        setActiveBeatInBar(posInBar)
      }
    }, 25)

    return () => {
      window.clearInterval(tick)
      setActiveBeatInBar(-1)
    }
  }, [isActive, playerReady, metroEnabled, songBpm, beat1OffsetSec, metroBeatsPerBar])

  // Pause video (keeping exact timestamp intact) when switching away from YouTube tab
  useEffect(() => {
    if (!isActive && playerReady) {
      try {
        playerRef.current?.pauseVideo()
      } catch {
        // ignore
      }
    }
  }, [isActive, playerReady])

  // Spacebar toggles YouTube play/pause when on YouTube tab and not typing in an input
  useEffect(() => {
    if (!isActive || !playerReady) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return
      const el = document.activeElement as HTMLElement | null
      const tag = el?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) {
        return
      }
      e.preventDefault()
      if (tag === 'BUTTON') el?.blur()
      const p = playerRef.current
      if (!p) return
      try {
        const state = p.getPlayerState?.()
        if (state === 1) {
          p.pauseVideo()
        } else {
          p.playVideo()
        }
      } catch {
        // ignore
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isActive, playerReady])

  // Persist saved loops when uncontrolled
  useEffect(() => {
    if (isControlledLoops) return
    try {
      localStorage.setItem(LOOPS_STORAGE_KEY, JSON.stringify(internalSavedLoops))
    } catch {
      // ignore
    }
  }, [isControlledLoops, internalSavedLoops])

  // Load YouTube IFrame API & mount player when videoId changes
  useEffect(() => {
    let cancelled = false
    setPlayerReady(false)

    const mountPlayer = () => {
      if (cancelled || !playerHostRef.current || !window.YT?.Player) return
      if (playerRef.current) {
        try {
          playerRef.current.destroy()
        } catch {
          // ignore
        }
        playerRef.current = null
      }
      const div = document.createElement('div')
      playerHostRef.current.innerHTML = ''
      playerHostRef.current.appendChild(div)

      playerRef.current = new window.YT.Player(div, {
        videoId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onReady: () => {
            if (!cancelled) {
              setPlayerReady(true)
              try {
                const t = playerRef.current?.getVideoData?.()?.title?.trim()
                if (t) setVideoTitle(t)
                if (speedRef.current !== 1.0) {
                  playerRef.current?.setPlaybackRate(speedRef.current)
                }
              } catch {
                // ignore
              }
            }
          },
        },
      })
    }

    if (window.YT?.Player) {
      mountPlayer()
    } else {
      const existing = document.querySelector('script[src*="youtube.com/iframe_api"]')
      if (!existing) {
        const tag = document.createElement('script')
        tag.src = 'https://www.youtube.com/iframe_api'
        document.head.appendChild(tag)
      }
      const prevCb = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => {
        prevCb?.()
        mountPlayer()
      }
    }

    return () => {
      cancelled = true
      if (playerRef.current) {
        try {
          playerRef.current.destroy()
        } catch {
          // ignore
        }
        playerRef.current = null
      }
    }
  }, [videoId])

  // Poll current time for A-B Loop, Progressive Speed Trainer, and live Chord Sync
  useEffect(() => {
    if (!playerReady) return
    const timer = window.setInterval(() => {
      const p = playerRef.current
      if (!p) return
      let t = 0
      try {
        t = p.getCurrentTime() || 0
      } catch {
        return
      }
      setCurrentTime(t)

      if (
        loopEnabled &&
        pointA !== null &&
        pointB !== null &&
        pointB > pointA + 0.5 &&
        t >= pointB
      ) {
        p.seekTo(pointA, true)
        setLoopCount((c) => {
          const nextCount = c + 1
          if (progressiveSpeed && nextCount % 2 === 0) {
            setSpeed((curSpeed) => {
              const bumped = Math.min(1.0, Math.round((curSpeed + 0.05) * 100) / 100)
              try {
                p.setPlaybackRate(bumped)
              } catch {
                // ignore
              }
              return bumped
            })
          }
          return nextCount
        })
      }
    }, 150)

    return () => window.clearInterval(timer)
  }, [playerReady, loopEnabled, pointA, pointB, progressiveSpeed])

  const handleApplySpeed = (nextSpeed: number) => {
    const clamped = Math.max(0.25, Math.min(2.0, Math.round(nextSpeed * 100) / 100))
    setSpeed(clamped)
    try {
      playerRef.current?.setPlaybackRate(clamped)
    } catch {
      // ignore
    }
  }

  const targetPracticeBpm = Math.max(15, Math.round(songBpm * speed))

  useEffect(() => {
    setSongBpmDraft(String(songBpm))
  }, [songBpm])

  useEffect(() => {
    setTargetBpmDraft(String(targetPracticeBpm))
  }, [targetPracticeBpm])

  const commitSongBpmDraft = (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) {
      setSongBpmDraft(String(songBpm))
      return
    }
    const parsed = Number(trimmed)
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setSongBpmDraft(String(songBpm))
      return
    }
    const clamped = Math.max(20, Math.min(300, Math.round(parsed)))
    setSongBpm(clamped)
    setSongBpmDraft(String(clamped))
  }

  const commitTargetBpmDraft = (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) {
      setTargetBpmDraft(String(targetPracticeBpm))
      return
    }
    const parsed = Number(trimmed)
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setTargetBpmDraft(String(targetPracticeBpm))
      return
    }
    const minT = Math.max(15, Math.round(songBpm * 0.25))
    const maxT = Math.round(songBpm * 2)
    const clamped = Math.max(minT, Math.min(maxT, Math.round(parsed)))
    handleSetTargetBpm(clamped)
    setTargetBpmDraft(String(clamped))
  }

  const handleSetTargetBpm = (nextTargetBpm: number) => {
    if (!Number.isFinite(nextTargetBpm) || songBpm <= 0) return
    const ratio = nextTargetBpm / songBpm
    handleApplySpeed(ratio)
  }

  const switchToVideoById = (id: string, inputUrl?: string) => {
    const saved = loadVideoProfiles()[id]
    setVideoId(id)
    setVideoTitle(saved?.title ?? '')
    if (inputUrl !== undefined) {
      setUrlInput(inputUrl)
    } else if (saved?.urlInput) {
      setUrlInput(saved.urlInput)
    }
    setLoopCount(0)
    if (saved) {
      setSongBpm(saved.songBpm)
      setSpeed(saved.speed)
      setBeat1OffsetSec(saved.beat1OffsetSec)
      setMetroBeatsPerBar(saved.metroBeatsPerBar)
      setPointA(saved.pointA)
      setPointB(saved.pointB)
      setLoopEnabled(saved.loopEnabled)
      setChordsText(saved.chordsText)
      setDetectNotice(
        isZh
          ? `已切換並還原設定（原曲 ${saved.songBpm} BPM）`
          : `Switched & restored (${saved.songBpm} BPM)`,
      )
      window.setTimeout(() => setDetectNotice(null), 3500)
    } else {
      setSpeed(1.0)
      setBeat1OffsetSec(0)
      setPointA(null)
      setPointB(null)
      setLoopEnabled(false)
    }
  }

  const handleRemoveRecentVideo = (idToRemove: string) => {
    try {
      const all = loadVideoProfiles()
      delete all[idToRemove]
      localStorage.setItem(VIDEO_PROFILES_STORAGE_KEY, JSON.stringify(all))
      setRecentVideos(
        Object.values(all).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)),
      )
    } catch {
      // ignore
    }
  }

  const handleLoadUrl = (e: React.FormEvent) => {
    e.preventDefault()
    const id = extractYouTubeId(urlInput)
    if (!id) return
    switchToVideoById(id, urlInput)
  }

  const handleSyncBeat1 = () => {
    let t = currentTime
    try {
      t = playerRef.current?.getCurrentTime?.() ?? currentTime
    } catch {
      // ignore
    }
    const rounded = Math.round(t * 1000) / 1000
    setBeat1OffsetSec(rounded)
    audioEngine.playMetronomeClick(true, metroVolumeRef.current)
    setActiveBeatInBar(0)
  }

  const handleNudgeOffset = (deltaSec: number) => {
    setBeat1OffsetSec((prev) => Math.round((prev + deltaSec) * 1000) / 1000)
  }

  const handleAutoDetectBpm = async () => {
    if (detectingBpm) {
      detectAbortRef.current?.abort()
      setDetectingBpm(false)
      setDetectProgress(0)
      return
    }
    setDetectNotice(null)
    setDetectingBpm(true)
    setDetectProgress(0)
    const controller = new AbortController()
    detectAbortRef.current = controller

    try {
      const result = await detectBpmFromTabAudio({
        durationMs: 8000,
        onProgress: (p, lvl) => {
          setDetectProgress(p)
          setDetectLevel(lvl)
        },
        signal: controller.signal,
      })
      // Convert detected audio tempo back to original song BPM if video is currently slowed/sped up
      const originalBpm = Math.max(
        40,
        Math.min(220, Math.round(result.bpm / Math.max(0.25, speedRef.current))),
      )
      setSongBpm(originalBpm)
      setDetectNotice(
        isZh
          ? `已偵測原曲約 ${originalBpm} BPM（穩定度 ${Math.round(result.confidence * 100)}%）`
          : `Detected ~${originalBpm} BPM (confidence ${Math.round(result.confidence * 100)}%)`,
      )
      window.setTimeout(() => setDetectNotice(null), 5000)
    } catch (err) {
      const code = err instanceof Error ? err.message : ''
      if (code === 'ABORTED') {
        setDetectNotice(null)
      } else if (code === 'NO_AUDIO_TRACK') {
        setDetectNotice(
          isZh
            ? '未勾選「分享分頁音訊」，請再試一次並勾選音訊'
            : 'No tab audio shared — please check "Share tab audio"',
        )
      } else if (code === 'NO_SIGNAL') {
        setDetectNotice(
          isZh
            ? '偵測不到明顯節拍，請確認影片正在播放或改用「Tap 打拍測速」'
            : 'No clear beat detected — ensure video is playing or use Tap Tempo',
        )
      } else if (code === 'PERMISSION_DENIED' || code === 'UNSUPPORTED') {
        setDetectNotice(
          isZh
            ? '此瀏覽器未允許分頁音訊擷取（內建瀏覽器不支援），請用 Chrome 開啟或直接按「Tap 打拍測速」'
            : 'Tab audio capture unavailable here — open in Chrome or use Tap Tempo',
        )
      } else {
        setDetectNotice(
          isZh
            ? '自動測速未啟動，請改用 Chrome 開啟或直接按「Tap 打拍測速」'
            : 'Auto BPM could not start — try Chrome or use Tap Tempo',
        )
      }
    } finally {
      setDetectingBpm(false)
      setDetectProgress(0)
      setDetectLevel(0)
      detectAbortRef.current = null
    }
  }

  const handleTapTempo = () => {
    const now = performance.now()
    const recent = [...tapTimesRef.current, now].filter((t) => now - t < 3000)
    tapTimesRef.current = recent
    let nextBpm = songBpm
    if (recent.length >= 2) {
      const diffs: number[] = []
      for (let i = 1; i < recent.length; i++) {
        diffs.push(recent[i] - recent[i - 1])
      }
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length
      // Convert tapped tempo back to original song BPM if video is currently slowed/sped up
      const tappedBpm = 60000 / avgMs
      nextBpm = Math.max(50, Math.min(200, Math.round(tappedBpm / Math.max(0.25, speedRef.current))))
      setSongBpm(nextBpm)
    }
    // Also align Beat 1 offset to the current video timestamp when video is playing!
    try {
      const p = playerRef.current
      if (p && (p.getPlayerState?.() ?? 0) === 1) {
        const vidTime = p.getCurrentTime?.() ?? 0
        setBeat1OffsetSec(Math.round(vidTime * 1000) / 1000)
      }
    } catch {
      // ignore
    }
  }

  const handleSaveLoop = () => {
    if (pointA === null || pointB === null || pointB <= pointA) return
    const next: SavedVideoLoop = {
      id: `yt-${Date.now()}`,
      videoId,
      name: loopName.trim() || `Loop ${formatSec(pointA)}–${formatSec(pointB)}`,
      startSec: pointA,
      endSec: pointB,
      bpm: songBpm,
      chordsText,
      updatedAt: Date.now(),
    }
    if (onSaveLoop) {
      onSaveLoop(next)
    } else {
      setInternalSavedLoops((prev) => [next, ...prev].slice(0, 20))
    }
    setLoopName('')
  }

  const [showChordDiagram, setShowChordDiagram] = useState(true)
  const [diagramOrientation, setDiagramOrientation] = useState<'vertical' | 'horizontal'>('vertical')
  const [showVideoPanel, setShowVideoPanel] = useState(true)

  const parsedBars = useMemo(() => {
    const groups = new Map<number, { event: ParsedChordEvent; globalIdx: number }[]>()
    parsedChords.forEach((event, globalIdx) => {
      const list = groups.get(event.barNumber) ?? []
      list.push({ event, globalIdx })
      groups.set(event.barNumber, list)
    })
    return Array.from(groups.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([barNumber, items]) => ({
        barNumber,
        section: items[0]?.event.section,
        items,
      }))
  }, [parsedChords])

  const parsedSections = useMemo(() => {
    const hasAnySection = parsedBars.some((b) => Boolean(b.section))
    if (!hasAnySection) {
      return [{ section: undefined as string | undefined, bars: parsedBars }]
    }
    const groups: {
      section: string
      bars: typeof parsedBars
    }[] = []
    for (const bar of parsedBars) {
      const label = bar.section ?? (isZh ? '主歌 / 前段' : 'Section 1')
      const prev = groups[groups.length - 1]
      if (prev && prev.section === label) {
        prev.bars.push(bar)
      } else {
        groups.push({ section: label, bars: [bar] })
      }
    }
    return groups
  }, [parsedBars, isZh])

  // Active synced chord index inside A-B loop (weighted by per-chord beat durations)
  const activeChordIdx = useMemo(() => {
    if (parsedChords.length === 0 || totalChordBeats <= 0) return -1
    if (pointA !== null && pointB !== null && pointB > pointA) {
      if (currentTime < pointA || currentTime > pointB) return -1
      const progress = Math.min(0.999999, Math.max(0, (currentTime - pointA) / (pointB - pointA)))
      const elapsedBeat = progress * totalChordBeats
      const found = parsedChords.findIndex(
        (c) => elapsedBeat >= c.startBeat && elapsedBeat < c.endBeat,
      )
      return found >= 0 ? found : parsedChords.length - 1
    }
    return -1
  }, [parsedChords, totalChordBeats, pointA, pointB, currentTime])

  const effectiveActiveChordIdx =
    studioIsPlaying && studioPlayingIndex !== null && studioPlayingIndex >= 0
      ? studioPlayingIndex
      : activeChordIdx

  const videoLoops = savedLoops.filter((l) => l.videoId === videoId)

  // Live Chord Diagram Preview (follows bottom ProgressionBar, A-B loop, or clicked chord)
  const previewChordIdx =
    effectiveActiveChordIdx >= 0 && effectiveActiveChordIdx < parsedChords.length
      ? effectiveActiveChordIdx
      : parsedChords.length > 0
        ? Math.min(selectedChordIdx, parsedChords.length - 1)
        : -1
  const previewChordSymbol =
    studioIsPlaying && studioPlayingSymbol
      ? studioPlayingSymbol
      : previewChordIdx >= 0
        ? parsedChords[previewChordIdx].symbol
        : null

  const previewData = useMemo(() => {
    if (!previewChordSymbol) return null
    const shapeSym = transposeChordSymbol(previewChordSymbol, -capo, preferFlats)
    const info = getChordInfo(shapeSym)
    const { voicings } = getGuitarVoicings(
      shapeSym,
      previewDrop2 ? 'drop2' : 'all',
      'free',
      tuningId,
    )
    const safeIdx = voicings.length > 0 ? previewVoicingIdx % voicings.length : 0
    return {
      shapeSym,
      info,
      voicings,
      safeIdx,
      activeVoicing: voicings[safeIdx] ?? null,
      tuning: GUITAR_TUNINGS[tuningId],
    }
  }, [previewChordSymbol, capo, preferFlats, previewDrop2, tuningId, previewVoicingIdx])

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Video Player + A-B Loop & Speed Controls (collapsible so pure chord-chart mode gets full width) */}
      <section
        data-tour="tour-yt-player"
        className={
          showVideoPanel
            ? 'lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#12151e] p-3.5 shadow-xl'
            : 'hidden'
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.06]">
          <div className="flex items-center gap-2">
            <Youtube className="h-4 w-4 text-rose-400" />
            <h2 className="text-sm font-bold text-zinc-100">
              {isZh ? 'YouTube 練歌與 A-B 循環工作室' : 'YouTube Practice & A-B Loop Studio'}
            </h2>
            <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[9px] font-extrabold text-zinc-950">
              PRO
            </span>
          </div>

          <div className="flex flex-1 sm:flex-initial items-center gap-1.5">
            <form onSubmit={handleLoadUrl} className="flex flex-1 sm:flex-initial items-center gap-1.5">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder={
                  isZh
                    ? '貼上 YouTube 網址或影片 ID...'
                    : 'Paste YouTube URL or video ID...'
                }
                className="w-full sm:w-56 rounded-lg border border-white/[0.1] bg-[#0b0d12] px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/60 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
              >
                {isZh ? '載入' : 'Load'}
              </button>
            </form>
            <button
              type="button"
              onClick={() => setShowVideoPanel(false)}
              title={isZh ? '隱藏 YouTube 影片區，專注檢視和弦小節譜' : 'Hide YouTube video panel'}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#0b0d12] px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-white/25 hover:text-white"
            >
              <ChevronUp className="h-3.5 w-3.5" />
              <span>{isZh ? '隱藏影片' : 'Hide Video'}</span>
            </button>
          </div>
        </div>

        {/* Recently Played Songs Quick Switcher */}
        {recentVideos.length > 0 && (
          <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px]">
            <span className="shrink-0 font-medium text-zinc-500">
              {isZh ? '最近播過：' : 'Recent:'}
            </span>
            {recentVideos.slice(0, 8).map((item) => {
              const isCurrent = item.videoId === videoId
              const label = item.title?.trim() || item.videoId
              return (
                <div
                  key={item.videoId}
                  className={`inline-flex shrink-0 items-center overflow-hidden rounded-lg border transition ${
                    isCurrent
                      ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                      : 'border-white/[0.08] bg-[#0b0d12] text-zinc-300 hover:border-white/25'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => switchToVideoById(item.videoId)}
                    title={`${label} (${item.songBpm} BPM)`}
                    className="inline-flex max-w-[175px] items-center gap-1.5 px-2 py-1 text-left"
                  >
                    <span className="truncate">{label}</span>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                      {item.songBpm}
                    </span>
                  </button>
                  {!isCurrent && (
                    <button
                      type="button"
                      onClick={() => handleRemoveRecentVideo(item.videoId)}
                      aria-label="Remove recent video"
                      className="px-1.5 py-1 text-zinc-500 hover:bg-white/10 hover:text-rose-300"
                    >
                      ×
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* 16:9 Responsive YouTube Embed */}
        <div className="mt-3 overflow-hidden rounded-xl border border-white/[0.08] bg-black aspect-video">
          <div ref={playerHostRef} className="h-full w-full [&>iframe]:h-full [&>iframe]:w-full" />
        </div>

        {/* A-B Loop + Speed + Progressive Trainer */}
        <div
          data-tour="tour-yt-ab"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0b0d12] p-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-zinc-400">
              {formatSec(currentTime)}
            </span>
            <button
              type="button"
              onClick={() => setPointA(Math.floor(currentTime * 10) / 10)}
              className={`rounded-md border px-2 py-1 font-mono text-[11px] font-semibold transition ${
                pointA !== null
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/[0.1] bg-[#12151e] text-zinc-300 hover:border-white/25'
              }`}
            >
              A: {pointA !== null ? formatSec(pointA) : '--:--'}
            </button>
            <button
              type="button"
              onClick={() => {
                const b = Math.floor(currentTime * 10) / 10
                setPointB(b)
                if (pointA !== null && b > pointA) setLoopEnabled(true)
              }}
              className={`rounded-md border px-2 py-1 font-mono text-[11px] font-semibold transition ${
                pointB !== null
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                  : 'border-white/[0.1] bg-[#12151e] text-zinc-300 hover:border-white/25'
              }`}
            >
              B: {pointB !== null ? formatSec(pointB) : '--:--'}
            </button>
            <button
              type="button"
              disabled={pointA === null || pointB === null || pointB <= pointA}
              onClick={() => setLoopEnabled((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-35 ${
                loopEnabled
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'border border-white/[0.1] bg-[#12151e] text-zinc-300 hover:border-emerald-400/50'
              }`}
            >
              <Repeat className="h-3 w-3" />
              {isZh ? 'A-B 循環' : 'Loop A-B'}
            </button>
            {(pointA !== null || pointB !== null) && (
              <button
                type="button"
                onClick={() => {
                  setPointA(null)
                  setPointB(null)
                  setLoopEnabled(false)
                  setLoopCount(0)
                }}
                className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
                title={isZh ? '重設 A-B' : 'Reset A-B'}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Playback Speed + Progressive Trainer */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Gauge className="h-3.5 w-3.5 text-amber-400" />
            <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#12151e] p-0.5">
              {SPEEDS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => handleApplySpeed(sp)}
                  className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold transition ${
                    Math.abs(speed - sp) < 0.02
                      ? 'bg-amber-500 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {Math.round(sp * 100)}%
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setProgressiveSpeed((v) => !v)
                setLoopCount(0)
              }}
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                progressiveSpeed
                  ? 'border-violet-400/60 bg-violet-500/20 text-violet-200'
                  : 'border-white/[0.08] bg-[#12151e] text-zinc-400 hover:text-zinc-200'
              }`}
              title={
                isZh
                  ? '每循環 2 次自動提速 +5%（上限 100%）'
                  : 'Auto +5% speed every 2 loops up to 100%'
              }
            >
              {isZh ? `漸進加速 (${loopCount})` : `Ramp +5% (${loopCount})`}
            </button>
          </div>

          {/* BPM-Synced Practice Speed Row */}
          <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5 text-zinc-400">
              <span className="font-medium text-sky-300/90">
                {isZh ? '練習目標速度 (調倍速)' : 'Practice Target BPM (Speed)'}:
              </span>
              <button
                type="button"
                onClick={() => handleSetTargetBpm(targetPracticeBpm - 5)}
                className="rounded border border-white/[0.1] bg-[#12151e] px-1.5 py-0.5 font-mono text-zinc-300 hover:border-sky-400/50 hover:text-sky-200"
              >
                -5
              </button>
              <input
                type="text"
                inputMode="numeric"
                value={targetBpmDraft}
                onChange={(e) => {
                  const digits = e.target.value.replace(/[^\d]/g, '')
                  setTargetBpmDraft(digits)
                  const num = Number(digits)
                  const minT = Math.max(15, Math.round(songBpm * 0.25))
                  const maxT = Math.round(songBpm * 2)
                  if (digits && num >= minT && num <= maxT) {
                    handleSetTargetBpm(num)
                  }
                }}
                onBlur={() => commitTargetBpmDraft(targetBpmDraft)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitTargetBpmDraft(targetBpmDraft)
                    ;(e.target as HTMLInputElement).blur()
                  }
                }}
                aria-label={isZh ? '練習目標 BPM' : 'Practice Target BPM'}
                className="w-16 rounded border border-sky-400/40 bg-[#12151e] px-1.5 py-0.5 text-center font-mono text-xs font-semibold text-sky-200 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleSetTargetBpm(targetPracticeBpm + 5)}
                className="rounded border border-white/[0.1] bg-[#12151e] px-1.5 py-0.5 font-mono text-zinc-300 hover:border-sky-400/50 hover:text-sky-200"
              >
                +5
              </button>
              <span className="font-mono text-zinc-500">
                ({isZh ? '原曲' : 'Orig'} {songBpm} × {Math.round(speed * 100)}%)
              </span>
            </div>
            {Math.abs(speed - 1.0) >= 0.01 && (
              <button
                type="button"
                onClick={() => handleApplySpeed(1.0)}
                className="rounded border border-white/[0.08] bg-[#12151e] px-2 py-0.5 text-[10.5px] text-zinc-400 hover:text-zinc-200"
              >
                {isZh ? '恢復原速' : 'Reset 100%'}
              </button>
            )}
          </div>

          {/* Synced Metronome + Beat 1 Alignment + Auto BPM Detector */}
          <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMetroEnabled((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-semibold transition ${
                  metroEnabled
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/[0.1] bg-[#12151e] text-zinc-300 hover:border-emerald-400/40'
                }`}
              >
                <Timer className="h-3 w-3" />
                {isZh ? '同步節拍器' : 'Sync Click'}
              </button>

              {metroEnabled && (
                <div className="inline-flex items-center gap-1 px-1">
                  {Array.from({ length: metroBeatsPerBar }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-2 w-2 rounded-full transition ${
                        activeBeatInBar === idx
                          ? metroBeatsPerBar > 1 && idx === 0
                            ? 'bg-amber-400 scale-125 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                            : 'bg-emerald-400 scale-110'
                          : 'bg-zinc-700'
                      }`}
                    />
                  ))}
                </div>
              )}

              <div className="inline-flex rounded-md border border-white/[0.08] bg-[#12151e] p-0.5">
                {([4, 3, 1] as const).map((bpb) => (
                  <button
                    key={bpb}
                    type="button"
                    onClick={() => setMetroBeatsPerBar(bpb)}
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition ${
                      metroBeatsPerBar === bpb
                        ? 'bg-zinc-700 text-zinc-100'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {bpb === 1 ? '1/1' : `${bpb}/4`}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleSyncBeat1}
                className="rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-1 font-medium text-amber-200 transition hover:border-amber-400/60 hover:bg-amber-500/20"
                title={
                  isZh
                    ? '在歌曲第 1 拍落下瞬間按一下，對齊節拍器起點'
                    : 'Press right on Beat 1 to align metronome grid'
                }
              >
                {isZh ? '對齊第 1 拍' : 'Sync Beat 1'}
              </button>

              <div className="inline-flex items-center gap-0.5 font-mono text-[10px] text-zinc-400">
                <button
                  type="button"
                  onClick={() => handleNudgeOffset(-0.02)}
                  className="rounded border border-white/[0.08] bg-[#12151e] px-1.5 py-0.5 hover:border-white/25 hover:text-zinc-200"
                  title="-20ms"
                >
                  -20ms
                </button>
                <button
                  type="button"
                  onClick={() => handleNudgeOffset(0.02)}
                  className="rounded border border-white/[0.08] bg-[#12151e] px-1.5 py-0.5 hover:border-white/25 hover:text-zinc-200"
                  title="+20ms"
                >
                  +20ms
                </button>
              </div>

              {/* Metronome Volume Slider */}
              <div
                className="inline-flex items-center gap-1 text-zinc-400"
                title={isZh ? '調整節拍器音量' : 'Metronome click volume'}
              >
                <Volume2 className="h-3 w-3 text-emerald-400" />
                <input
                  type="range"
                  min={0.2}
                  max={2.4}
                  step={0.1}
                  value={metroVolume}
                  onChange={(e) => setMetroVolume(Number(e.target.value))}
                  aria-label={isZh ? '節拍器音量' : 'Metronome Volume'}
                  className="h-1 w-14 accent-emerald-400 cursor-pointer"
                />
                <span className="w-8 font-mono text-[10px] text-zinc-500">
                  {Math.round(metroVolume * 100)}%
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleTapTempo}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/70 bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-zinc-950 shadow-sm transition hover:bg-amber-400 active:scale-95"
                title={
                  isZh
                    ? '跟著歌曲節拍連點 4 下，測出原曲 BPM 並自動對齊第 1 拍'
                    : 'Tap 4 times along with the beat to measure original BPM & align Beat 1'
                }
              >
                <Hand className="h-3.5 w-3.5" />
                {isZh ? 'Tap 打拍測原曲' : 'Tap Song BPM'}
              </button>

              <button
                type="button"
                onClick={() => void handleAutoDetectBpm()}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-medium transition ${
                  detectingBpm
                    ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                    : 'border-sky-400/40 bg-sky-500/10 text-sky-200 hover:border-sky-400/65 hover:bg-sky-500/20'
                }`}
                title={
                  isZh
                    ? '透過分頁音訊擷取 8 秒自動偵測原曲 BPM（彈窗請選擇目前分頁並勾選音訊）'
                    : 'Capture 8s of tab audio to auto-detect song BPM (pick this tab + Share tab audio)'
                }
              >
                {detectingBpm ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>
                      {isZh
                        ? `收音偵測 ${Math.round(detectProgress * 100)}%`
                        : `Listening ${Math.round(detectProgress * 100)}%`}
                    </span>
                    <span className="inline-block h-1.5 w-8 overflow-hidden rounded-full bg-rose-950">
                      <span
                        className="block h-full bg-emerald-400 transition-all duration-75"
                        style={{ width: `${Math.max(8, Math.round(detectLevel * 100))}%` }}
                      />
                    </span>
                  </>
                ) : (
                  <>
                    <Radio className="h-3 w-3" />
                    {isZh ? '自動測速' : 'Auto BPM'}
                  </>
                )}
              </button>
            </div>

            {detectNotice && (
              <p className="w-full text-[10.5px] text-sky-300">{detectNotice}</p>
            )}
          </div>
        </div>
      </section>

      {/* Right: Chord Timeline Sync + Send to Studio Reharmonizer + Saved Loops */}
      <section
        data-tour="tour-yt-chords"
        className={`${
          showVideoPanel ? 'lg:col-span-5' : 'lg:col-span-12'
        } flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#12151e] p-3.5 shadow-xl`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
          <div className="flex items-center gap-2">
            <Music2 className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-bold text-zinc-100">
              {isZh ? '和弦筆記與同步改編' : 'Chord Notes & Sync Reharmonize'}
            </h3>
            {!showVideoPanel && (
              <button
                type="button"
                onClick={() => setShowVideoPanel(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/25"
              >
                <Youtube className="h-3.5 w-3.5" />
                <span>{isZh ? '顯示 YouTube 影片' : 'Show YouTube'}</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-amber-300/90">
              {isZh ? '原曲 BPM' : 'Song BPM'}
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={songBpmDraft}
              onChange={(e) => {
                const digits = e.target.value.replace(/[^\d]/g, '')
                setSongBpmDraft(digits)
                const num = Number(digits)
                if (digits && num >= 20 && num <= 300) {
                  setSongBpm(num)
                }
              }}
              onBlur={() => commitSongBpmDraft(songBpmDraft)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitSongBpmDraft(songBpmDraft)
                  ;(e.target as HTMLInputElement).blur()
                }
              }}
              aria-label={isZh ? '原曲 BPM' : 'Original Song BPM'}
              className="w-14 rounded-md border border-amber-400/40 bg-[#0b0d12] px-1.5 py-0.5 text-center font-mono text-xs font-bold text-amber-300 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleTapTempo}
              className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-zinc-950 shadow-sm transition hover:bg-amber-400 active:scale-95"
              title={
                isZh
                  ? '跟著原曲節拍連點 4 下測出原曲 BPM'
                  : 'Tap 4 times with the song to measure original BPM'
              }
            >
              <Hand className="h-3.5 w-3.5" />
              {isZh ? 'Tap 打拍' : 'Tap'}
            </button>
          </div>
        </div>

        {/* Chord Sequence Input */}
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              {detectedKey && (
                <span className="rounded-md border border-cyan-400/35 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-cyan-200">
                  {isZh ? '自動偵測調性：' : 'Detected Key: '}
                  {formatDetectedKeyLabel(detectedKey)}
                </span>
              )}
            </div>
            <Tooltip
              side="bottom"
              title={isZh ? '和弦輸入格式說明' : 'Chord Input Syntax'}
              desc={
                isZh
                  ? '免網址也可直接貼整首歌（自動濾歌詞與中英文段落）。用 | 分小節（如 | Cmaj7 | Am7 D7 |）、. 延拍（| Am7 . . D7 |）或 :拍數（G:3 D:1）。'
                  : 'Paste full songs with lyrics/sections even without a URL. Use | for bars, . for holds (| Am7 . . D7 |), or :beats (G:3 D:1).'
              }
            >
              <button
                type="button"
                aria-label={isZh ? '和弦輸入格式說明' : 'Chord input syntax help'}
                className="inline-flex items-center justify-center rounded-md border border-white/[0.08] bg-[#0b0d12] p-1 text-zinc-400 transition hover:border-amber-400/40 hover:text-amber-200"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          </div>
          <textarea
            rows={3}
            wrap="off"
            value={chordsText}
            onChange={(e) => {
              const el = e.target
              const rawVal = el.value
              const start = el.selectionStart
              const end = el.selectionEnd
              const sanitized = sanitizeChordSheetChars(rawVal)
              const formatted = formatChordsTextCase(sanitized)
              setChordsText(formatted)
              if (formatted.length === rawVal.length) {
                requestAnimationFrame(() => {
                  if (document.activeElement === el && start !== null && end !== null) {
                    el.setSelectionRange(start, end)
                  }
                })
              }
            }}
            placeholder="Cmaj7 | Am7 D7 | Em7 . . A7 | Dm7:2 G7:2"
            className="w-full whitespace-pre overflow-x-auto rounded-xl border border-white/[0.1] bg-[#0b0d12] px-2.5 py-2 font-mono text-xs leading-snug text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/60 focus:outline-none"
          />
        </div>

        {/* Multi-Select & Drag-to-Progression Toolbar */}
        {parsedBars.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-white/[0.08] bg-[#0b0d12] px-2.5 py-1.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedOrderedChords.length > 0 ? (
                <Tooltip
                  side="top"
                  title={isZh ? '拖曳已選和弦' : 'Drag Selected Chords'}
                  desc={
                    isZh
                      ? '直接按住此標籤或任一已選和弦，拖拉到下方進行草稿條即可批次插入。'
                      : 'Drag this pill or any selected chord directly into the progression bar.'
                  }
                >
                  <span
                    draggable
                    onDragStart={(e) =>
                      setChordDragData(e, {
                        symbol: selectedOrderedChords[0].symbol,
                        beats: Math.max(1, Math.min(12, Math.round(selectedOrderedChords[0].beats))),
                        batch: selectedOrderedChords.map((c) => ({
                          symbol: c.symbol,
                          beats: Math.max(1, Math.min(12, Math.round(c.beats))),
                          ...(c.section ? { section: c.section } : {}),
                        })),
                      })
                    }
                    className="inline-flex cursor-grab items-center gap-1 rounded-md border border-cyan-400/50 bg-cyan-500/15 px-2 py-0.5 font-semibold text-cyan-200 active:cursor-grabbing"
                  >
                    {isZh
                      ? `已選 ${selectedOrderedChords.length}`
                      : `${selectedOrderedChords.length} selected`}
                  </span>
                </Tooltip>
              ) : (
                <Tooltip
                  side="top"
                  title={isZh ? '多選與拖拉操作說明' : 'Multi-Select & Drag Tips'}
                  desc={
                    isZh
                      ? '點和弦單選｜Shift 連選範圍｜Cmd/Ctrl 跳選多顆｜點段落名全選整段｜按住任一已選和弦即可拖入下方草稿條。'
                      : 'Click to select · Shift for range · Cmd/Ctrl to toggle · Click section header to select all · Drag into progression bar.'
                  }
                >
                  <button
                    type="button"
                    aria-label={isZh ? '多選與拖拉操作說明' : 'Multi-select help'}
                    className="inline-flex items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.03] p-1 text-zinc-400 transition hover:border-cyan-400/40 hover:text-cyan-200"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                  </button>
                </Tooltip>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {selectedOrderedChords.length > 0 && onAppendChordsToStudio && (
                <button
                  type="button"
                  onClick={() =>
                    onAppendChordsToStudio(
                      selectedOrderedChords.map((c) => ({
                        symbol: c.symbol,
                        beats: c.beats,
                        ...(c.section ? { section: c.section } : {}),
                      })),
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
                >
                  <Plus className="h-3 w-3" />
                  {isZh ? '加入草稿條' : 'Append'}
                </button>
              )}
              {selectedOrderedChords.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onImportToStudio(
                      selectedOrderedChords.map((c) => ({
                        symbol: c.symbol,
                        beats: c.beats,
                        ...(c.section ? { section: c.section } : {}),
                      })),
                      songBpm,
                      false,
                    )
                  }
                  className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-200 transition hover:bg-amber-500/25"
                >
                  {isZh ? '取代草稿條' : 'Replace Bar'}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setSelectedChordIndices(parsedChords.map((_, i) => i))
                }
                className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 text-zinc-300 transition hover:border-white/20 hover:text-white"
              >
                {isZh ? '全選' : 'All'}
              </button>
              {selectedOrderedChords.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedChordIndices([])
                    setAnchorChordIdx(null)
                  }}
                  className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 text-zinc-400 transition hover:text-zinc-200"
                >
                  {isZh ? '取消' : 'Clear'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Compact Section-Grouped Chord Chart Grid (syncs with both A-B loop & bottom ProgressionBar) */}
        {parsedBars.length > 0 && (
          <div className="max-h-[300px] space-y-2.5 overflow-y-auto pr-0.5">
            {parsedSections.map((group, secIdx) => {
              const sectionIndices = group.bars.flatMap((b) =>
                b.items.map((it) => it.globalIdx),
              )
              const allSectionSelected =
                sectionIndices.length > 0 &&
                sectionIndices.every((i) => selectedChordIndices.includes(i))
              return (
              <div key={`${group.section ?? 'all'}-${secIdx}`} className="space-y-1.5">
                {group.section && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) =>
                        handleSelectSection(sectionIndices, e.metaKey || e.ctrlKey)
                      }
                      title={
                        isZh
                          ? '點擊全選此段落和弦（Cmd/Ctrl 可累加其他段落）'
                          : 'Click to select all chords in this section'
                      }
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10.5px] font-bold transition ${
                        allSectionSelected
                          ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
                          : 'border-amber-400/35 bg-amber-500/15 text-amber-200 hover:border-amber-300/60'
                      }`}
                    >
                      {group.section}
                    </button>
                    <div className="h-px flex-1 bg-white/[0.08]" />
                    <span className="font-mono text-[10px] text-zinc-500">
                      {group.bars.length} {isZh ? '小節' : 'bars'}
                    </span>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-1 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8">
                  {group.bars.map(({ barNumber, items }) => {
                    const barHasActive = items.some(
                      (it) => it.globalIdx === effectiveActiveChordIdx,
                    )
                    return (
                      <div
                        key={`bar-${barNumber}`}
                        className={`rounded-lg border p-1 transition ${
                          barHasActive
                            ? 'border-emerald-400/70 bg-emerald-500/10 shadow-[0_0_12px_-4px_rgba(16,185,129,0.7)]'
                            : 'border-white/[0.08] bg-[#0b0d12]'
                        }`}
                      >
                        <div className="mb-0.5 flex items-center justify-between px-0.5 font-mono text-[9px] text-zinc-500">
                          <span>#{barNumber}</span>
                          {items.length > 1 && (
                            <span className="text-[8.5px] text-zinc-600">{items.length}</span>
                          )}
                        </div>
                        <div className="flex items-stretch gap-0.5">
                          {items.map(({ event, globalIdx }) => {
                            const isLiveActive = globalIdx === effectiveActiveChordIdx
                            const isMultiSelected = selectedChordIndices.includes(globalIdx)
                            const isPreviewFocused =
                              effectiveActiveChordIdx < 0 && globalIdx === previewChordIdx
                            return (
                              <button
                                key={`${event.symbol}-${globalIdx}`}
                                type="button"
                                draggable
                                onDragStart={(e) => {
                                  const dragItems =
                                    isMultiSelected && selectedOrderedChords.length > 1
                                      ? selectedOrderedChords
                                      : [event]
                                  setChordDragData(e, {
                                    symbol: dragItems[0].symbol,
                                    beats: Math.max(
                                      1,
                                      Math.min(12, Math.round(dragItems[0].beats)),
                                    ),
                                    batch: dragItems.map((c) => ({
                                      symbol: c.symbol,
                                      beats: Math.max(
                                        1,
                                        Math.min(12, Math.round(c.beats)),
                                      ),
                                      ...(c.section ? { section: c.section } : {}),
                                    })),
                                  })
                                }}
                                onMouseDown={(e) => {
                                  if (e.shiftKey) e.preventDefault()
                                }}
                                style={{ flexGrow: Math.max(1, event.beats) }}
                                onClick={(e) =>
                                  handleSelectParsedChord(globalIdx, event.symbol, {
                                    shiftKey: e.shiftKey,
                                    metaOrCtrlKey: e.metaKey || e.ctrlKey,
                                  })
                                }
                                className={`flex min-w-0 flex-1 cursor-grab flex-col items-center justify-center rounded border px-1 py-1 font-mono text-[11px] font-bold leading-tight transition active:cursor-grabbing ${
                                  isLiveActive
                                    ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                                    : isMultiSelected
                                      ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-100 shadow-[0_0_10px_-4px_rgba(34,211,238,0.8)]'
                                      : isPreviewFocused
                                        ? 'border-amber-400/80 bg-amber-500/20 text-amber-200'
                                        : 'border-white/[0.06] bg-[#12151e] text-zinc-200 hover:border-amber-400/50 hover:text-amber-200'
                                }`}
                              >
                                <span className="w-full truncate text-center">
                                  {event.symbol}
                                </span>
                                {(hasVariedChordBeats || items.length > 1) && (
                                  <span className="text-[8.5px] font-normal text-zinc-400">
                                    {event.beats}b
                                  </span>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
              )
            })}
          </div>
        )}

        {/* Live Vertical Chord Diagram Preview (collapsible; syncs with ProgressionBar & A-B loop) */}
        {previewChordSymbol && previewData && (
          <div className="rounded-xl border border-white/[0.08] bg-[#0b0d12] p-2.5">
            <div className={`flex flex-wrap items-center justify-between gap-1.5 ${showChordDiagram ? 'mb-2' : ''}`}>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-sm font-bold text-amber-300">
                  {previewChordSymbol}
                </span>
                {capo > 0 && (
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                    Capo {capo} → {previewData.shapeSym}
                  </span>
                )}
                {studioIsPlaying && (
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                    {isZh ? '草稿條同步' : 'Studio Sync'}
                  </span>
                )}
                {!studioIsPlaying && activeChordIdx >= 0 && (
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                    {isZh ? '循環同步' : 'Loop Sync'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                {showChordDiagram && previewData.voicings.length > 1 && (
                  <div className="inline-flex items-center rounded-md border border-white/[0.08] bg-[#12151e] p-0.5 font-mono text-[10.5px] text-zinc-300">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewVoicingIdx(
                          (previewData.safeIdx - 1 + previewData.voicings.length) %
                            previewData.voicings.length,
                        )
                      }
                      className="rounded p-0.5 hover:bg-white/10"
                      aria-label="Previous voicing"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-1">
                      {previewData.safeIdx + 1}/{previewData.voicings.length}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewVoicingIdx(
                          (previewData.safeIdx + 1) % previewData.voicings.length,
                        )
                      }
                      className="rounded p-0.5 hover:bg-white/10"
                      aria-label="Next voicing"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {showChordDiagram && (
                  <div className="inline-flex rounded-md border border-white/[0.08] bg-[#12151e] p-0.5 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => setDiagramOrientation('vertical')}
                      className={`rounded px-1.5 py-0.5 font-medium transition ${
                        diagramOrientation === 'vertical'
                          ? 'bg-amber-500/25 text-amber-200'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {isZh ? '直向' : 'Vert'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiagramOrientation('horizontal')}
                      className={`rounded px-1.5 py-0.5 font-medium transition ${
                        diagramOrientation === 'horizontal'
                          ? 'bg-amber-500/25 text-amber-200'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {isZh ? '橫向指板' : 'Horiz'}
                    </button>
                  </div>
                )}

                {showChordDiagram && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewDrop2((v) => !v)
                      setPreviewVoicingIdx(0)
                    }}
                    className={`rounded-md border px-2 py-0.5 text-[10.5px] font-semibold transition ${
                      previewDrop2
                        ? 'border-fuchsia-400/60 bg-fuchsia-500/20 text-fuchsia-200'
                        : 'border-white/[0.08] bg-[#12151e] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Drop 2
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (previewData.activeVoicing) {
                      void audioEngine.strumChord(
                        previewData.activeVoicing.midiNotes.map((m) => m + capo),
                      )
                    } else {
                      onAuditionChord(previewChordSymbol)
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200 hover:bg-amber-500/30"
                >
                  <Volume2 className="h-3 w-3" />
                  {isZh ? '試聽' : 'Strum'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowChordDiagram((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#12151e] px-2 py-0.5 text-[10.5px] font-medium text-zinc-300 transition hover:border-white/20 hover:text-white"
                  title={
                    showChordDiagram
                      ? isZh
                        ? '收起指型預覽'
                        : 'Collapse chord diagram'
                      : isZh
                        ? '展開指型預覽'
                        : 'Expand chord diagram'
                  }
                >
                  {showChordDiagram ? (
                    <>
                      <ChevronUp className="h-3 w-3" />
                      {isZh ? '收起指型' : 'Hide'}
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3 w-3" />
                      {isZh ? '展開指型' : 'Diagram'}
                    </>
                  )}
                </button>
              </div>
            </div>

            {showChordDiagram && (
              previewData.activeVoicing ? (
                diagramOrientation === 'vertical' ? (
                  <div className="mx-auto max-w-[240px]">
                    <VerticalChordBox
                      voicing={previewData.activeVoicing}
                      tuningMidi={previewData.tuning.midi}
                      tuningNames={previewData.tuning.names}
                      chordNotes={previewData.info.notes}
                      chordChromas={previewData.info.chromas}
                      chordDegreeLabels={previewData.info.degreeLabels}
                      soundingScaleChromas={previewData.info.chromas}
                      capo={capo}
                      preferFlats={preferFlats}
                      labelMode="note"
                      onPlayNote={(midi) => void audioEngine.playNote(midi)}
                    />
                  </div>
                ) : (
                  (() => {
                    const v = previewData.activeVoicing
                    const totalFrets = Math.max(15, v.maxFret + 1)
                    const width = 920
                    const height = 166
                    const leftPad = 48
                    const rightPad = 16
                    const topPad = 24
                    const bottomPad = 22
                    const boardW = width - leftPad - rightPad
                    const fretW = boardW / totalFrets
                    const strGap = (height - topPad - bottomPad) / 5
                    const getY = (sIdx: number) => topPad + (5 - sIdx) * strGap
                    const getX = (f: number) =>
                      f === 0 ? leftPad - 15 : leftPad + (f - 0.5) * fretW
                    const rootChroma = previewData.info.chromas[0] ?? -1
                    const inlays = new Set([3, 5, 7, 9, 15])
                    return (
                      <div className="overflow-x-auto">
                        <svg
                          viewBox={`0 0 ${width} ${height}`}
                          className="w-full max-h-[168px] min-w-[540px] select-none"
                          role="img"
                          aria-label={`${previewChordSymbol} horizontal fretboard`}
                        >
                          <rect
                            x={leftPad}
                            y={topPad - 10}
                            width={boardW}
                            height={height - topPad - bottomPad + 20}
                            rx={6}
                            fill="#14131a"
                            stroke="rgba(255,255,255,0.08)"
                          />
                          <rect
                            x={leftPad - 3}
                            y={topPad - 10}
                            width={6}
                            height={height - topPad - bottomPad + 20}
                            rx={2}
                            fill={capo > 0 ? '#10b981' : '#d4d4d8'}
                          />
                          {Array.from({ length: totalFrets }, (_, i) => i + 1).map((f) => {
                            const x = leftPad + f * fretW
                            const cx = getX(f)
                            return (
                              <g key={`h-fret-${f}`}>
                                <line
                                  x1={x}
                                  y1={topPad - 10}
                                  x2={x}
                                  y2={height - bottomPad + 10}
                                  stroke="rgba(255,255,255,0.14)"
                                  strokeWidth={f === 12 ? 2 : 1.1}
                                />
                                {inlays.has(f) && (
                                  <circle
                                    cx={cx}
                                    cy={topPad + strGap * 2.5}
                                    r={3.5}
                                    fill="rgba(255,255,255,0.09)"
                                  />
                                )}
                                {f === 12 && (
                                  <>
                                    <circle cx={cx} cy={topPad + strGap * 1.5} r={3.5} fill="rgba(255,255,255,0.12)" />
                                    <circle cx={cx} cy={topPad + strGap * 3.5} r={3.5} fill="rgba(255,255,255,0.12)" />
                                  </>
                                )}
                                <text
                                  x={cx}
                                  y={height - 5}
                                  textAnchor="middle"
                                  className="fill-zinc-500 font-mono text-[9.5px]"
                                >
                                  {f}
                                </text>
                              </g>
                            )
                          })}
                          {previewData.tuning.names.map((sName, sIdx) => {
                            const y = getY(sIdx)
                            const fret = v.frets[sIdx]
                            const isMuted = fret === null
                            return (
                              <g key={`h-str-${sIdx}`}>
                                <line
                                  x1={leftPad}
                                  y1={y}
                                  x2={leftPad + boardW}
                                  y2={y}
                                  stroke="rgba(255,255,255,0.28)"
                                  strokeWidth={1 + (5 - sIdx) * 0.25}
                                />
                                <text
                                  x={14}
                                  y={y + 3.5}
                                  textAnchor="middle"
                                  className="fill-zinc-400 font-mono text-[10px] font-semibold"
                                >
                                  {sName}
                                </text>
                                {isMuted && (
                                  <text
                                    x={leftPad - 15}
                                    y={y + 3.5}
                                    textAnchor="middle"
                                    className="fill-rose-400/80 font-mono text-[10px] font-bold"
                                  >
                                    ×
                                  </text>
                                )}
                                {!isMuted && (() => {
                                  const cx = getX(fret)
                                  const shapeMidi = previewData.tuning.midi[sIdx] + fret
                                  const chroma = ((shapeMidi % 12) + 12) % 12
                                  const isRoot = chroma === rootChroma
                                  const noteIdx = previewData.info.chromas.indexOf(chroma)
                                  const label =
                                    noteIdx >= 0
                                      ? previewData.info.notes[noteIdx]
                                      : (preferFlats
                                          ? ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
                                          : ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])[chroma]
                                  const fill =
                                    fret === 0
                                      ? '#0b0d12'
                                      : isRoot
                                        ? '#f59e0b'
                                        : v.type === 'drop2'
                                          ? '#d946ef'
                                          : '#0ea5e9'
                                  const stroke = isRoot
                                    ? '#fcd34d'
                                    : v.type === 'drop2'
                                      ? '#f0abfc'
                                      : '#7dd3fc'
                                  return (
                                    <g
                                      className="cursor-pointer"
                                      onClick={() => void audioEngine.playNote(shapeMidi + capo)}
                                    >
                                      <circle
                                        cx={cx}
                                        cy={y}
                                        r={9.5}
                                        fill={fill}
                                        stroke={stroke}
                                        strokeWidth={fret === 0 ? 1.8 : 1.3}
                                      />
                                      <text
                                        x={cx}
                                        y={y + 3.3}
                                        textAnchor="middle"
                                        className={`font-mono text-[9.5px] font-bold ${
                                          fret === 0
                                            ? isRoot
                                              ? 'fill-amber-300'
                                              : 'fill-sky-300'
                                            : 'fill-zinc-950'
                                        }`}
                                      >
                                        {label}
                                      </text>
                                    </g>
                                  )
                                })()}
                              </g>
                            )
                          })}
                        </svg>
                      </div>
                    )
                  })()
                )
              ) : (
                <p className="py-3 text-center text-[11px] text-zinc-500">
                  {previewDrop2
                    ? isZh
                      ? '此和弦無 Drop 2 指型（三和弦請關閉 Drop 2）'
                      : 'No Drop 2 voicing for this triad — toggle Drop 2 off'
                    : isZh
                      ? '暫無可用指型'
                      : 'No voicing available'}
                </p>
              )
            )}
          </div>
        )}

        {/* One-Click Play with Bottom ProgressionBar (works without YouTube) or Send to Studio */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={parsedChords.length === 0 && !studioIsPlaying}
            onClick={() => {
              if (studioIsPlaying && onToggleStudioPlay) {
                onToggleStudioPlay()
              } else {
                onImportToStudio(
                  parsedChords.map((c) => ({
                    symbol: c.symbol,
                    beats: c.beats,
                    ...(c.section ? { section: c.section } : {}),
                  })),
                  songBpm,
                  true,
                )
              }
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold shadow-lg transition disabled:opacity-40 ${
              studioIsPlaying
                ? 'border border-rose-400/50 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
            }`}
          >
            {studioIsPlaying ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>{isZh ? '停止草稿條播放' : 'Stop Progression'}</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{isZh ? '免影片・送入草稿條播放' : 'Play via Progression Bar'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={parsedChords.length === 0}
            onClick={() =>
              onImportToStudio(
                parsedChords.map((c) => ({
                  symbol: c.symbol,
                  beats: c.beats,
                  ...(c.section ? { section: c.section } : {}),
                })),
                songBpm,
                false,
              )
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-3 py-2 text-xs font-bold text-zinc-950 shadow-lg transition hover:brightness-110 disabled:opacity-40"
          >
            <span>{isZh ? '僅匯入下方草稿條' : 'Load to Progression Bar'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Save Chord Draft (works without YouTube URL; auto-detects key for Studio) */}
        {onSaveChordDraft && (
          <div className="mt-1 rounded-xl border border-cyan-400/20 bg-cyan-950/20 p-2.5">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder={
                  isZh
                    ? '草稿名稱（選填，無影片網址也能直接儲存和弦草稿）'
                    : 'Draft name (optional — save chords without YouTube URL)'
                }
                className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#0b0d12] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-400/60 focus:outline-none"
              />
              <button
                type="button"
                disabled={parsedChords.length === 0}
                onClick={() => {
                  if (parsedChords.length === 0) return
                  const fallbackTitle =
                    videoTitle.trim() ||
                    `${isZh ? '和弦草稿' : 'Chord Draft'} (${parsedChords
                      .slice(0, 4)
                      .map((c) => c.symbol)
                      .join(' ')})`
                  const finalName = draftName.trim() || fallbackTitle
                  const appliedKey = onSaveChordDraft(
                    finalName,
                    parsedChords.map((c) => ({
                      symbol: c.symbol,
                      beats: c.beats,
                      ...(c.section ? { section: c.section } : {}),
                    })),
                    songBpm,
                  )
                  setDraftName('')
                  const keyText = formatDetectedKeyLabel(appliedKey)
                  setDraftSavedNotice(
                    isZh
                      ? `已儲存草稿「${finalName}」${keyText ? `（回編曲工作室已自動偵測為 ${keyText}）` : ''}`
                      : `Saved draft "${finalName}"${keyText ? ` (Auto-detected ${keyText} in Studio)` : ''}`,
                  )
                  window.setTimeout(() => setDraftSavedNotice(null), 4000)
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/30 disabled:opacity-35"
              >
                <Save className="h-3.5 w-3.5" />
                {isZh ? '儲存為草稿' : 'Save Draft'}
              </button>
            </div>
            {draftSavedNotice && (
              <p className="mt-1.5 text-[11px] font-medium text-emerald-300">
                ✓ {draftSavedNotice}
              </p>
            )}
          </div>
        )}

        {/* Save Current A-B Loop */}
        <div className="mt-1 border-t border-white/[0.06] pt-3">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={loopName}
              onChange={(e) => setLoopName(e.target.value)}
              placeholder={isZh ? '段落名稱（如：副歌、Solo）' : 'Section name (e.g. Chorus, Solo)'}
              className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#0b0d12] px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
            />
            <button
              type="button"
              disabled={pointA === null || pointB === null || pointB <= pointA}
              onClick={handleSaveLoop}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-35"
            >
              <Bookmark className="h-3 w-3" />
              {isZh ? '儲存段落' : 'Save Loop'}
            </button>
          </div>

          {videoLoops.length > 0 && (
            <div className="mt-2 flex max-h-40 flex-col gap-1.5 overflow-y-auto">
              {videoLoops.map((loop) => (
                <div
                  key={loop.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#0b0d12] px-2.5 py-1.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPointA(loop.startSec)
                      setPointB(loop.endSec)
                      setSongBpm(loop.bpm)
                      setChordsText(loop.chordsText)
                      setLoopEnabled(true)
                      try {
                        playerRef.current?.seekTo(loop.startSec, true)
                        playerRef.current?.playVideo()
                      } catch {
                        // ignore
                      }
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-amber-200"
                  >
                    <Play className="h-3 w-3 shrink-0 text-emerald-400" />
                    <span className="truncate font-semibold text-zinc-100">{loop.name}</span>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                      {formatSec(loop.startSec)}–{formatSec(loop.endSec)} · {loop.bpm} BPM
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onDeleteLoop) {
                        onDeleteLoop(loop.id)
                      } else {
                        setInternalSavedLoops((prev) => prev.filter((item) => item.id !== loop.id))
                      }
                    }}
                    className="rounded p-1 text-zinc-500 hover:bg-white/10 hover:text-rose-300"
                    aria-label="Delete loop"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
