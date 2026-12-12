import { spellMidiNote } from '../lib/musicTheory'
import type { GuitarVoicing } from '../lib/voicings'

interface VerticalChordBoxProps {
  voicing: GuitarVoicing
  tuningMidi: readonly number[]
  tuningNames: readonly string[]
  chordNotes: string[]
  chordChromas: number[]
  chordDegreeLabels: string[]
  soundingScaleChromas: number[]
  capo: number
  capoPitchMode?: 'shape' | 'sounding'
  preferFlats: boolean
  labelMode: 'note' | 'degree'
  onPlayNote: (soundingMidi: number) => void
}

/**
 * Compact vertical 5-fret guitar chord box optimized for Chrome Side Panel (< 540px width).
 * Strings go left-to-right from String 6 (lowest) to String 1 (highest).
 */
export function VerticalChordBox({
  voicing,
  tuningMidi,
  tuningNames,
  chordNotes,
  chordChromas,
  chordDegreeLabels,
  soundingScaleChromas,
  capo,
  capoPitchMode = 'shape',
  preferFlats,
  labelMode,
  onPlayNote,
}: VerticalChordBoxProps) {
  const numFrets = 5
  const baseFret = voicing.maxFret > 5 ? Math.max(1, voicing.minFret) : 1
  const rootChroma = chordChromas[0] ?? -1

  const width = 260
  const height = 246
  const leftPad = 42
  const rightPad = 24
  const topPad = 40
  const bottomPad = 28
  const gridW = width - leftPad - rightPad
  const gridH = height - topPad - bottomPad
  const colStep = gridW / 5
  const rowStep = gridH / numFrets

  const getStringX = (strIdx: number) => leftPad + strIdx * colStep
  const getFretY = (relFret: number) => topPad + relFret * rowStep

  const isOutsideChroma = (shapeChroma: number) => {
    const sounding = (((shapeChroma + capo) % 12) + 12) % 12
    return !soundingScaleChromas.includes(sounding)
  }

  return (
    <div className="flex justify-center py-1">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full max-w-[270px] select-none"
        role="img"
        aria-label="Vertical Guitar Chord Diagram"
      >
        {/* Nut or Base Fret Indicator */}
        {baseFret === 1 ? (
          <rect
            x={leftPad - 2}
            y={topPad - 4}
            width={gridW + 4}
            height={6}
            rx={2}
            fill={capo > 0 ? '#10b981' : '#d4d4d8'}
          />
        ) : (
          <text
            x={leftPad - 12}
            y={topPad + rowStep * 0.5 + 4}
            textAnchor="end"
            className="fill-amber-300 font-mono text-xs font-bold"
          >
            {baseFret}fr
          </text>
        )}

        {/* Horizontal fret wires */}
        {Array.from({ length: numFrets + 1 }, (_, i) => (
          <line
            key={`hfret-${i}`}
            x1={leftPad}
            y1={getFretY(i)}
            x2={leftPad + gridW}
            y2={getFretY(i)}
            stroke="rgba(255,255,255,0.16)"
            strokeWidth={i === 0 ? 1.8 : 1.2}
          />
        ))}

        {/* Vertical strings (String 6 left -> String 1 right) */}
        {tuningNames.map((name, strIdx) => {
          const x = getStringX(strIdx)
          const fret = voicing.frets[strIdx]
          return (
            <g key={`vstr-${strIdx}`}>
              <line
                x1={x}
                y1={topPad}
                x2={x}
                y2={topPad + gridH}
                stroke={
                  fret === null
                    ? 'rgba(255,255,255,0.14)'
                    : 'rgba(228,228,231,0.36)'
                }
                strokeWidth={2.2 - strIdx * 0.25}
              />
              {/* Tuning label at bottom */}
              <text
                x={x}
                y={height - 8}
                textAnchor="middle"
                className="fill-zinc-500 font-mono text-[11px]"
              >
                {name}
              </text>
              {/* Muted X or Open O at top */}
              {fret === null && (
                <text
                  x={x}
                  y={topPad - 14}
                  textAnchor="middle"
                  className="fill-rose-400 font-mono text-xs font-bold"
                >
                  ×
                </text>
              )}
              {fret === 0 && (
                <circle
                  cx={x}
                  cy={topPad - 18}
                  r={6.5}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  className="cursor-pointer"
                  onClick={() => onPlayNote(tuningMidi[strIdx] + capo)}
                />
              )}
            </g>
          )
        })}

        {/* Barre bar */}
        {voicing.barres.map((barreFret) => {
          const rel = barreFret - baseFret + 1
          if (rel < 1 || rel > numFrets) return null
          const strs = voicing.frets
            .map((f, idx) => (f === barreFret ? idx : -1))
            .filter((idx) => idx !== -1)
          if (strs.length < 2) return null
          const x1 = getStringX(Math.min(...strs))
          const x2 = getStringX(Math.max(...strs))
          const cy = getFretY(rel - 0.5)
          return (
            <rect
              key={`vbarre-${barreFret}`}
              x={x1 - 10}
              y={cy - 9}
              width={x2 - x1 + 20}
              height={18}
              rx={9}
              fill="rgba(56, 189, 248, 0.22)"
              stroke="rgba(56, 189, 248, 0.5)"
              strokeWidth={1.2}
            />
          )
        })}

        {/* Pressed finger dots */}
        {voicing.frets.map((fret, strIdx) => {
          if (fret === null || fret === 0) return null
          const rel = fret - baseFret + 1
          if (rel < 1 || rel > numFrets) return null

          const shapeMidi = tuningMidi[strIdx] + fret
          const chroma = ((shapeMidi % 12) + 12) % 12
          const isRoot = chroma === rootChroma
          const isOutside = isOutsideChroma(chroma)
          const cx = getStringX(strIdx)
          const cy = getFretY(rel - 0.5)

          const displayMidi =
            capo > 0 && capoPitchMode === 'sounding' ? shapeMidi + capo : shapeMidi
          const noteName = spellMidiNote(
            displayMidi,
            capo > 0 && capoPitchMode === 'sounding' ? [] : chordNotes,
            preferFlats,
          )
          const degIdx = chordChromas.indexOf(chroma)
          const degreeLabel = degIdx !== -1 ? chordDegreeLabels[degIdx] : ''
          const label =
            labelMode === 'degree' && degreeLabel ? degreeLabel : noteName

          const fill = isOutside
            ? '#f43f5e'
            : isRoot
              ? '#f59e0b'
              : voicing.type === 'drop2'
                ? '#d946ef'
                : '#0ea5e9'

          return (
            <g
              key={`vdot-${strIdx}`}
              onClick={() => onPlayNote(shapeMidi + capo)}
              className="cursor-pointer"
            >
              {isOutside && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={14.5}
                  fill="none"
                  stroke="#fb7185"
                  strokeWidth={1.4}
                  strokeDasharray="3 2"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={11.5}
                fill={fill}
                stroke={isRoot ? '#fcd34d' : '#e4e4e7'}
                strokeWidth={1.2}
              />
              <text
                x={cx}
                y={cy + 3.5}
                textAnchor="middle"
                className="fill-zinc-950 font-mono text-[10px] font-bold"
              >
                {label}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
