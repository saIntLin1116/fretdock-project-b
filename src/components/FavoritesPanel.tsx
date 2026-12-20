import { Plus, Star, X } from 'lucide-react'
import { TRANSLATIONS, type Lang } from '../i18n'
import { setChordDragData } from '../lib/dnd'
import type { TuningId } from '../lib/musicTheory'
import type { PositionLockPreset, VoicingFilter } from '../lib/voicings'

export interface FavoriteChord {
  id: string
  symbol: string
  voicingFilter: VoicingFilter
  voicingIndex: number
  positionLock: PositionLockPreset
  capo: number
  tuningId: TuningId
  /** Short human-readable badge e.g. 'Drop 2 · #2' or 'Std · #1' */
  tag: string
  /** Optional custom 6-string frets (e.g. saved from Reverse Finder or drag-edited voicing) */
  customFrets?: (number | null)[]
  updatedAt?: number
}

interface FavoritesPanelProps {
  lang: Lang
  favorites: FavoriteChord[]
  activeFavoriteId: string | null
  onSelectFavorite: (fav: FavoriteChord) => void
  onAddFavoriteToProgression: (fav: FavoriteChord) => void
  onRemoveFavorite: (id: string) => void
  onClose: () => void
}

export function FavoritesPanel({
  lang,
  favorites,
  activeFavoriteId,
  onSelectFavorite,
  onAddFavoriteToProgression,
  onRemoveFavorite,
  onClose,
}: FavoritesPanelProps) {
  const t = TRANSLATIONS[lang]

  return (
    <section className="rounded-2xl border border-amber-500/25 bg-[#12151e] p-3 sm:p-3.5 shadow-xl">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
        <div className="flex items-center gap-2">
          <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-200">
            {t.favoritesLabel}
          </span>
          <span className="font-mono text-[11px] text-zinc-500">
            ({favorites.length})
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close favorites"
          className="rounded-lg p-1 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {favorites.length === 0 ? (
        <p className="mt-2.5 text-center text-xs text-zinc-400 py-2">
          {t.favEmpty}
        </p>
      ) : (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {favorites.map((fav) => {
            const isActive = activeFavoriteId === fav.id
            return (
              <div
                key={fav.id}
                draggable
                onDragStart={(e) =>
                  setChordDragData(e, {
                    symbol: fav.symbol,
                    roman: fav.tag,
                    ...(fav.customFrets
                      ? { customFrets: [...fav.customFrets] }
                      : {}),
                  })
                }
                className={`group inline-flex cursor-grab items-center overflow-hidden rounded-xl border transition active:cursor-grabbing ${
                  isActive
                    ? 'border-amber-400/80 bg-amber-500/15 shadow-[0_0_14px_-4px_rgba(245,158,11,0.6)]'
                    : 'border-white/[0.08] bg-[#0d1017] hover:border-amber-400/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectFavorite(fav)}
                  className="flex items-center gap-2 px-2.5 py-1.5 text-left"
                >
                  <span className="font-mono text-sm font-bold text-zinc-100">
                    {fav.symbol}
                  </span>
                  <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-amber-300/90">
                    {fav.tag}
                  </span>
                  {fav.capo > 0 && (
                    <span className="rounded bg-emerald-500/15 px-1 py-0.5 font-mono text-[10px] text-emerald-300">
                      C{fav.capo}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onAddFavoriteToProgression(fav)}
                  title={t.addToProg}
                  className="border-l border-white/[0.07] px-1.5 py-2 text-zinc-400 transition hover:bg-amber-500/20 hover:text-amber-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => onRemoveFavorite(fav.id)}
                  aria-label="Remove favorite"
                  className="border-l border-white/[0.07] px-1.5 py-2 text-zinc-500 transition hover:bg-rose-500/20 hover:text-rose-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
