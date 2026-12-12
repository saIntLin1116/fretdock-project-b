// Vercel Serverless Function: Dual-AI Harmony & Voice-Leading Coach Proxy
// Primary: Google Gemini (gemini-3.5-flash-lite) + Optional Dual Cloud: Microsoft Azure AI Foundry

declare const process: { env: Record<string, string | undefined> }

interface IncomingReq {
  method?: string
  body?: unknown
}

interface OutgoingRes {
  setHeader: (name: string, value: string) => void
  status: (code: number) => OutgoingRes
  json: (body: unknown) => void
  end: () => void
}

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
  const progText = payload.chords
    .map((c, idx) => `${idx + 1}. ${c.symbol} (${c.beats ?? 4} beats)`)
    .join(', ')

  return [
    `Key: ${payload.rootKey} ${payload.mode}`,
    `Task mode: ${payload.taskMode ?? 'reharmonize'}`,
    `Original progression: ${progText}`,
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
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1))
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
    const errText = await res.text().catch(() => '')
    throw new Error(`Azure AI Foundry HTTP ${res.status}: ${errText.slice(0, 180)}`)
  }

  const json = (await res.json()) as {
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
  const candidates = [
    process.env.GEMINI_MODEL,
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
  ].filter((m): m is string => Boolean(m && m.trim()))

  const uniqueModels = Array.from(new Set(candidates))
  let lastError = 'Gemini request failed'

  for (const model of uniqueModels) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
        },
      }),
    })

    if (res.ok) {
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[]
      }
      const content = json.candidates?.[0]?.content?.parts?.[0]?.text
      if (!content) {
        lastError = `Empty response from ${model}`
        continue
      }
      return { data: extractJsonObject(content), model }
    }

    const errText = await res.text().catch(() => '')
    lastError = `Gemini (${model}) HTTP ${res.status}: ${errText.slice(0, 160)}`
    if (res.status !== 404 && res.status !== 503 && res.status !== 429) break
  }

  throw new Error(lastError)
}

export default async function handler(req: IncomingReq, res: OutgoingRes) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const payload = (
    typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  ) as AiReharmonizePayload | null

  if (!payload || !Array.isArray(payload.chords) || payload.chords.length === 0) {
    res.status(400).json({ error: 'Invalid progression payload' })
    return
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim()
  const azureEndpoint = process.env.AZURE_AI_ENDPOINT?.trim()
  const azureKey = process.env.AZURE_AI_API_KEY?.trim()
  const pref = payload.providerPreference ?? 'auto'
  const lang = payload.lang === 'en' ? 'en' : 'zh'
  const taskMode = payload.taskMode === 'voicelead' ? 'voicelead' : 'reharmonize'

  const order: ('gemini' | 'azure')[] =
    pref === 'azure'
      ? ['azure']
      : pref === 'gemini'
        ? ['gemini']
        : ['gemini', 'azure']

  const systemPrompt = buildSystemPrompt(lang, taskMode)
  const userPrompt = buildUserPrompt(payload)
  const errors: string[] = []

  for (const provider of order) {
    try {
      if (provider === 'gemini' && geminiKey) {
        const result = await callGemini(geminiKey, systemPrompt, userPrompt)
        res.status(200).json({
          provider: 'gemini',
          model: result.model,
          result: result.data,
        })
        return
      }
      if (provider === 'azure' && azureEndpoint && azureKey) {
        const result = await callAzureAiFoundry(
          azureEndpoint,
          azureKey,
          systemPrompt,
          userPrompt,
        )
        res.status(200).json({
          provider: 'azure-ai',
          model: result.model,
          result: result.data,
        })
        return
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err))
    }
  }

  res.status(503).json({
    fallbackRequired: true,
    error: errors.length > 0 ? errors.join(' | ') : 'NO_SERVER_KEY',
  })
}
