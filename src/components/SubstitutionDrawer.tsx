import { useState } from 'react'
import { Chord } from 'tonal'
import { Plus, Shuffle, Sparkles, X } from 'lucide-react'
import { TRANSLATIONS, type Lang } from '../i18n'
import { setChordDragData } from '../lib/dnd'
import { toTonalSymbol } from '../lib/musicTheory'
import type {
  BorrowedChordChip,
  ChordSubstitution,
  SubstitutionCategory,
} from '../lib/substitutions'

interface SubstitutionDrawerProps {
  lang: Lang
  targetRoman: string
  targetSymbol: string
  substitutions: ChordSubstitution[]
  borrowedPalette: BorrowedChordChip[]
  activeChordSymbol: string
  onSelectSubstitution: (sub: { symbol: string; roman: string }) => void
  onAddToProgression: (symbol: string, roman?: string) => void
  onClose?: () => void
}

const CATEGORY_STYLES: Record<SubstitutionCategory, string> = {
  sameFunction: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  modalInterchange: 'border-violet-500/30 bg-violet-500/15 text-violet-200',
  secondaryDominant: 'border-amber-500/30 bg-amber-500/15 text-amber-200',
  tritoneAndPassing: 'border-rose-500/30 bg-rose-500/15 text-rose-200',
}

export function SubstitutionDrawer({
  lang,
  targetRoman,
  targetSymbol,
  substitutions,
  borrowedPalette,
  activeChordSymbol,
  onSelectSubstitution,
  onAddToProgression,
  onClose,
}: SubstitutionDrawerProps) {
  const t = TRANSLATIONS[lang]
  const [customInput, setCustomInput] = useState('')
  const [invalidCustom, setInvalidCustom] = useState(false)

  const getCategoryLabel = (cat: SubstitutionCategory) => {
    if (cat === 'sameFunction') return t.subSameFn
    if (cat === 'modalInterchange') return t.subModal
    if (cat === 'secondaryDominant') return t.subSecDom
    return t.subTritone
  }

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const raw = customInput.trim()
    if (!raw) return
    // Capitalize first letter so 'eb' or 'cm6' works cleanly
    const normalized = raw.charAt(0).toUpperCase() + raw.slice(1)
    const parsed = Chord.get(toTonalSymbol(normalized))
    if (parsed.empty || parsed.notes.length === 0) {
      setInvalidCustom(true)
      return
    }
    setInvalidCustom(false)
    onSelectSubstitution({ symbol: normalized, roman: 'Custom' })
    setCustomInput('')
  }

  if (substitutions.length === 0 && borrowedPalette.length === 0) return null

  return (
    <aside className="rounded-2xl border border-white/[0.08] bg-[#12151e] p-4 shadow-xl xl:sticky xl:top-[68px] xl:max-h-[calc(100vh-88px)] xl:overflow-y-auto">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Shuffle className="h-4 w-4 text-violet-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
            {t.substitutionsTitle}
          </span>
          <span className="rounded-md border border-white/[0.08] bg-[#0b0d12] px-2 py-0.5 font-mono text-xs text-amber-300">
            {targetRoman} · {targetSymbol}
          </span>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close substitutions panel"
            className="rounded-lg p-1 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Always-available Borrowed Chord Quick Palette (bIII, iv, bVI, bVII, bII7) */}
      <div className="mt-3 border-b border-white/[0.06] pb-3">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-violet-300">
          <Sparkles className="h-3 w-3" />
          {t.borrowedPaletteLabel}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {borrowedPalette.map((chip) => {
            const isActive = activeChordSymbol === chip.symbol
            return (
              <div
                key={`${chip.roman}-${chip.symbol}`}
                draggable
                onDragStart={(e) =>
                  setChordDragData(e, { symbol: chip.symbol, roman: chip.roman })
                }
                className={`inline-flex cursor-grab items-center overflow-hidden rounded-lg border text-xs transition active:cursor-grabbing ${
                  isActive
                    ? 'border-violet-400/70 bg-violet-500/20 text-violet-100'
                    : 'border-white/[0.08] bg-[#0b0d12] text-zinc-200 hover:border-violet-400/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectSubstitution(chip)}
                  className="inline-flex items-center gap-1 px-2 py-1"
                >
                  <span className="font-mono text-[10px] text-violet-300/80">
                    {chip.roman}
                  </span>
                  <span className="font-mono font-bold">{chip.symbol}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddToProgression(chip.symbol, chip.roman)}
                  title={t.addToProg}
                  className="border-l border-white/[0.08] px-1.5 py-1.5 text-zinc-400 transition hover:bg-amber-500/25 hover:text-amber-200"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            )
          })}
        </div>

        {/* Freeform Custom Out-of-Key Chord Input */}
        <form onSubmit={handleCustomSubmit} className="mt-2.5 flex items-center gap-1.5">
          <input
            type="text"
            value={customInput}
            onChange={(e) => {
              setCustomInput(e.target.value)
              if (invalidCustom) setInvalidCustom(false)
            }}
            placeholder={t.customChordPlaceholder}
            className={`min-w-0 flex-1 rounded-lg border bg-[#0b0d12] px-2.5 py-1 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none ${
              invalidCustom
                ? 'border-rose-500/70'
                : 'border-white/[0.08] focus:border-violet-400/60'
            }`}
          />
          <button
            type="submit"
            className="rounded-lg border border-violet-400/40 bg-violet-500/20 px-2.5 py-1 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/35"
          >
            {t.customChordApply}
          </button>
        </form>
        {invalidCustom && (
          <p className="mt-1 text-[10px] text-rose-400">{t.customChordInvalid}</p>
        )}
      </div>

      {/* Contextual Substitution Cards */}
      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-1">
        {substitutions.map((sub) => {
          const isActive = activeChordSymbol === sub.symbol
          return (
            <div
              key={`${sub.category}-${sub.symbol}`}
              draggable
              onDragStart={(e) =>
                setChordDragData(e, { symbol: sub.symbol, roman: sub.roman })
              }
              className={`group relative flex cursor-grab flex-col justify-between rounded-xl border p-3 transition active:cursor-grabbing ${
                isActive
                  ? 'border-violet-400/70 bg-violet-500/15 shadow-[0_0_16px_-6px_rgba(167,139,250,0.6)]'
                  : 'border-white/[0.07] bg-[#0d1017] hover:border-white/20 hover:bg-[#151924]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectSubstitution(sub)}
                className="flex flex-1 flex-col items-start text-left"
              >
                <div className="flex w-full items-center justify-between gap-1.5">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${CATEGORY_STYLES[sub.category]}`}
                  >
                    {getCategoryLabel(sub.category)}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-400">
                    {sub.roman}
                  </span>
                </div>

                <div className="mt-2 font-mono text-lg font-bold text-zinc-100">
                  {sub.symbol}
                </div>

                <p className="mt-1 pr-7 text-[11px] leading-relaxed text-zinc-400">
                  {lang === 'zh' ? sub.tipZh : sub.tipEn}
                </p>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onAddToProgression(sub.symbol, sub.roman)
                }}
                title={t.addToProg}
                className="absolute bottom-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] text-zinc-400 opacity-75 transition hover:border-amber-400/50 hover:bg-amber-500/20 hover:text-amber-200 group-hover:opacity-100"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )
        })}
      </div>
    </aside>
  )
}
