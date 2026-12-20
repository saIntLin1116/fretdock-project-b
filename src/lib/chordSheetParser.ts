import { getChordInfo } from './musicTheory'

export interface ParsedChordSheetEvent {
  symbol: string
  beats: number
  barNumber: number
  startBeat: number
  endBeat: number
  section?: string
}

export function sanitizeChordSheetChars(text: string): string {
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

export function normalizeChordCase(raw: string): string {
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
    if (acc === 'B') acc = 'b'
    return `${root}${acc}${normalizeSuffix(rest)}`
  }

  const normalizeBass = (part: string): string => {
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

export function formatChordsTextCase(text: string): string {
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

const SECTION_LABEL_RE =
  /^(?:前奏|主歌|導歌|預副歌|副歌|橋段|間奏|尾奏|結尾|反覆|過門|獨奏|intro|verse|pre[\s-]?chorus|chorus|bridge|interlude|solo|instrumental|outro|ending|tag|hook|coda|refrain|turnaround|vamp)(?:\s*[0-9A-Za-z一二三四五六七八九十]+)?$/i

function extractSectionHeader(line: string): {
  section: string
  rest: string
} | null {
  const trimmed = line.trim()
  if (!trimmed) return null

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

  const colonMatch = trimmed.match(/^([^|:：]{1,20})\s*[:：]\s*(.*)$/)
  if (colonMatch) {
    const label = colonMatch[1].trim()
    if (SECTION_LABEL_RE.test(label)) {
      return { section: label, rest: colonMatch[2].trim() }
    }
  }

  if (SECTION_LABEL_RE.test(trimmed)) {
    return { section: trimmed, rest: '' }
  }

  return null
}

/**
 * Parse chord sheet text with optional Chinese/English section headers and lyrics.
 */
export function parseChordSheetText(
  text: string,
  barBeats = 4,
): ParsedChordSheetEvent[] {
  const safeBarBeats = barBeats === 3 ? 3 : 4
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
                beats:
                  parsed.explicitBeats ??
                  safeBarBeats / Math.max(1, tokens.length),
                section: currentSection,
              })
            }
          }
        } else {
          const validEntries: (
            | { kind: 'chord'; symbol: string }
            | { kind: 'hold' }
          )[] = []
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
      const chordCount = parsedTokens.filter(
        (t) => !t.hold && t.parsed !== null,
      ).length
      if (chordCount === 0) continue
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
    const ev: ParsedChordSheetEvent = {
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
