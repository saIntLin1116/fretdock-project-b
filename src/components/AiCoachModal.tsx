import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  Check,
  Cpu,
  KeyRound,
  Loader2,
  LogIn,
  Play,
  RotateCcw,
  Settings2,
  Sparkles,
  Volume2,
  Wand2,
  X,
} from 'lucide-react'
import type { Lang } from '../i18n'
import {
  AI_STYLE_PRESETS,
  loadAiSettings,
  requestAiReharmonize,
  saveAiSettings,
  type AiClientSettings,
  type AiProviderPreference,
  type AiReharmonizeChord,
  type AiReharmonizeResult,
  type AiTaskMode,
  type AiStyleId,
} from '../lib/aiReharmonize'
import type { Mode, RootKey, TuningId } from '../lib/musicTheory'
import {
  buildCustomVoicing,
  getCustomFretsNoteNames,
  getGuitarVoicings,
} from '../lib/voicings'
import type { ProgressionSlot } from './ProgressionBar'

interface AiCoachModalProps {
  lang: Lang
  rootKey: RootKey
  mode: Mode
  tuningId: TuningId
  slots: ProgressionSlot[]
  isSignedIn?: boolean
  isFirebaseReady?: boolean
  onRequestGoogleSignIn?: () => void
  getAuthToken?: () => Promise<string | null>
  onClose: () => void
  onAuditionChord: (symbol: string) => void
  onApplyChords: (chords: AiReharmonizeChord[], autoPlay: boolean) => void
  onRestoreSlots: (originalSlots: ProgressionSlot[], autoPlay: boolean) => void
  onLoadStarterProgression: () => void
}

interface AiCoachLastSession {
  style: AiStyleId
  taskMode: AiTaskMode
  prompt: string
  result: AiReharmonizeResult | null
  applied: boolean
  snapshotBeforeApply: ProgressionSlot[] | null
}

const AI_COACH_SESSION_KEY = 'fretcraft_ai_coach_last_session_v1'
let cachedAiCoachSession: AiCoachLastSession | null = null

function loadAiCoachSession(): AiCoachLastSession | null {
  if (cachedAiCoachSession) return cachedAiCoachSession
  try {
    const raw = window.sessionStorage.getItem(AI_COACH_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AiCoachLastSession>
    if (!parsed || typeof parsed !== 'object') return null
    cachedAiCoachSession = {
      style: (parsed.style as AiStyleId) || 'citypop',
      taskMode: parsed.taskMode === 'voicelead' ? 'voicelead' : 'reharmonize',
      prompt: typeof parsed.prompt === 'string' ? parsed.prompt : '',
      result: parsed.result ?? null,
      applied: Boolean(parsed.applied),
      snapshotBeforeApply: Array.isArray(parsed.snapshotBeforeApply)
        ? parsed.snapshotBeforeApply
        : null,
    }
    return cachedAiCoachSession
  } catch {
    return null
  }
}

function saveAiCoachSession(session: AiCoachLastSession): void {
  cachedAiCoachSession = session
  try {
    window.sessionStorage.setItem(AI_COACH_SESSION_KEY, JSON.stringify(session))
  } catch {
    // Ignore storage quota or private mode errors; in-memory cache still preserves state.
  }
}

export function AiCoachModal({
  lang,
  rootKey,
  mode,
  tuningId,
  slots,
  isSignedIn = false,
  isFirebaseReady = false,
  onRequestGoogleSignIn,
  getAuthToken,
  onClose,
  onAuditionChord,
  onApplyChords,
  onRestoreSlots,
  onLoadStarterProgression,
}: AiCoachModalProps) {
  const initialSession = useMemo(() => loadAiCoachSession(), [])
  const [style, setStyle] = useState<AiStyleId>(() => initialSession?.style ?? 'citypop')
  const [taskMode, setTaskMode] = useState<AiTaskMode>(
    () => initialSession?.taskMode ?? 'reharmonize',
  )
  const [prompt, setPrompt] = useState(() => initialSession?.prompt ?? '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AiReharmonizeResult | null>(
    () => initialSession?.result ?? null,
  )
  const [applied, setApplied] = useState(() => initialSession?.applied ?? false)
  const [snapshotBeforeApply, setSnapshotBeforeApply] = useState<ProgressionSlot[] | null>(
    () => initialSession?.snapshotBeforeApply ?? null,
  )
  const [showSettings, setShowSettings] = useState(false)
  const [settings, setSettings] = useState<AiClientSettings>(() => loadAiSettings())
  const resultPanelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    saveAiCoachSession({
      style,
      taskMode,
      prompt,
      result,
      applied,
      snapshotBeforeApply,
    })
  }, [style, taskMode, prompt, result, applied, snapshotBeforeApply])

  useEffect(() => {
    if (initialSession?.result && resultPanelRef.current) {
      resultPanelRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [initialSession])

  const zh = lang === 'zh'

  const preferFlats = ['F', 'Bb', 'Eb', 'Ab', 'Db'].includes(rootKey)

  const effectiveChords = useMemo(
    () =>
      slots.map((s) => ({
        symbol: s.symbol,
        beats: s.beats ?? 4,
        ...(s.customFrets
          ? {
              customNotes: getCustomFretsNoteNames(
                s.customFrets,
                tuningId,
                0,
                preferFlats,
              ),
            }
          : {}),
      })),
    [slots, tuningId, preferFlats],
  )

  const anchorFret = useMemo(() => {
    const first = slots[0]
    if (!first) return undefined
    if (first.customFrets) {
      const cv = buildCustomVoicing(first.customFrets, tuningId)
      return (cv.minFret + cv.maxFret) / 2
    }
    const { voicings } = getGuitarVoicings(
      first.symbol,
      first.voicingFilter ?? 'all',
      first.positionLock ?? 'free',
      tuningId,
      first.stringSetFilter ?? 'all',
    )
    if (voicings.length === 0) return undefined
    const idx = Math.max(0, (first.voicingIndex ?? 0) % voicings.length)
    const v = voicings[idx]
    if (!v) return undefined
    return (v.minFret + v.maxFret) / 2
  }, [slots, tuningId])

  const handleUpdateSettings = (patch: Partial<AiClientSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      saveAiSettings(next)
      return next
    })
  }

  const handleGenerate = async () => {
    if (effectiveChords.length === 0) return
    setLoading(true)
    setError(null)
    setApplied(false)
    try {
      const authToken = isSignedIn && getAuthToken ? await getAuthToken() : null
      const res = await requestAiReharmonize({
        chords: effectiveChords,
        rootKey,
        mode,
        tuningId,
        taskMode,
        style,
        prompt,
        lang,
        settings,
        anchorFret,
        isSignedIn,
        authToken,
      })
      setResult(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const handleApply = (autoPlay: boolean) => {
    if (!result) return
    if (!snapshotBeforeApply) {
      setSnapshotBeforeApply(slots.map((s) => ({ ...s })))
    }
    onApplyChords(result.chords, autoPlay)
    setApplied(true)
  }

  const handleRestore = (autoPlay: boolean) => {
    if (!snapshotBeforeApply) return
    onRestoreSlots(snapshotBeforeApply, autoPlay)
    setApplied(false)
  }

  const providerBadge = (res: AiReharmonizeResult) => {
    if (res.provider === 'gemini') {
      return {
        label: `Google Gemini · ${res.model}`,
        cls: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
      }
    }
    if (res.provider === 'azure-ai') {
      return {
        label: `Azure AI Foundry · ${res.model}`,
        cls: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
      }
    }
    if (res.authRequired) {
      return {
        label: zh ? '訪客離線試用模式（本地引擎）' : 'Guest Trial Mode (Local Engine)',
        cls: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
      }
    }
    return {
      label: zh ? '本地樂理備援引擎' : 'Local Harmony Engine',
      cls: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#12151e] shadow-[0_24px_80px_-20px_rgba(0,0,0,0.7)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-[#141824] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-zinc-950 shadow-lg shadow-amber-500/20">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-zinc-100 sm:text-base">
                  {zh ? 'AI 編曲教練 & 風格改編' : 'AI Harmony Coach & Reharmonizer'}
                </h2>
                <span className="rounded-full border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                  Gemini + Azure AI Foundry
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                {zh
                  ? '輸入風格或氛圍，AI 生成可演奏的代理進行並白話解析樂理'
                  : 'Reharmonize your progression with dual-LLM cloud AI + guitar theory verification'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              title={zh ? 'AI 引擎與 API 設定' : 'AI Engine & API Settings'}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                  showSettings
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:border-white/20 hover:text-white'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{zh ? '引擎設定' : 'API'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {isFirebaseReady && !isSignedIn && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
              <div className="space-y-0.5">
                <div className="font-semibold text-emerald-200">
                  {zh
                    ? '登入 Google 即可啟用 Gemini 雲端 AI 編曲教練'
                    : 'Sign in with Google to unlock Gemini Cloud AI Coach'}
                </div>
                <div className="text-[11px] text-zinc-300">
                  {zh
                    ? '未登入仍可直接點擊下方按鈕，以「訪客離線試用模式（本地樂理引擎）」立即體驗。'
                    : 'Without signing in, you can still generate results right away using Guest Trial Mode (Local Harmony Engine).'}
                </div>
              </div>
              {onRequestGoogleSignIn && (
                <button
                  type="button"
                  onClick={onRequestGoogleSignIn}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/30"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  {zh ? 'Google 登入' : 'Sign in with Google'}
                </button>
              )}
            </div>
          )}

          <div
            role="tablist"
            aria-label={zh ? 'AI 教練模式' : 'AI coach mode'}
            className="flex w-full rounded-xl border border-white/[0.08] bg-[#0b0d12] p-1 sm:w-fit"
          >
            {(
              [
                { id: 'reharmonize', zh: '風格改編', en: 'Reharmonize' },
                { id: 'voicelead', zh: 'Voice Leading 聲部導引健檢', en: 'Voice Leading' },
              ] as { id: AiTaskMode; zh: string; en: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={taskMode === tab.id}
                disabled={loading}
                onClick={() => {
                  if (tab.id === taskMode) return
                  setTaskMode(tab.id)
                  setResult(null)
                  setError(null)
                }}
                className={`min-w-0 flex-1 rounded-lg px-2 py-1.5 text-center text-xs font-semibold transition sm:flex-none sm:px-3 ${
                  taskMode === tab.id
                    ? 'bg-amber-500/20 text-amber-200'
                    : 'text-zinc-400 hover:text-zinc-200 disabled:cursor-wait disabled:opacity-50'
                }`}
              >
                {zh ? tab.zh : tab.en}
              </button>
            ))}
          </div>

          {/* Collapsible Dual-API Settings Drawer */}
          {showSettings && (
            <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0b0d12] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-200">
                  <KeyRound className="h-3.5 w-3.5" />
                  {zh ? '雙 API 引擎設定（完全免費額度）' : 'Dual-API Settings (Free Tier Supported)'}
                </span>
                <span className="text-[10px] text-zinc-500">
                  {zh ? '僅存於本機瀏覽器 localStorage' : 'Stored locally in browser'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(
                  [
                    { id: 'auto', zh: '自動雙備援', en: 'Auto Dual' },
                    { id: 'gemini', zh: 'Google Gemini', en: 'Google Gemini' },
                    { id: 'azure', zh: 'Azure AI Foundry', en: 'Azure AI Foundry' },
                    { id: 'local', zh: '本地引擎', en: 'Local Only' },
                  ] as { id: AiProviderPreference; zh: string; en: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleUpdateSettings({ providerPreference: opt.id })}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                      settings.providerPreference === opt.id
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                        : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {zh ? opt.zh : opt.en}
                  </button>
                ))}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-[11px] text-zinc-300">
                    Google Gemini API Key{' '}
                    <span className="text-zinc-500">(AI Studio · 主力免費額度)</span>
                  </span>
                  <input
                    type="password"
                    value={settings.geminiApiKey}
                    onChange={(e) =>
                      handleUpdateSettings({ geminiApiKey: e.target.value })
                    }
                    placeholder="AIza..."
                    className="w-full rounded-lg border border-white/[0.08] bg-[#12151e] px-2.5 py-1.5 font-mono text-[11px] text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/60 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-300">
                    Azure AI Foundry Endpoint{' '}
                    <span className="text-zinc-500">(選配)</span>
                  </span>
                  <input
                    type="url"
                    value={settings.azureEndpoint}
                    onChange={(e) =>
                      handleUpdateSettings({ azureEndpoint: e.target.value })
                    }
                    placeholder="https://<resource>.services.ai.azure.com/models/chat/completions"
                    className="w-full rounded-lg border border-white/[0.08] bg-[#12151e] px-2.5 py-1.5 font-mono text-[11px] text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/60 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-300">
                    Azure AI API Key{' '}
                    <span className="text-zinc-500">(選配)</span>
                  </span>
                  <input
                    type="password"
                    value={settings.azureApiKey}
                    onChange={(e) =>
                      handleUpdateSettings({ azureApiKey: e.target.value })
                    }
                    placeholder="Azure key..."
                    className="w-full rounded-lg border border-white/[0.08] bg-[#12151e] px-2.5 py-1.5 font-mono text-[11px] text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/60 focus:outline-none"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-400">
                  {zh
                    ? '選填：Vercel 後端網址（給 Edge/Chrome 側邊欄遠端呼叫，網頁版留空即可）'
                    : 'Optional: Deployed Vercel API Base URL (for Side Panel extension)'}
                </span>
                <input
                  type="url"
                  value={settings.apiBaseUrl}
                  onChange={(e) =>
                    handleUpdateSettings({ apiBaseUrl: e.target.value })
                  }
                  placeholder="https://your-fretdock.vercel.app"
                  className="w-full rounded-lg border border-white/[0.08] bg-[#12151e] px-2.5 py-1.5 font-mono text-[11px] text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/60 focus:outline-none"
                />
              </label>
            </div>
          )}

          {/* Current Progression Strip */}
          <div className="rounded-xl border border-white/[0.08] bg-[#141824] p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-300">
                {zh ? '目前草稿條進行' : 'Current Progression'}{' '}
                <span className="ml-1 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                  {rootKey} {mode}
                </span>
              </span>
              {slots.length === 0 && (
                <button
                  type="button"
                  onClick={onLoadStarterProgression}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/25"
                >
                  <Wand2 className="h-3 w-3" />
                  {zh ? '一鍵載入 I-vi-IV-V 範例' : 'Load I-vi-IV-V Starter'}
                </button>
              )}
            </div>

            {slots.length === 0 ? (
              <p className="text-xs text-zinc-500">
                {zh
                  ? '草稿條目前是空的，請先載入範例或加入 2–8 個和弦，再讓 AI 幫你風格改編。'
                  : 'Your progression bar is empty. Load a starter or add chords first.'}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {slots.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onAuditionChord(s.symbol)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0b0d12] px-2.5 py-1 font-mono text-xs font-semibold text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-200"
                    title={zh ? '點擊試聽' : 'Click to audition'}
                  >
                    {s.symbol}
                    <span className="text-[10px] font-normal text-zinc-500">
                      {s.beats ?? 4}b
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Style Presets */}
          {taskMode === 'reharmonize' && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-zinc-300">
                {zh ? '1. 選擇目標改編風格' : '1. Choose Target Style'}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {AI_STYLE_PRESETS.map((preset) => {
                  const active = style === preset.id
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setStyle(preset.id)}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        active
                          ? 'border-amber-400/70 bg-amber-500/15'
                          : 'border-white/[0.08] bg-[#141824] hover:border-white/20'
                      }`}
                    >
                      <div
                        className={`text-xs font-bold ${
                          active ? 'text-amber-200' : 'text-zinc-200'
                        }`}
                      >
                        {zh ? preset.labelZh : preset.labelEn}
                      </div>
                      <div className="mt-0.5 text-[10px] leading-snug text-zinc-400">
                        {zh ? preset.descZh : preset.descEn}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Custom Natural Language Prompt */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-zinc-300">
              {taskMode === 'voicelead'
                  ? zh
                    ? '補充聲部導引檢查方向（選填）'
                    : 'Voice-leading focus (optional)'
                  : zh
                    ? '補充你的氛圍或編曲想法（選填）'
                    : 'Extra mood or arrangement request (optional)'}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !loading && slots.length > 0) {
                    void handleGenerate()
                  }
                }}
                placeholder={
                  taskMode === 'voicelead'
                    ? zh
                      ? '例：檢查相鄰和弦把位移動與共同音...'
                      : 'e.g., Check position shifts and shared tones...'
                    : zh
                      ? '例：想要副歌前更有推進感、多一點爵士延伸音或憂鬱收尾...'
                      : 'e.g., Add more pre-chorus lift, dreamy extensions, or a bittersweet ending...'
                }
                className="flex-1 rounded-xl border border-white/[0.08] bg-[#141824] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/60 focus:outline-none"
              />
              <button
                type="button"
                disabled={loading || slots.length === 0}
                onClick={() => void handleGenerate()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 shadow-lg shadow-black/30 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {loading
                  ? zh
                    ? 'AI 思考中...'
                    : 'Thinking...'
                  : taskMode === 'voicelead'
                    ? zh
                      ? '開始聲部導引健檢'
                      : 'Check Voice Leading'
                    : zh
                      ? 'AI 改編解析'
                      : 'Reharmonize'}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* AI Result Panel */}
          {result && (
            <div
              ref={resultPanelRef}
              className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0b0d12] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">{result.title}</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-300">
                    {result.summary}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${providerBadge(result).cls}`}
                >
                  <Cpu className="h-3 w-3" />
                  {providerBadge(result).label}
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl border border-white/[0.08] bg-[#12151e] px-3 py-2">
                  <p className="text-[10px] font-semibold text-amber-300">
                    {zh ? '聲部導引總結' : 'Voice Leading Summary'}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                    {result.voiceLeadingSummary}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#12151e] px-3 py-2">
                  <p className="text-[10px] font-semibold text-amber-300">
                    {zh ? '即興音階建議' : 'Solo Scale Suggestion'}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                    {result.soloScaleSuggestion}
                  </p>
                </div>
              </div>

              {result.fallbackNote && (
                <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-200/90">
                  {result.fallbackNote}
                </div>
              )}
              {result.diagnosticDetail && (
                <details className="rounded-lg border border-white/[0.08] bg-[#12151e] px-2.5 py-1.5 text-[11px] text-zinc-400">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-zinc-300 hover:text-amber-200">
                    {zh ? '查看診斷詳情' : 'Show diagnostic details'}
                    <ChevronDown className="h-3.5 w-3.5" />
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap leading-relaxed">
                    {result.diagnosticDetail}
                  </p>
                </details>
              )}

              {/* Per-chord Breakdown Cards */}
              <div className="grid gap-2 sm:grid-cols-2">
                {result.chords.map((c, idx) => (
                  <button
                    key={`${c.symbol}-${idx}`}
                    type="button"
                    onClick={() => onAuditionChord(c.symbol)}
                    className="group flex items-start gap-2.5 rounded-xl border border-white/[0.08] bg-[#141824] p-2.5 text-left transition hover:border-amber-400/50 hover:bg-[#141824]"
                  >
                    <div className="flex h-8 min-w-[58px] shrink-0 flex-col items-center justify-center rounded-lg border border-amber-400/30 bg-amber-500/10 px-1.5">
                      <span className="font-mono text-xs font-bold text-amber-100">
                        {c.symbol}
                      </span>
                      <span className="text-[9px] text-amber-200/80">
                        {c.beats}b
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                          Bar {idx + 1}
                        </span>
                        <Volume2 className="h-3 w-3 text-zinc-500 transition group-hover:text-amber-300" />
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-zinc-300">
                        {c.reason}
                      </p>
                      {(c.fretLabel || c.voicingTypeLabel) && (
                        <p className="mt-1 text-[10px] font-medium text-amber-200">
                          {[c.fretLabel, c.voicingTypeLabel].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {c.voiceLeadNote && (
                        <p className="mt-1 text-[10px] leading-snug text-zinc-400">
                          {c.voiceLeadNote}
                        </p>
                      )}
                      {Boolean(c.commonTones?.length) && (
                        <p className="mt-1 text-[10px] text-zinc-400">
                          {zh ? '共同音' : 'Common tones'}: {c.commonTones?.join(', ')}
                        </p>
                      )}
                      {Boolean(c.halfStepMoves?.length) && (
                        <p className="mt-0.5 text-[10px] text-zinc-400">
                          {zh ? '半音移動' : 'Half-step moves'}: {c.halfStepMoves?.join(', ')}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>

              {/* Practice Tip */}
              <div className="rounded-xl border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
                <span className="font-bold">
                  {zh ? '🎸 吉他練習建議：' : '🎸 Practice Tip: '}
                </span>
                {result.practiceTip}
              </div>

              {/* Action Row: Apply / Play / A-B Restore */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {snapshotBeforeApply && (
                  <button
                    type="button"
                    onClick={() => handleRestore(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {zh ? '還原原版並播放 (A/B 對比)' : 'Restore Original & Play (A/B)'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleApply(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
                >
                  {applied ? (
                    <Check className="h-3.5 w-3.5 text-amber-300" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  {applied
                    ? zh
                      ? '已套用至草稿條'
                      : 'Applied to Bar'
                    : zh
                      ? '僅套用至草稿條'
                      : 'Apply to Bar'}
                </button>

                <button
                  type="button"
                  onClick={() => handleApply(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-zinc-950 shadow-lg shadow-black/30 transition hover:bg-amber-400"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {zh ? '套用並立即播放試聽' : 'Apply & Play Now'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
