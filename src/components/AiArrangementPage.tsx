import { useState } from 'react'
import {
  AlertCircle,
  AudioLines,
  Check,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Download,
  Guitar,
  Music2,
  Pause,
  Play,
  Printer,
  Sparkles,
} from 'lucide-react'
import { AI_STYLE_PRESETS, requestAiArrangement, loadAiSettings, type AiArrangementMood, type AiArrangementResult, type AiStyleId } from '../lib/aiReharmonize'
import { ROOT_KEYS, type Mode, type RootKey, type TuningId } from '../lib/musicTheory'
import { getGuitarVoicings, type GuitarVoicing } from '../lib/voicings'
import type { Lang } from '../i18n'

interface AiArrangementPageProps {
  lang: Lang
  tuningId: TuningId
  isSignedIn: boolean
  isFirebaseReady: boolean
  isPreviewing: boolean
  getAuthToken: () => Promise<string | null>
  onRequestGoogleSignIn: () => void
  onApplyArrangement: (arrangement: AiArrangementResult) => void
  onPreviewArrangement: (arrangement: AiArrangementResult | null) => void
  onOpenPracticeSheet: (arrangement: AiArrangementResult) => void
  onExportMidi: (arrangement: AiArrangementResult) => void
}

type MoodId = AiArrangementMood
type ArrangementSectionId = 'A' | 'B'

const STYLE_FEEL: Record<AiStyleId, { zh: string; en: string }> = {
  citypop: { zh: '明亮、柔和，帶一點復古夜色', en: 'Bright, smooth, and a little retro' },
  neosoul: { zh: '慵懶、厚實，適合慢慢搖擺', en: 'Warm, relaxed, and richly layered' },
  jazz: { zh: '輕快轉折，像小酒館的即興演奏', en: 'Playful turns with a small-club feel' },
  jpop: { zh: '清晰有力，副歌自然往上走', en: 'Clear, energetic, with a rising chorus' },
  emotional: { zh: '溫柔鋪陳，像電影片尾的情緒', en: 'Gentle and cinematic, like an end scene' },
}

const STYLE_NAME: Record<AiStyleId, { zh: string; en: string }> = {
  citypop: { zh: 'City Pop 都會感', en: 'City Pop' },
  neosoul: { zh: '慵懶 R&B', en: 'Relaxed R&B' },
  jazz: { zh: '爵士小酒館', en: 'Jazz lounge' },
  jpop: { zh: '日系動漫感', en: 'Anime pop' },
  emotional: { zh: '電影抒情', en: 'Cinematic ballad' },
}

const MOODS: { id: MoodId; zh: string; en: string }[] = [
  { id: 'warm', zh: '溫暖', en: 'Warm' },
  { id: 'dreamy', zh: '夢幻', en: 'Dreamy' },
  { id: 'bold', zh: '有力量', en: 'Bold' },
  { id: 'nostalgic', zh: '懷舊', en: 'Nostalgic' },
]

const LOCAL_MOOD_REASONS: Record<MoodId, {
  verse: { zh: string; en: string }
  chorus: { zh: string; en: string }
}> = {
  warm: {
    verse: { zh: '主歌用安定、柔和的和弦開始，讓聽感保持溫暖。', en: 'The verse starts with settled, gentle chords to keep the sound warm.' },
    chorus: { zh: '副歌延續柔和的和弦流動，讓情緒溫暖地收束。', en: 'The chorus keeps the chords gentle and lets the warm feeling settle.' },
  },
  dreamy: {
    verse: { zh: '主歌加入柔和的轉折，讓和弦聽起來更夢幻。', en: 'The verse uses gentle turns to give the chords a dreamy feel.' },
    chorus: { zh: '副歌保留輕柔的和弦流動，營造漂浮感。', en: 'The chorus keeps a soft chord flow that feels almost weightless.' },
  },
  bold: {
    verse: { zh: '主歌較早推向有力量的和弦，讓人期待副歌。', en: 'The verse moves toward stronger chords early, building toward the chorus.' },
    chorus: { zh: '副歌反覆推向有力的和弦，讓段落更有推進感。', en: 'The chorus returns to stronger chords to give the section more drive.' },
  },
  nostalgic: {
    verse: { zh: '主歌用熟悉的流行和弦，帶出懷舊感。', en: 'The verse uses familiar pop chords to create a nostalgic feeling.' },
    chorus: { zh: '副歌延續熟悉的和弦走向，帶出復古流行感。', en: 'The chorus keeps a familiar pop progression with a retro feel.' },
  },
}

function MiniChordDiagram({ symbol, voicing, lang }: { symbol: string; voicing?: GuitarVoicing; lang: Lang }) {
  if (!voicing) {
    return <div className="grid h-[118px] place-items-center text-xs text-zinc-400">{lang === 'zh' ? '暫無指型圖' : 'No fingering available'}</div>
  }
  const left = 22
  const top = 24
  const width = 120
  const height = 76
  const baseFret = voicing.minFret > 0 ? voicing.minFret : 1
  const x = (index: number) => left + (width * index) / 5
  const y = (index: number) => top + (height * index) / 4
  const fretY = (fret: number) => top + ((fret - baseFret + 0.5) / 4) * height
  return (
    <svg viewBox="0 0 174 122" className="h-[118px] w-full max-w-[190px]" role="img" aria-label={`${symbol} ${lang === 'zh' ? '和弦指型' : 'chord fingering'}`}>
      {Array.from({ length: 6 }, (_, index) => <line key={`s${index}`} x1={x(index)} y1={top} x2={x(index)} y2={top + height} stroke="#535968" strokeWidth="1" />)}
      {Array.from({ length: 5 }, (_, index) => <line key={`f${index}`} x1={left} y1={y(index)} x2={left + width} y2={y(index)} stroke={index === 0 && baseFret === 1 ? '#9ca3af' : '#363b46'} strokeWidth={index === 0 && baseFret === 1 ? '2.5' : '1'} />)}
      {voicing.frets.map((fret, index) => {
        const cx = x(index)
        if (fret === null) return <text key={`m${index}`} x={cx} y="15" fill="#8b91a0" fontSize="10" textAnchor="middle">×</text>
        if (fret === 0) return <circle key={`m${index}`} cx={cx} cy="12" r="3.5" fill="none" stroke="#cbd0db" strokeWidth="1.4" />
        if (fret < baseFret || fret >= baseFret + 4) return null
        return <circle key={`m${index}`} cx={cx} cy={fretY(fret)} r="5" fill="#f5b941" />
      })}
      {baseFret > 1 && <text x="159" y={top + 8} fill="#8990a0" fontSize="9">{baseFret}fr</text>}
      <text x="87" y="116" fill="#737b8b" fontSize="9" textAnchor="middle">6　5　4　3　2　1</text>
    </svg>
  )
}

export function AiArrangementPage({
  lang,
  tuningId,
  isSignedIn,
  isFirebaseReady,
  isPreviewing,
  getAuthToken,
  onRequestGoogleSignIn,
  onApplyArrangement,
  onPreviewArrangement,
  onOpenPracticeSheet,
  onExportMidi,
}: AiArrangementPageProps) {
  const zh = lang === 'zh'
  const [prompt, setPrompt] = useState('')
  const [style, setStyle] = useState<AiStyleId>('citypop')
  const [mood, setMood] = useState<MoodId>('nostalgic')
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [keyChoice, setKeyChoice] = useState<RootKey | 'auto'>('auto')
  const [modeChoice, setModeChoice] = useState<Mode | 'auto'>('auto')
  const [bpmChoice, setBpmChoice] = useState('')
  const [timeSignature, setTimeSignature] = useState<'4/4' | '3/4' | '6/8'>('4/4')
  const [currentResult, setCurrentResult] = useState<AiArrangementResult | null>(null)
  const [currentResultStyle, setCurrentResultStyle] = useState<AiStyleId>('citypop')
  const [currentResultMood, setCurrentResultMood] = useState<MoodId>('nostalgic')
  const [previousResult, setPreviousResult] = useState<AiArrangementResult | null>(null)
  const [previousResultStyle, setPreviousResultStyle] = useState<AiStyleId | null>(null)
  const [previousResultMood, setPreviousResultMood] = useState<MoodId | null>(null)
  const [selectedChord, setSelectedChord] = useState<{ section: ArrangementSectionId; index: number }>({ section: 'A', index: 0 })
  const [previewVersion, setPreviewVersion] = useState<'current' | 'previous'>('current')
  const [isLoading, setIsLoading] = useState(false)
  const [localVariation, setLocalVariation] = useState(0)
  const [error, setError] = useState('')

  const t = {
    pageTitle: zh ? '從一句靈感，做出可以練的吉他編曲' : 'Turn one idea into a guitar arrangement you can play',
    pageIntro: zh ? '不用先懂和弦。描述一種感覺，就能得到主歌和副歌各 4 個和弦，逐格試聽再決定怎麼改。' : 'No chord knowledge needed. Describe a feeling to get four chords for the verse and four for the chorus. Play each one, then decide what to change.',
    yourIdea: zh ? '你的靈感' : 'Your idea',
    ideaHelp: zh ? '描述場景、速度感或情緒；越像平常說話越好。' : 'Describe a scene, energy, or mood in everyday language.',
    guestIdeaHelp: zh ? '雲端 AI 會參考這句描述；本機曲風與情緒示範不會讀取文字。' : 'Cloud AI uses this idea; the local style and mood example does not read the text.',
    promptPlaceholder: zh ? '例：夏夜、輕快、有點復古，副歌比主歌更有力量。' : 'Example: A breezy summer night, a little retro, with a stronger chorus.',
    styleLabel: zh ? '想要的音樂感覺' : 'Choose a sound',
    moodLabel: zh ? '情緒方向' : 'Mood',
    advanced: zh ? '更多設定' : 'More settings',
    key: zh ? '調性' : 'Key',
    autoKey: zh ? '由 AI 選擇' : 'Let AI choose',
    mode: zh ? '大小調' : 'Mode',
    tempo: zh ? '速度（每分鐘拍數）' : 'Tempo (BPM)',
    tempoSummary: (bpm: number) => zh ? `${bpm} 拍／分鐘` : `${bpm} BPM`,
    tempoAuto: zh ? '自動' : 'Auto',
    time: zh ? '拍號' : 'Time signature',
    generate: zh ? '生成我的編曲' : 'Create my arrangement',
    generating: zh ? '正在整理編曲…' : 'Putting your arrangement together…',
    guestGenerate: zh ? '產生 8 小節範例' : 'Create an 8-bar example',
    guestRegenerate: zh ? '再產生一版範例' : 'Create another example',
    draftLabel: zh ? '主歌＋副歌編曲草稿 · 8 個和弦' : 'Verse + chorus draft · 8 chords',
    verse: zh ? '主歌' : 'Verse',
    chorus: zh ? '副歌' : 'Chorus',
    fourBars: zh ? '4 個和弦' : '4 chords',
    chooseChord: zh ? '選一格和弦，看看指型與原因' : 'Select a chord to see its shape and why it fits',
    play: zh ? '播放編曲' : 'Play arrangement',
    stop: zh ? '停止試聽' : 'Stop preview',
    previousVersion: zh ? '上一版' : 'Previous version',
    currentVersion: zh ? '目前版本' : 'Current version',
    changedBar: zh ? '有變動' : 'Changed',
    comparisonSame: zh ? '與上一版相比，8 個和弦都一樣。' : 'All 8 chords match the previous version.',
    comparisonChanged: (count: number) => zh
      ? `與上一版相比，8 個和弦中有 ${count} 個改變。`
      : `${count} of 8 chords changed from the previous version.`,
    revise: zh ? '再生成一版' : 'Create another version',
    apply: zh ? '帶到編曲工作室' : 'Open in Chord Studio',
    sheet: zh ? '練習譜／PDF' : 'Practice sheet / PDF',
    midi: zh ? '下載 MIDI' : 'Download MIDI',
    details: zh ? '為什麼這樣接和弦' : 'Why these chords connect',
    why: zh ? '這格聽起來如何' : 'How this chord sounds',
    emptyTitle: zh ? '編曲會出現在這裡' : 'Your arrangement will appear here',
    emptyBody: zh ? '生成後會有主歌和副歌各 4 個和弦。可逐格試聽、查看吉他按法，也能列印帶去練習。' : 'Create four chords for the verse and four for the chorus. Play the draft, see how to fret each chord, or print a practice sheet.',
    emptyStepOne: zh ? '描述想要的感覺' : 'Describe a feeling',
    emptyStepTwo: zh ? '選擇曲風' : 'Choose a style',
    emptyStepThree: zh ? '聽聽你的 8 小節草稿' : 'Listen to your 8-bar draft',
    titleFallback: zh ? '我的吉他編曲' : 'My guitar arrangement',
    keySuffix: zh ? '調' : '',
    signedOut: zh ? '訪客示範不會分析文字；登入 Google 後，AI 才會依照你的靈感編曲。' : 'Guest examples do not read your idea. Sign in with Google for an AI arrangement based on it.',
    signIn: zh ? '登入 Google' : 'Sign in with Google',
    localBadge: zh ? '本機範例' : 'Local example',
    cloudBadge: zh ? 'AI 編曲' : 'AI arrangement',
    localTitle: zh ? '本機和弦範例' : 'Local chord example',
    localSummary: zh ? '用熟悉的和弦鋪陳主歌，再讓副歌的情緒自然往上走。' : 'A familiar verse opens the arrangement before the chorus lifts the mood.',
    localExplanation: zh ? '這是依所選曲風和情緒組合的示範進行，沒有解讀你的文字描述。' : 'This example follows the selected style and mood; it does not interpret your written idea.',
    localVerseReason: (mood: MoodId) => LOCAL_MOOD_REASONS[mood].verse[zh ? 'zh' : 'en'],
    localChorusReason: (mood: MoodId) => LOCAL_MOOD_REASONS[mood].chorus[zh ? 'zh' : 'en'],
    generationError: zh ? '這次沒有成功產生編曲。請稍後重試；你的描述與上一版都還在。' : 'The arrangement could not be created. Try again; your idea and previous version are still here.',
    characterCount: zh ? '字' : 'chars',
    musicalDetails: zh ? '和聲與練習提示' : 'Harmony and practice notes',
    voiceLead: zh ? '和弦連接提示' : 'Chord connection note',
    commonTones: zh ? '與上一格相同的音' : 'Notes shared with the chord before',
    commonTonesHelp: zh ? '相鄰兩個和弦留住一些相同的音，聽起來會更連貫。' : 'Keeping some notes between neighboring chords makes the change feel more connected.',
    halfSteps: zh ? '附近音的移動' : 'Small note moves',
    halfStepsHelp: zh ? '列出的音彼此很接近，移動距離短，和弦接起來更順。' : 'These notes are close together, so the chord change moves smoothly.',
    detailLabelSeparator: zh ? '：' : ':',
    noteListSeparator: zh ? '、' : ', ',
    difficulty: zh ? '把位' : 'Fret position',
    noChordSelected: zh ? '點一下和弦小節，這裡會顯示指型。' : 'Select a chord bar to see its guitar shape here.',
    openingHarmonyDetail: zh ? '這是主歌的第一個和弦，先建立整段的和聲基礎；前面沒有和弦可比較。' : 'This is the first verse chord. It sets the section’s harmonic foundation, so there is no earlier chord to compare.',
    missingHarmonyDetail: zh ? '這格沒有額外的和弦連接資料；上方的聽感說明仍適用。' : 'There are no extra chord-connection notes for this chord. The listening note above still applies.',
  }

  const aiSettings = loadAiSettings()
  const hasGeminiCredential = aiSettings.providerPreference !== 'azure' && Boolean(aiSettings.geminiApiKey.trim())
  const hasAzureCredential = aiSettings.providerPreference !== 'gemini' && Boolean(aiSettings.azureEndpoint.trim() && aiSettings.azureApiKey.trim())
  const hasCustomApi = Boolean(aiSettings.apiBaseUrl.trim())
  const canUseAi = aiSettings.providerPreference !== 'local' && (
    (isSignedIn && isFirebaseReady) || hasGeminiCredential || hasAzureCredential || hasCustomApi
  )
  const guestPreviewOnly = !canUseAi
  const activeResult = previewVersion === 'previous' && previousResult ? previousResult : currentResult
  const activeResultStyle = previewVersion === 'previous' && previousResult
    ? previousResultStyle ?? currentResultStyle
    : currentResultStyle
  const activeResultMood = previewVersion === 'previous' && previousResult
    ? previousResultMood ?? currentResultMood
    : currentResultMood
  const activeStyleName = STYLE_NAME[activeResultStyle]
  const activeMoodName = MOODS.find((item) => item.id === activeResultMood)?.[zh ? 'zh' : 'en'] ?? ''
  const generateButtonLabel = isLoading
    ? t.generating
    : guestPreviewOnly
      ? currentResult ? t.guestRegenerate : t.guestGenerate
      : currentResult ? t.revise : t.generate
  const resultTitle = (result: AiArrangementResult | null) =>
    result?.provider === 'local-engine' ? t.localTitle : result?.title ?? t.titleFallback
  const chordList = selectedChord.section === 'A' ? activeResult?.sectionA : activeResult?.sectionB
  const chord = chordList?.[selectedChord.index]
  const changedChordCount = previousResult && currentResult
    ? [
        ...previousResult.sectionA.map((item, index) => item.symbol !== currentResult.sectionA[index]?.symbol),
        ...previousResult.sectionB.map((item, index) => item.symbol !== currentResult.sectionB[index]?.symbol),
      ].filter(Boolean).length
    : 0
  const voicing = chord
    ? (() => {
        const { voicings } = getGuitarVoicings(chord.symbol, 'all', 'free', tuningId)
        return voicings[chord.recommendedVoicingIndex ?? 0] ?? voicings[0]
      })()
    : undefined
  const hasHarmonyDetails = Boolean(
    chord && (
      chord.voiceLeadNote ||
      (chord.commonTones?.length ?? 0) > 0 ||
      (chord.halfStepMoves?.length ?? 0) > 0
    ),
  )

  const handleGenerate = async () => {
    if (isLoading) return
    const cleanPrompt = prompt.trim()
    if (!cleanPrompt && !guestPreviewOnly) {
      setError(zh ? '先寫下一句靈感，再生成編曲。' : 'Add an idea before creating an arrangement.')
      return
    }
    const bpm = bpmChoice.trim() ? Number(bpmChoice) : undefined
    if (bpm !== undefined && (!Number.isInteger(bpm) || bpm < 40 || bpm > 240)) {
      setError(zh ? '速度請輸入 40 到 240 之間的整數。' : 'Enter a whole-number tempo from 40 to 240 BPM.')
      return
    }
    setIsLoading(true)
    setError('')
    onPreviewArrangement(null)
    try {
      const requestPrompt = cleanPrompt.slice(0, 500)
      let authToken: string | null = null
      if (isSignedIn) {
        try {
          authToken = await getAuthToken()
        } catch {
          authToken = null
        }
      }
      const result = await requestAiArrangement({
        prompt: requestPrompt,
        style,
        mood,
        localVariation,
        ...(keyChoice !== 'auto' ? { rootKey: keyChoice } : {}),
        ...(modeChoice !== 'auto' ? { mode: modeChoice } : {}),
        ...(bpm !== undefined ? { bpm } : {}),
        timeSignature,
        tuningId,
        lang,
        settings: aiSettings,
        isSignedIn,
        authToken,
      })
      setPreviousResult(currentResult)
      setPreviousResultStyle(currentResult ? currentResultStyle : null)
      setPreviousResultMood(currentResult ? currentResultMood : null)
      setCurrentResult(result)
      setCurrentResultStyle(style)
      setCurrentResultMood(mood)
      setPreviewVersion('current')
      setSelectedChord({ section: 'A', index: 0 })
      setLocalVariation((variation) => variation + 1)
    } catch {
      setError(t.generationError)
    } finally {
      setIsLoading(false)
    }
  }

  const playVersion = (version: 'current' | 'previous') => {
    const target = version === 'previous' ? previousResult : currentResult
    if (!target) return
    setPreviewVersion(version)
    onPreviewArrangement(target)
  }

  const stopPreview = () => {
    onPreviewArrangement(null)
  }

  const selectPreviewVersion = (version: 'current' | 'previous') => {
    if (isPreviewing) onPreviewArrangement(null)
    setPreviewVersion(version)
  }

  const previewControl = isPreviewing ? (
    <button type="button" onClick={stopPreview} className="hidden min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-teal-300/30 bg-teal-300/[0.08] px-3 text-sm font-semibold text-teal-100 hover:bg-teal-300/[0.13] xl:inline-flex">
      <Pause className="h-4 w-4" />{t.stop}
    </button>
  ) : (
    <button type="button" onClick={() => playVersion(previewVersion)} className="hidden min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-teal-300 px-3 text-sm font-bold text-[#09201d] hover:bg-teal-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-200 xl:inline-flex">
      <Play className="h-4 w-4 fill-current" />{t.play}
    </button>
  )

  const sectionView = (section: ArrangementSectionId, chords: AiArrangementResult['sectionA']) => (
    <section aria-label={section === 'A' ? t.verse : t.chorus} className="min-w-0">
      <div className="mb-2 flex items-center justify-between border-b border-white/[0.08] pb-2">
        <h3 className="font-semibold text-zinc-100">{section === 'A' ? t.verse : t.chorus}</h3>
        <span className="text-xs text-zinc-400">{t.fourBars}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {chords.map((item, index) => {
          const selected = selectedChord.section === section && selectedChord.index === index
          const comparisonChords = previewVersion === 'previous'
            ? section === 'A' ? currentResult?.sectionA : currentResult?.sectionB
            : section === 'A' ? previousResult?.sectionA : previousResult?.sectionB
          const changed = Boolean(previousResult && comparisonChords?.[index] && comparisonChords[index].symbol !== item.symbol)
          return (
            <button
              key={`${section}-${index}-${item.symbol}`}
              type="button"
              onClick={() => setSelectedChord({ section, index })}
              aria-pressed={selected}
              aria-label={`${section === 'A' ? t.verse : t.chorus}, ${zh ? `第 ${index + 1} 個和弦` : `chord ${index + 1}`}: ${item.symbol}${changed ? `, ${t.changedBar}` : ''}`}
              className={`group min-h-[78px] rounded-lg border px-2.5 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${selected ? 'border-amber-300/70 bg-amber-400/[0.12]' : 'border-white/[0.08] bg-[#0f1219] hover:border-white/20 hover:bg-white/[0.04]'}`}
            >
              <span className="flex items-center justify-between gap-1 text-[10px] text-zinc-400"><span>{zh ? `和弦 ${index + 1}` : `Chord ${index + 1}`}</span>{changed && <span className="rounded bg-amber-300/[0.1] px-1 py-0.5 text-[9px] text-amber-200">{t.changedBar}</span>}</span>
              <span className={`mt-1 block truncate text-lg font-semibold tracking-tight ${selected ? 'text-amber-200' : 'text-zinc-100'}`}>{item.symbol}</span>
            </button>
          )
        })}
      </div>
    </section>
  )

  return (
    <div className={`ai-arrangement-workspace mx-auto max-w-[1200px] ${currentResult ? 'pb-28 xl:pb-10' : 'pb-10'} pt-4`}>
      <header className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-3xl">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-amber-400/20 bg-amber-400/[0.07] px-3 py-1 text-xs font-medium text-amber-200">
            <Sparkles className="h-3.5 w-3.5" />
            {zh ? '從想法開始' : 'Start with an idea'}
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{t.pageTitle}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400 sm:text-base">{t.pageIntro}</p>
        </div>
        {guestPreviewOnly && !currentResult && (
          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={isLoading}
            className="inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 text-sm font-bold text-[#201707] transition hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#11141c] disabled:cursor-wait disabled:opacity-70 xl:w-auto"
          >
            {isLoading ? <AudioLines className="h-4 w-4 animate-pulse" /> : <Sparkles className="h-4 w-4" />}
            {generateButtonLabel}
          </button>
        )}
      </header>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(290px,0.78fr)_minmax(0,1.22fr)]">
        <section className={`rounded-xl border border-white/[0.09] bg-[#11141c] p-4 shadow-[0_12px_40px_-28px_rgba(0,0,0,0.9)] sm:p-5 ${currentResult ? 'order-2 xl:order-1' : 'order-1'}`}>
          <div className="mb-4 flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-amber-400/[0.12] text-amber-200"><Music2 className="h-4 w-4" /></div>
            <div>
              <h3 className="font-semibold text-zinc-100">{t.yourIdea}</h3>
              <p className="text-xs text-zinc-400">{guestPreviewOnly ? t.guestIdeaHelp : t.ideaHelp}</p>
            </div>
          </div>

          <label className="sr-only" htmlFor="arrangement-prompt">{t.yourIdea}</label>
          <textarea
            id="arrangement-prompt"
            value={prompt}
            maxLength={500}
            rows={4}
            placeholder={t.promptPlaceholder}
            onChange={(event) => setPrompt(event.target.value)}
            className="w-full resize-y rounded-lg border border-white/[0.11] bg-[#0b0d12] px-3.5 py-3 text-sm leading-6 text-zinc-100 placeholder:text-zinc-400 focus:border-amber-400/60 focus:outline-none focus:ring-2 focus:ring-amber-400/10"
          />
          <div className="mt-1 flex justify-end text-[11px] text-zinc-400">{prompt.length}/500 {t.characterCount}</div>

          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-semibold text-zinc-200">{t.styleLabel}</legend>
            <div className="space-y-1.5">
              {AI_STYLE_PRESETS.map((preset) => {
                const selected = style === preset.id
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setStyle(preset.id)}
                    aria-pressed={selected}
                    className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${selected ? 'border-amber-400/60 bg-amber-400/[0.08]' : 'border-white/[0.07] bg-[#0e1117] hover:border-white/15'}`}
                  >
                    <span className="min-w-0">
                      <span className={`block text-sm font-medium ${selected ? 'text-amber-100' : 'text-zinc-200'}`}>{STYLE_NAME[preset.id][zh ? 'zh' : 'en']}</span>
                      <span className="block truncate text-xs text-zinc-400">{STYLE_FEEL[preset.id][zh ? 'zh' : 'en']}</span>
                    </span>
                    {selected && <Check className="h-4 w-4 shrink-0 text-amber-300" />}
                  </button>
                )
              })}
            </div>
          </fieldset>

          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-semibold text-zinc-200">{t.moodLabel}</legend>
            <div className="flex flex-wrap gap-2">
              {MOODS.map((item) => (
                <button key={item.id} type="button" onClick={() => setMood(item.id)} aria-pressed={mood === item.id} className={`min-h-11 rounded-full border px-3.5 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${mood === item.id ? 'border-teal-300/45 bg-teal-300/[0.09] text-teal-100' : 'border-white/[0.09] text-zinc-400 hover:border-white/20 hover:text-zinc-200'}`}>
                  {zh ? item.zh : item.en}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="mt-5 border-t border-white/[0.07] pt-4">
            <button type="button" onClick={() => setAdvancedOpen((open) => !open)} aria-expanded={advancedOpen} className="flex min-h-11 w-full items-center justify-between rounded-md py-1 text-sm text-zinc-400 transition hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300">
              <span>{t.advanced}</span>{advancedOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {advancedOpen && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="text-xs text-zinc-400">{t.key}
                  <select value={keyChoice} onChange={(event) => setKeyChoice(event.target.value as RootKey | 'auto')} className="mt-1.5 h-10 w-full rounded-md border border-white/[0.1] bg-[#0b0d12] px-2 text-sm text-zinc-200 focus:border-amber-400/60 focus:outline-none">
                    <option value="auto">{t.autoKey}</option>{ROOT_KEYS.map((root) => <option key={root} value={root}>{root}{t.keySuffix}</option>)}
                  </select>
                </label>
                <label className="text-xs text-zinc-400">{t.mode}
                  <select value={modeChoice} onChange={(event) => setModeChoice(event.target.value as Mode | 'auto')} className="mt-1.5 h-10 w-full rounded-md border border-white/[0.1] bg-[#0b0d12] px-2 text-sm text-zinc-200 focus:border-amber-400/60 focus:outline-none">
                    <option value="auto">{t.autoKey}</option><option value="major">{zh ? '大調' : 'Major'}</option><option value="minor">{zh ? '小調' : 'Minor'}</option><option value="harmonicMinor">{zh ? '和聲小調' : 'Harmonic minor'}</option>
                  </select>
                </label>
                <label className="text-xs text-zinc-400">{t.tempo}
                  <input value={bpmChoice} onChange={(event) => setBpmChoice(event.target.value)} type="number" min={40} max={240} placeholder={t.tempoAuto} className="mt-1.5 h-10 w-full rounded-md border border-white/[0.1] bg-[#0b0d12] px-2 text-sm text-zinc-200 placeholder:text-zinc-500 focus:border-amber-400/60 focus:outline-none" />
                </label>
                <label className="text-xs text-zinc-400">{t.time}
                  <select value={timeSignature} onChange={(event) => setTimeSignature(event.target.value as '4/4' | '3/4' | '6/8')} className="mt-1.5 h-10 w-full rounded-md border border-white/[0.1] bg-[#0b0d12] px-2 text-sm text-zinc-200 focus:border-amber-400/60 focus:outline-none">
                    <option value="4/4">4/4</option><option value="3/4">3/4</option><option value="6/8">6/8</option>
                  </select>
                </label>
              </div>
            )}
          </div>

          {error && !currentResult && (
            <div role="alert" className="mt-4 flex gap-2 rounded-lg border border-rose-400/25 bg-rose-400/[0.06] p-3 text-sm text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span>
            </div>
          )}

          {!currentResult && (
            <button type="button" onClick={() => void handleGenerate()} disabled={isLoading} className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 text-sm font-bold text-[#201707] transition hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#11141c] disabled:cursor-wait disabled:opacity-70">
              {isLoading ? <AudioLines className="h-4 w-4 animate-pulse" /> : <Sparkles className="h-4 w-4" />}
              {generateButtonLabel}
            </button>
          )}
          {guestPreviewOnly && isFirebaseReady && !isSignedIn && aiSettings.providerPreference !== 'local' && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
              <span>{t.signedOut}</span><button type="button" onClick={onRequestGoogleSignIn} className="rounded px-1 py-1 font-medium text-amber-200 underline decoration-amber-200/40 underline-offset-4 hover:text-amber-100">{t.signIn}</button>
            </div>
          )}
        </section>

        <section className={`min-w-0 rounded-xl border border-white/[0.09] bg-[#11141c] p-4 shadow-[0_12px_40px_-28px_rgba(0,0,0,0.9)] sm:p-5 ${currentResult ? 'order-1 xl:order-2' : 'order-2'}`}>
          {!currentResult ? (
            <div className="flex min-h-[420px] flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-teal-200"><AudioLines className="h-4 w-4" />{t.draftLabel}</div>
                <h3 className="mt-3 text-xl font-semibold text-zinc-100">{t.emptyTitle}</h3>
                <p className="mt-2 max-w-lg text-sm leading-6 text-zinc-400">{t.emptyBody}</p>
                <div className="mt-7 space-y-3">
                  {[t.emptyStepOne, t.emptyStepTwo, t.emptyStepThree].map((step, index) => (
                    <div key={step} className="flex items-center gap-3 text-sm text-zinc-400"><span className={`grid h-7 w-7 place-items-center rounded-full border text-xs ${index === 0 ? 'border-amber-300/35 bg-amber-300/[0.08] text-amber-200' : 'border-white/[0.08] text-zinc-400'}`}>{index + 1}</span>{step}</div>
                  ))}
                </div>
              </div>
              <div className="mt-8 grid grid-cols-4 gap-2" aria-hidden="true">
                {Array.from({ length: 8 }, (_, index) => <div key={index} className={`flex h-[68px] flex-col justify-between rounded-lg border border-dashed p-2 ${index === 0 || index === 4 ? 'border-amber-400/25 bg-amber-400/[0.035]' : 'border-white/[0.08]'}`}><span className="text-[10px] text-zinc-600">{index < 4 ? t.verse : t.chorus} {index % 4 + 1}</span><span className="text-base text-zinc-700">—</span></div>)}
              </div>
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.07] pb-4">
                <div className="min-w-0">
                  <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-teal-300/20 bg-teal-300/[0.06] px-2.5 py-1 text-[11px] font-medium text-teal-200">
                    {(activeResult ?? currentResult).provider === 'local-engine' ? <CircleHelp className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
                    {(activeResult ?? currentResult).provider === 'local-engine' ? t.localBadge : t.cloudBadge}
                  </div>
                  <h3 className="truncate text-xl font-semibold text-zinc-100">{resultTitle(activeResult ?? currentResult)}</h3>
                  <p className="mt-1 max-w-2xl text-sm leading-5 text-zinc-400">{(activeResult ?? currentResult).provider === 'local-engine' ? t.localSummary : (activeResult ?? currentResult).summary}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  <div className="rounded-lg border border-white/[0.07] bg-[#0d1016] px-3 py-2 text-right text-xs text-zinc-400">
                    <div className="font-semibold text-zinc-200">{(activeResult ?? currentResult).rootKey}{t.keySuffix} · {t.tempoSummary((activeResult ?? currentResult).bpm)}</div>
                    <div className="mt-1">{(activeResult ?? currentResult).timeSignature} · {activeStyleName[zh ? 'zh' : 'en']} · {activeMoodName}</div>
                  </div>
                  {previewControl}
                </div>
              </div>

              {error && (
                <div role="alert" className="mt-4 flex gap-2 rounded-lg border border-rose-400/25 bg-rose-400/[0.06] p-3 text-sm text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span>
                </div>
              )}

              {(activeResult ?? currentResult).provider === 'local-engine' && <p className="mt-3 rounded-md border-l-2 border-teal-300/45 bg-teal-300/[0.035] px-3 py-2 text-xs leading-5 text-teal-100/80">{t.localExplanation}</p>}

              {previousResult && (
                <div className="mt-4 rounded-lg border border-white/[0.07] bg-[#0d1016] p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-md bg-[#171b25] p-1">
                      <button type="button" aria-pressed={previewVersion === 'previous'} onClick={() => selectPreviewVersion('previous')} className={`min-h-11 rounded px-3 text-xs font-medium transition ${previewVersion === 'previous' ? 'bg-white/[0.1] text-white' : 'text-zinc-400 hover:text-zinc-200'}`}>{t.previousVersion}</button>
                      <button type="button" aria-pressed={previewVersion === 'current'} onClick={() => selectPreviewVersion('current')} className={`min-h-11 rounded px-3 text-xs font-medium transition ${previewVersion === 'current' ? 'bg-amber-400/[0.13] text-amber-100' : 'text-zinc-400 hover:text-zinc-200'}`}>{t.currentVersion}</button>
                    </div>
                    <span className="text-xs text-zinc-400">{resultTitle(previewVersion === 'previous' ? previousResult : currentResult)}</span>
                  </div>
                  <p role="status" className="mt-2 px-1 text-xs leading-5 text-zinc-400">{changedChordCount ? t.comparisonChanged(changedChordCount) : t.comparisonSame}</p>
                </div>
              )}

              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleGenerate()}
                  disabled={isLoading}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-amber-300/30 bg-amber-300/[0.07] px-3 text-sm font-medium text-amber-100 transition hover:bg-amber-300/[0.13] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:cursor-wait disabled:opacity-70 sm:w-auto"
                >
                  {isLoading ? <AudioLines className="h-4 w-4 animate-pulse" /> : <Sparkles className="h-4 w-4" />}
                  {generateButtonLabel}
                </button>
              </div>

              {(activeResult ?? currentResult).fallbackNote && (activeResult ?? currentResult).provider !== 'local-engine' && <p className="mt-3 text-xs text-zinc-400">{(activeResult ?? currentResult).fallbackNote}</p>}

              {sectionView('A', activeResult?.sectionA ?? currentResult.sectionA)}
              <div className="my-4 border-t border-dashed border-white/[0.12]" />
              {sectionView('B', activeResult?.sectionB ?? currentResult.sectionB)}

              <div className="mt-4 rounded-lg border border-white/[0.08] bg-[#0d1016] p-3 sm:p-4">
                {chord ? (
                  <div className="grid items-center gap-3 sm:grid-cols-[190px_minmax(0,1fr)]">
                    <div className="flex flex-col items-center rounded-md bg-[#10141c] p-2">
                      <span className="text-sm font-semibold text-amber-200">{chord.symbol}</span>
                      <MiniChordDiagram symbol={chord.symbol} voicing={voicing} lang={lang} />
                      {voicing && <span className="text-[11px] text-zinc-400">{t.difficulty}: {voicing.minFret === 0 ? (zh ? '開放把位' : 'Open position') : `${voicing.minFret}–${voicing.maxFret} ${zh ? '格' : 'frets'}`}</span>}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-teal-200">{t.why}</div>
                      <p aria-live="polite" className="mt-1 text-sm leading-6 text-zinc-200">{activeResult?.provider === 'local-engine' ? (selectedChord.section === 'A' ? t.localVerseReason(activeResultMood) : t.localChorusReason(activeResultMood)) : chord.reason}</p>
                      {hasHarmonyDetails ? (
                        <details className="group mt-3 border-t border-white/[0.07] pt-2">
                          <summary className="flex w-full cursor-pointer list-none items-center justify-between gap-2 rounded-sm text-xs text-zinc-400 transition hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d1016]">
                            <span>{t.details}</span>
                            <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 shrink-0 transition-transform duration-150 group-open:rotate-180" />
                          </summary>
                          <div className="mt-3 space-y-2 text-xs leading-5 text-zinc-400">
                            {chord.voiceLeadNote && <p><span className="text-zinc-300">{t.voiceLead}{t.detailLabelSeparator}</span>{chord.voiceLeadNote}</p>}
                            {(chord.commonTones?.length ?? 0) > 0 && <p><span className="text-zinc-300">{t.commonTones}{t.detailLabelSeparator}</span>{chord.commonTones?.join(t.noteListSeparator)}<span className="mt-1 block text-zinc-400">{t.commonTonesHelp}</span></p>}
                            {(chord.halfStepMoves?.length ?? 0) > 0 && <p><span className="text-zinc-300">{t.halfSteps}{t.detailLabelSeparator}</span>{chord.halfStepMoves?.join(t.noteListSeparator)}<span className="mt-1 block text-zinc-400">{t.halfStepsHelp}</span></p>}
                          </div>
                        </details>
                      ) : (
                        <p className="mt-3 border-t border-white/[0.07] pt-2 text-xs leading-5 text-zinc-400">
                          {selectedChord.section === 'A' && selectedChord.index === 0 ? t.openingHarmonyDetail : t.missingHarmonyDetail}
                        </p>
                      )}
                    </div>
                  </div>
                ) : <p className="py-2 text-sm text-zinc-400">{t.noChordSelected}</p>}
              </div>

              <div className="mt-4 flex flex-col gap-2 border-t border-white/[0.07] pt-4">
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => onApplyArrangement(activeResult ?? currentResult)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-amber-300/30 bg-amber-300/[0.08] px-3 text-sm font-medium text-amber-100 hover:bg-amber-300/[0.13]"><Guitar className="h-4 w-4" />{t.apply}</button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => onOpenPracticeSheet(activeResult ?? currentResult)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/[0.08] px-3 text-xs text-zinc-400 hover:border-white/20 hover:text-zinc-200"><Printer className="h-3.5 w-3.5" />{t.sheet}</button>
                  <button type="button" onClick={() => onExportMidi(activeResult ?? currentResult)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/[0.08] px-3 text-xs text-zinc-400 hover:border-white/20 hover:text-zinc-200"><Download className="h-3.5 w-3.5" />{t.midi}</button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
      {currentResult && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.1] bg-[#11141c]/95 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] shadow-[0_-12px_36px_-20px_rgba(0,0,0,0.9)] backdrop-blur xl:hidden">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-zinc-100">{zh ? '編曲試聽' : 'Arrangement preview'}</div>
              <div className="mt-0.5 truncate text-[11px] text-zinc-400">
                {previewVersion === 'previous' ? t.previousVersion : t.currentVersion} · {activeStyleName[zh ? 'zh' : 'en']} · {t.tempoSummary((activeResult ?? currentResult).bpm)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => isPreviewing ? stopPreview() : playVersion(previewVersion)}
              aria-label={isPreviewing ? t.stop : t.play}
              className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-200 ${isPreviewing ? 'border border-teal-300/30 bg-teal-300/[0.08] text-teal-100 hover:bg-teal-300/[0.13]' : 'bg-teal-300 text-[#09201d] hover:bg-teal-200'}`}
            >
              {isPreviewing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
              {isPreviewing ? t.stop : t.play}
            </button>
          </div>
        </div>
      )}
      <div className="sr-only" aria-live="polite">{isLoading ? t.generating : isPreviewing ? t.play : ''}</div>
    </div>
  )
}
