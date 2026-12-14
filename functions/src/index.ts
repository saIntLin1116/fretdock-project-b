import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { defineSecret } from 'firebase-functions/params'
import { onRequest } from 'firebase-functions/v2/https'

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY')
const RATE_LIMIT = 15
const RATE_WINDOW_MS = 60_000
const userRequestTimes = new Map<string, number[]>()

if (getApps().length === 0) initializeApp()

interface AiReharmonizePayload {
  chords: { symbol: string; beats?: number }[]
  rootKey: string
  mode: string
  style: string
  taskMode?: 'reharmonize' | 'voicelead'
  prompt?: string
  lang?: 'zh' | 'en'
  providerPreference?: 'auto' | 'gemini' | 'azure'
}

function buildSystemPrompt(
  lang: 'zh' | 'en',
  taskMode: 'reharmonize' | 'voicelead',
): string {
  const languageRule =
    lang === 'zh'
      ? 'All text fields (title, summary, voiceLeadingSummary, soloScaleSuggestion, practiceTip, reason, voiceLeadNote) MUST be written in natural Traditional Chinese (繁體中文).'
      : 'All text fields (title, summary, voiceLeadingSummary, soloScaleSuggestion, practiceTip, reason, voiceLeadNote) MUST be written in concise, natural English.'

  const roleRule =
    taskMode === 'voicelead'
      ? 'Your focus is VOICE LEADING & HARMONIC CHECKUP: keep the core harmonic skeleton recognizable (or add subtle slash bass / passing extensions only where it dramatically smooths voice leading), and highlight common tones, half-step guide-tone lines (3rds & 7ths), and guitar fret economy.'
      : 'Your focus is STYLE REHARMONIZATION: transform the progression into the target musical style using tasteful extensions, secondary dominants, modal interchange, tritone subs, and smooth guitar voice leading.'

  return [
    'You are FretDock AI Harmony & Voice-Leading Coach, an expert guitar arranger and music theory educator.',
    roleRule,
    'Use standard chord symbols compatible with tonal.js (e.g., Cmaj7, Am9, Dm7, G13, G7b9, E7, Fmaj7#11, C#dim7, G/B, Bm7b5). Avoid unicode symbols like Δ or ø; use maj7, m7b5, dim7 instead.',
    'Keep the total length between 4 and 12 slots.',
    languageRule,
    'Return ONLY a valid JSON object matching this exact schema (no markdown fences, no extra prose):',
    '{"title":"string","summary":"string","voiceLeadingSummary":"string","soloScaleSuggestion":"string","practiceTip":"string","chords":[{"symbol":"string","beats":4,"reason":"string","voiceLeadNote":"string"}]}',
  ].join('\n')
}

function buildUserPrompt(payload: AiReharmonizePayload): string {
  const progression = payload.chords
    .map((chord, index) => `${index + 1}. ${chord.symbol} (${chord.beats ?? 4} beats)`)
    .join(', ')

  return [
    `Key: ${payload.rootKey} ${payload.mode}`,
    `Task mode: ${payload.taskMode ?? 'reharmonize'}`,
    `Original progression: ${progression}`,
    `Target style preset: ${payload.style}`,
    payload.prompt?.trim()
      ? `Additional user request: ${payload.prompt.trim()}`
      : 'Additional user request: Make it musical, smooth on guitar fret positions, and clear for learners.',
  ].join('\n')
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1].trim() : trimmed
  const firstBrace = candidate.indexOf('{')
  const lastBrace = candidate.lastIndexOf('}')
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error('Model response did not contain a JSON object')
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as unknown
}

async function callAzureAiFoundry(
  endpoint: string,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<{ data: unknown; model: string }> {
  const model = process.env.AZURE_AI_MODEL || 'gpt-4o-mini'
  const url = endpoint.includes('/chat/completions')
    ? endpoint
    : `${endpoint.replace(/\/+$/, '')}/chat/completions`
  const response = await fetch(url, {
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

  if (!response.ok) {
    const errorText = await response.text().catch(() => '')
    throw new Error(`Azure AI Foundry HTTP ${response.status}: ${errorText.slice(0, 180)}`)
  }

  const json = (await response.json()) as {
    model?: string
    choices?: { message?: { content?: string } }[]
  }
  const content = json.choices?.[0]?.message?.content
  if (!content) throw new Error('Empty response from Azure AI Foundry')
  return { data: extractJsonObject(content), model: json.model || model }
}

async function callGemini(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<{ data: unknown; model: string }> {
  const models = Array.from(
    new Set(
      [
        process.env.GEMINI_MODEL,
        'gemini-3.8-flash-lite',
        'gemini-2.5-flash',
        'gemini-3.8-flash',
        'gemini-3.5-flash-lite',
      ].filter((model): model is string => Boolean(model?.trim())),
    ),
  )
  let lastError = 'Gemini request failed'

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
    const thinkingConfigs: (Record<string, unknown> | undefined)[] = /^gemini-3/i.test(model)
      ? [{ thinkingLevel: 'minimal' }, { thinkingBudget: 0 }, { thinkingLevel: 'low' }, undefined]
      : /^gemini-2\.5/i.test(model)
        ? [{ thinkingBudget: 0 }, undefined]
        : [undefined]

    let response: Response | null = null
    for (const thinkingConfig of thinkingConfigs) {
      const attemptStart = Date.now()
      response = await fetch(url, {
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
      console.info(
        '[aiReharmonize] gemini_attempt',
        JSON.stringify({
          model,
          thinking: thinkingConfig ?? 'default',
          status: response.status,
          elapsedMs: Date.now() - attemptStart,
        }),
      )
      if (response.status !== 400) break
    }

    if (response && response.ok) {
      const json = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[]
      }
      const content = json.candidates?.[0]?.content?.parts?.[0]?.text
      if (!content) {
        lastError = `Empty response from ${model}`
        continue
      }
      return { data: extractJsonObject(content), model }
    }

    const status = response?.status ?? 0
    const errorText = response ? await response.text().catch(() => '') : ''
    lastError = `Gemini (${model}) HTTP ${status}: ${errorText.slice(0, 160)}`
    if (status !== 404 && status !== 503 && status !== 429) break
  }

  throw new Error(lastError)
}

function isRateLimited(uid: string, now = Date.now()): boolean {
  const recent = (userRequestTimes.get(uid) ?? []).filter(
    (timestamp) => now - timestamp < RATE_WINDOW_MS,
  )
  if (recent.length >= RATE_LIMIT) {
    userRequestTimes.set(uid, recent)
    return true
  }
  recent.push(now)
  userRequestTimes.set(uid, recent)
  return false
}

export const aiReharmonize = onRequest(
  {
    region: 'asia-east1',
    cors: true,
    secrets: [GEMINI_API_KEY],
  },
  async (request, response) => {
    if (request.method !== 'POST') {
      response.status(405).json({ error: 'Method not allowed' })
      return
    }

    const authorization = request.get('authorization')
    const tokenMatch = authorization?.match(/^Bearer\s+(.+)$/i)
    if (!tokenMatch) {
      response.status(401).json({
        error: 'AUTH_REQUIRED',
        message: 'A valid Firebase ID token is required.',
      })
      return
    }

    let uid: string
    try {
      const decodedToken = await getAuth().verifyIdToken(tokenMatch[1])
      uid = decodedToken.uid
    } catch {
      response.status(401).json({
        error: 'AUTH_REQUIRED',
        message: 'A valid Firebase ID token is required.',
      })
      return
    }

    if (isRateLimited(uid)) {
      response.status(429).json({ error: 'RATE_LIMITED', fallbackRequired: true })
      return
    }

    let payload: AiReharmonizePayload | null = null
    try {
      const body = request.body
      payload = (typeof body === 'string' ? JSON.parse(body) : body) as AiReharmonizePayload | null
    } catch {
      response.status(400).json({ error: 'Invalid progression payload' })
      return
    }

    if (!payload || !Array.isArray(payload.chords) || payload.chords.length === 0) {
      response.status(400).json({ error: 'Invalid progression payload' })
      return
    }

    const geminiKey = GEMINI_API_KEY.value().trim()
    const azureEndpoint = process.env.AZURE_AI_ENDPOINT?.trim()
    const azureKey = process.env.AZURE_AI_API_KEY?.trim()
    const preference = payload.providerPreference ?? 'auto'
    const lang = payload.lang === 'en' ? 'en' : 'zh'
    const taskMode = payload.taskMode === 'voicelead' ? 'voicelead' : 'reharmonize'
    const order: ('gemini' | 'azure')[] =
      preference === 'azure'
        ? ['azure']
        : preference === 'gemini'
          ? ['gemini']
          : ['gemini', 'azure']
    const systemPrompt = buildSystemPrompt(lang, taskMode)
    const userPrompt = buildUserPrompt(payload)
    const errors: string[] = []

    for (const provider of order) {
      try {
        if (provider === 'gemini' && geminiKey) {
          const result = await callGemini(geminiKey, systemPrompt, userPrompt)
          response.status(200).json({ provider: 'gemini', model: result.model, result: result.data })
          return
        }
        if (provider === 'azure' && azureEndpoint && azureKey) {
          const result = await callAzureAiFoundry(azureEndpoint, azureKey, systemPrompt, userPrompt)
          response.status(200).json({ provider: 'azure-ai', model: result.model, result: result.data })
          return
        }
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error))
      }
    }

    const errorSummary = errors.length > 0 ? errors.join(' | ') : 'NO_SERVER_KEY'
    console.error('[aiReharmonize] fallback required:', errorSummary)
    response.status(503).json({
      fallbackRequired: true,
      error: errorSummary,
    })
  },
)
