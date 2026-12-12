import { X } from 'lucide-react'
import { TRANSLATIONS, type Lang } from '../i18n'
import {
  getRelativeKey,
  toRootKey,
  transposeChordSymbol,
  type Mode,
  type RootKey,
} from '../lib/musicTheory'

interface CircleOfFifthsModalProps {
  lang: Lang
  rootKey: RootKey
  mode: Mode
  onClose: () => void
  onSelectKey: (root: RootKey, mode: 'major' | 'minor') => void
  onAuditionChord: (symbol: string) => void
}

const MAJOR_KEYS: RootKey[] = [
  'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F',
]

const MINOR_KEYS: { root: RootKey; label: string }[] = [
  { root: 'A', label: 'Am' },
  { root: 'E', label: 'Em' },
  { root: 'B', label: 'Bm' },
  { root: 'F#', label: 'F#m' },
  { root: 'Db', label: 'C#m' },
  { root: 'Ab', label: 'Abm / G#m' },
  { root: 'Eb', label: 'Ebm' },
  { root: 'Bb', label: 'Bbm' },
  { root: 'F', label: 'Fm' },
  { root: 'C', label: 'Cm' },
  { root: 'G', label: 'Gm' },
  { root: 'D', label: 'Dm' },
]

const CENTER = 180

function point(radius: number, angle: number) {
  const radians = (angle * Math.PI) / 180
  return {
    x: CENTER + radius * Math.cos(radians),
    y: CENTER + radius * Math.sin(radians),
  }
}

function sectorPath(innerRadius: number, outerRadius: number, index: number) {
  const startAngle = -105 + index * 30
  const endAngle = startAngle + 30
  const outerStart = point(outerRadius, startAngle)
  const outerEnd = point(outerRadius, endAngle)
  const innerEnd = point(innerRadius, endAngle)
  const innerStart = point(innerRadius, startAngle)
  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${outerRadius} ${outerRadius} 0 0 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${innerRadius} ${innerRadius} 0 0 0 ${innerStart.x} ${innerStart.y}`,
    'Z',
  ].join(' ')
}

function sectorLabel(radius: number, index: number) {
  return point(radius, -90 + index * 30)
}

export function CircleOfFifthsModal({
  lang,
  rootKey,
  mode,
  onClose,
  onSelectKey,
  onAuditionChord,
}: CircleOfFifthsModalProps) {
  const t = TRANSLATIONS[lang]
  const isMinorMode = mode !== 'major'
  const majorCenter = isMinorMode ? getRelativeKey(rootKey, 'minor').root : rootKey
  const iv = toRootKey(transposeChordSymbol(majorCenter, 5, true))
  const v = toRootKey(transposeChordSymbol(majorCenter, 7, true))
  const outerNeighbors = new Set([majorCenter, iv, v])
  const innerNeighbors = new Set(
    [2, 4, 9].map((semitones) =>
      toRootKey(transposeChordSymbol(majorCenter, semitones, true)),
    ),
  )
  const minorModeRoot = isMinorMode ? rootKey : null

  const fillForMajor = (key: RootKey) => {
    if (!isMinorMode && key === rootKey) return '#f59e0b'
    if (outerNeighbors.has(key)) return '#0e7490'
    return '#202633'
  }
  const fillForMinor = (key: RootKey) => {
    if (minorModeRoot === key) return '#f59e0b'
    if (innerNeighbors.has(key)) return '#0e7490'
    return '#202633'
  }

  const chooseMajor = (key: RootKey) => {
    onSelectKey(key, 'major')
    onAuditionChord(key)
  }
  const chooseMinor = (key: RootKey) => {
    onSelectKey(key, 'minor')
    onAuditionChord(`${key}m`)
  }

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
        aria-labelledby="circle-modal-title"
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#12151e] shadow-[0_24px_80px_-20px_rgba(0,0,0,0.7)]"
      >
        <header className="flex items-start justify-between gap-3 border-b border-white/[0.08] bg-[#141824] px-4 py-3.5 sm:px-5">
          <div>
            <h2 id="circle-modal-title" className="text-sm font-bold text-zinc-100 sm:text-base">
              {t.circleTitle}
            </h2>
            <p className="mt-1 text-[11px] text-zinc-400 sm:text-xs">{t.circleSubtitle}</p>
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

        <div className="grid min-h-0 gap-3 overflow-y-auto p-3 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-center sm:gap-5 sm:p-5">
          <div className="mx-auto w-full max-w-[490px]">
            <svg
              viewBox="0 0 360 360"
              role="group"
              aria-label={t.circleTitle}
              className="block w-full overflow-visible"
            >
              <circle cx={CENTER} cy={CENTER} r="169" fill="#0d1017" />
              {MAJOR_KEYS.map((key, index) => {
                const label = sectorLabel(145, index)
                const selected = !isMinorMode && key === rootKey
                const adjacent = outerNeighbors.has(key)
                return (
                  <g
                    key={`major-${key}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${key} ${t.circleMajorLabel}`}
                    aria-pressed={selected}
                    className="cursor-pointer outline-none"
                    onClick={() => chooseMajor(key)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        chooseMajor(key)
                      }
                    }}
                  >
                    <path
                      d={sectorPath(120, 164, index)}
                      fill={fillForMajor(key)}
                      stroke={selected ? '#fcd34d' : adjacent ? '#22d3ee' : '#11151e'}
                      strokeWidth={selected ? 2.5 : 1.5}
                    />
                    <text
                      x={label.x}
                      y={label.y + 4}
                      textAnchor="middle"
                      className="pointer-events-none select-none font-semibold"
                      fontSize="13"
                      fill={selected ? '#1c1917' : '#e4e4e7'}
                    >
                      {key}
                    </text>
                    <title>{`${key} ${t.circleMajorLabel}`}</title>
                  </g>
                )
              })}
              {MINOR_KEYS.map(({ root, label: keyLabel }, index) => {
                const label = sectorLabel(94, index)
                const selected = isMinorMode && root === rootKey
                const adjacent = innerNeighbors.has(root)
                return (
                  <g
                    key={`minor-${root}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${keyLabel} ${t.circleMinorLabel}`}
                    aria-pressed={selected}
                    className="cursor-pointer outline-none"
                    onClick={() => chooseMinor(root)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        chooseMinor(root)
                      }
                    }}
                  >
                    <path
                      d={sectorPath(68, 116, index)}
                      fill={fillForMinor(root)}
                      stroke={selected ? '#fcd34d' : adjacent ? '#22d3ee' : '#11151e'}
                      strokeWidth={selected ? 2.5 : 1.5}
                    />
                    <text
                      x={label.x}
                      y={label.y + 4}
                      textAnchor="middle"
                      className="pointer-events-none select-none font-medium"
                      fontSize={keyLabel.length > 5 ? 8.5 : 11}
                      fill={selected ? '#1c1917' : '#d4d4d8'}
                    >
                      {keyLabel}
                    </text>
                    <title>{`${keyLabel} ${t.circleMinorLabel}`}</title>
                  </g>
                )
              })}
              <circle cx={CENTER} cy={CENTER} r="63" fill="#12151e" stroke="#303746" strokeWidth="1.5" />
              <text
                x={CENTER}
                y={CENTER - 3}
                textAnchor="middle"
                className="font-bold"
                fontSize="26"
                fill="#f4f4f5"
              >
                {rootKey}
              </text>
              <text
                x={CENTER}
                y={CENTER + 17}
                textAnchor="middle"
                className="font-medium"
                fontSize="10"
                fill="#a1a1aa"
              >
                {isMinorMode ? t.circleMinorLabel : t.circleMajorLabel}
              </text>
            </svg>
          </div>

          <aside className="space-y-3 rounded-xl border border-white/[0.07] bg-[#0d1017] p-3.5 sm:p-4">
            <div>
              <p className="text-xs font-semibold text-zinc-100">{t.circleSelectHint}</p>
              <p className="mt-1 text-[11px] text-zinc-500">
                {rootKey} {isMinorMode ? t.circleMinorLabel : t.circleMajorLabel}
              </p>
            </div>
            <div className="h-px bg-white/[0.07]" />
            <div className="flex items-start gap-2.5 text-[11px] leading-relaxed text-zinc-300">
              <span className="mt-0.5 h-3 w-3 shrink-0 rounded-sm border border-amber-300/70 bg-amber-500" />
              <span>{t.circleTonicLegend}</span>
            </div>
            <div className="flex items-start gap-2.5 text-[11px] leading-relaxed text-zinc-300">
              <span className="mt-0.5 h-3 w-3 shrink-0 rounded-sm border border-cyan-300/60 bg-cyan-700" />
              <span>{t.circleNeighborsLegend}</span>
            </div>
          </aside>
        </div>
      </section>
    </div>
  )
}
