import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Headphones, Play, RotateCcw, Trophy, Undo2, X } from 'lucide-react'
import { TRANSLATIONS, type Lang } from '../i18n'
import {
  getDiatonicChords,
  transposeChordSymbol,
  type RootKey,
} from '../lib/musicTheory'

type Difficulty = 'beginner' | 'intermediate'
type Degree = 'I' | 'ii' | 'iii' | 'IV' | 'V' | 'vi' | 'bVII'

interface QuestionPattern {
  id: string
  degrees: Degree[]
}

interface EarTrainerModalProps {
  lang: Lang
  rootKey: RootKey
  onClose: () => void
  onAuditionChord: (symbol: string, durationSec?: number) => void
  onImportProgression: (symbols: string[]) => void
}

const QUESTION_PATTERNS: Record<Difficulty, QuestionPattern[]> = {
  beginner: [
    { id: 'I-V-vi-IV', degrees: ['I', 'V', 'vi', 'IV'] },
    { id: 'I-vi-IV-V', degrees: ['I', 'vi', 'IV', 'V'] },
    { id: 'I-IV-V-I', degrees: ['I', 'IV', 'V', 'I'] },
    { id: 'vi-IV-I-V', degrees: ['vi', 'IV', 'I', 'V'] },
  ],
  intermediate: [
    { id: 'ii-V-I-vi', degrees: ['ii', 'V', 'I', 'vi'] },
    { id: 'I-iii-IV-V', degrees: ['I', 'iii', 'IV', 'V'] },
    { id: 'IV-V-iii-vi', degrees: ['IV', 'V', 'iii', 'vi'] },
    { id: 'I-bVII-IV-I', degrees: ['I', 'bVII', 'IV', 'I'] },
    { id: 'I-IV-vi-V', degrees: ['I', 'IV', 'vi', 'V'] },
  ],
}

const DEGREE_OPTIONS: Degree[] = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'bVII']
const QUESTION_NOTE_DURATION_SEC = 0.66

function randomPattern(difficulty: Difficulty): QuestionPattern {
  const patterns = QUESTION_PATTERNS[difficulty]
  return patterns[Math.floor(Math.random() * patterns.length)]
}

export function EarTrainerModal({
  lang,
  rootKey,
  onClose,
  onAuditionChord,
  onImportProgression,
}: EarTrainerModalProps) {
  const t = TRANSLATIONS[lang]
  const [difficulty, setDifficulty] = useState<Difficulty>('beginner')
  const [pattern, setPattern] = useState<QuestionPattern>(() => randomPattern('beginner'))
  const [answers, setAnswers] = useState<(Degree | null)[]>([])
  const [result, setResult] = useState<{ correct: boolean; symbols: string[] } | null>(null)
  const [streak, setStreak] = useState(0)
  const [attempts, setAttempts] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])

  const degreeToChord = useMemo(() => {
    const diatonic = getDiatonicChords(rootKey, 'major', 'triad')
    const chords: Record<string, string> = Object.fromEntries(
      diatonic.map((chord) => [chord.roman, chord.symbol]),
    )
    chords.bVII = transposeChordSymbol(rootKey, -2, true)
    return chords
  }, [rootKey])

  const questionChords = useMemo(
    () => pattern.degrees.map((degree) => degreeToChord[degree] ?? rootKey),
    [degreeToChord, pattern.degrees, rootKey],
  )

  const clearPlaybackTimers = () => {
    timersRef.current.forEach(clearTimeout)
    timersRef.current = []
  }

  useEffect(() => () => clearPlaybackTimers(), [])

  const playTonic = () => {
    clearPlaybackTimers()
    onAuditionChord(degreeToChord.I ?? rootKey)
  }

  const playProgression = () => {
    clearPlaybackTimers()
    onAuditionChord(questionChords[0], QUESTION_NOTE_DURATION_SEC)
    timersRef.current = questionChords.slice(1).map((symbol, index) =>
      setTimeout(
        () => onAuditionChord(symbol, QUESTION_NOTE_DURATION_SEC),
        (index + 1) * 820,
      ),
    )
  }

  const evaluate = (nextAnswers: (Degree | null)[]) => {
    if (result) return
    const correct =
      nextAnswers.length === pattern.degrees.length &&
      nextAnswers.every((degree) => degree !== null) &&
      nextAnswers.every((degree, index) => degree === pattern.degrees[index])
    setResult({ correct, symbols: questionChords })
    setAttempts((count) => count + 1)
    if (correct) {
      setCorrectCount((count) => count + 1)
      setStreak((count) => count + 1)
    } else {
      setStreak(0)
    }
  }

  const selectDegree = (degree: Degree) => {
    if (result) return
    const firstEmpty = answers.findIndex((answer) => answer === null)
    if (answers.length >= 4 && firstEmpty === -1) return
    const nextAnswers = [...answers]
    if (firstEmpty === -1) nextAnswers.push(degree)
    else nextAnswers[firstEmpty] = degree
    setAnswers(nextAnswers)
  }

  const selectedCount = answers.filter((answer) => answer !== null).length

  const removeAnswer = (index: number) => {
    if (result || !answers[index]) return
    const nextAnswers = [...answers]
    nextAnswers[index] = null
    setAnswers(nextAnswers)
  }

  const undoAnswer = () => {
    if (result) return
    let lastSelected = -1
    for (let index = answers.length - 1; index >= 0; index -= 1) {
      if (answers[index] !== null) {
        lastSelected = index
        break
      }
    }
    if (lastSelected !== -1) removeAnswer(lastSelected)
  }

  const startNextQuestion = (nextDifficulty = difficulty) => {
    setPattern(randomPattern(nextDifficulty))
    setAnswers([])
    setResult(null)
  }

  const accuracy = attempts === 0 ? 0 : Math.round((correctCount / attempts) * 100)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="ear-trainer-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#12151e] shadow-[0_24px_80px_-20px_rgba(0,0,0,0.7)]"
      >
        <header className="flex items-start justify-between gap-3 border-b border-white/[0.08] bg-[#141824] px-4 py-3.5 sm:px-5">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-violet-400/25 bg-violet-500/15 text-violet-200">
              <Headphones className="h-4 w-4" />
            </span>
            <div>
              <h2 id="ear-trainer-title" className="text-sm font-bold text-zinc-100 sm:text-base">
                {t.earTitle}
              </h2>
              <p className="mt-1 text-[11px] text-zinc-400 sm:text-xs">{t.earSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeModal}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#0b0d12] p-1">
              {(['beginner', 'intermediate'] as Difficulty[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  aria-pressed={difficulty === level}
                  onClick={() => {
                    setDifficulty(level)
                    startNextQuestion(level)
                  }}
                  className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition sm:text-xs ${
                    difficulty === level
                      ? 'bg-violet-500/20 text-violet-200'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {level === 'beginner' ? t.earBeginner : t.earIntermediate}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-[#0d1017] px-3 py-2 text-[11px]">
              <span className="flex items-center gap-1.5 text-zinc-300">
                <Trophy className="h-3.5 w-3.5 text-amber-300" />
                {t.earStreak}: <strong className="font-mono text-amber-200">{streak}</strong>
              </span>
              <span className="h-4 w-px bg-white/10" />
              <span className="text-zinc-300">
                {t.earAccuracy}: <strong className="font-mono text-emerald-200">{accuracy}%</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0d1017] px-3.5 py-3">
            <div>
              <span className="text-[10px] font-semibold text-zinc-500">{t.rootLabel}</span>
              <p className="mt-0.5 text-lg font-bold text-zinc-100">{rootKey} {t.major}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={playTonic}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-zinc-200 transition hover:border-violet-300/40 hover:bg-violet-500/10 hover:text-violet-100"
              >
                <Play className="h-3.5 w-3.5" />
                {t.earPlayTonic}
              </button>
              <button
                type="button"
                onClick={playProgression}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-400 px-3 py-2 text-[11px] font-semibold text-zinc-950 transition hover:bg-violet-300"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {t.earPlayProgression}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-[#0d1017] p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-zinc-200">{t.earAnswerHeading}</h3>
              {!result && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={selectedCount === 0}
                    onClick={undoAnswer}
                    className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] px-2 py-1 text-[10px] font-semibold text-zinc-300 transition hover:border-violet-300/40 hover:text-violet-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Undo2 className="h-3 w-3" />
                    {t.earUndo}
                  </button>
                  <button
                    type="button"
                    disabled={selectedCount === 0}
                    onClick={() => setAnswers([])}
                    className="rounded-md border border-white/[0.1] px-2 py-1 text-[10px] font-semibold text-zinc-300 transition hover:border-violet-300/40 hover:text-violet-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {t.earClear}
                  </button>
                </div>
              )}
              {result && <span className="text-[10px] text-zinc-500">{t.earRoundComplete}</span>}
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {Array.from({ length: 4 }, (_, index) => (
                <button
                  key={index}
                  type="button"
                  disabled={Boolean(result) || !answers[index]}
                  aria-label={answers[index] ? `${t.earRemoveAnswer} ${index + 1}` : undefined}
                  onClick={() => removeAnswer(index)}
                  className={`flex min-h-12 items-center justify-center rounded-lg border font-mono text-sm font-bold transition ${
                    answers[index]
                      ? 'border-violet-300/35 bg-violet-500/15 text-violet-100 hover:border-rose-300/50 hover:bg-rose-500/10'
                      : 'border-dashed border-white/[0.12] bg-black/10 text-zinc-600'
                  } disabled:cursor-default`}
                >
                  {answers[index] ?? '·'}
                </button>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-7">
              {DEGREE_OPTIONS.map((degree) => (
                <button
                  key={degree}
                  type="button"
                  disabled={Boolean(result) || selectedCount >= 4}
                  onClick={() => selectDegree(degree)}
                  className="rounded-lg border border-white/[0.09] bg-[#171b25] px-2 py-2 text-xs font-bold text-zinc-200 transition hover:border-violet-300/45 hover:bg-violet-500/10 hover:text-violet-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {degree}
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-[10px] leading-relaxed text-zinc-500">{t.earPromptHint}</p>

            {result ? (
              <div className="mt-3 space-y-3">
                <div
                  role="status"
                  className={`rounded-lg border px-3 py-2.5 text-xs font-semibold ${
                    result.correct
                      ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-400/25 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {result.correct ? t.earCorrect : t.earIncorrect}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                    <span className="font-sans text-[10px] font-medium text-zinc-400">{t.earReveal}:</span>
                    {pattern.degrees.map((degree, index) => (
                      <span key={`${degree}-${index}`} className="rounded bg-black/20 px-1.5 py-0.5">
                        {degree} {result.symbols[index]}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onImportProgression(result.symbols)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {t.earImport}
                  </button>
                  <button
                    type="button"
                    onClick={() => startNextQuestion()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-violet-400 px-3 py-2 text-[11px] font-semibold text-zinc-950 transition hover:bg-violet-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t.earNext}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  disabled={selectedCount === 0}
                  onClick={() => evaluate(answers)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 py-2 text-[11px] font-semibold text-zinc-200 transition hover:border-violet-300/40 hover:text-violet-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Check className="h-3.5 w-3.5" />
                  {t.earCheck}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
