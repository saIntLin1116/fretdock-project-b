/**
 * Live BPM detector using Web Audio API + getDisplayMedia (tab audio capture).
 * Uses real-timestamp 100Hz uniform resampling + multi-beat harmonic comb-filter autocorrelation
 * for rock-solid, repeatable BPM accuracy across 60..180 BPM.
 */

export interface BpmDetectOptions {
  /** Capture duration in milliseconds (default 8000ms for tighter stability) */
  durationMs?: number
  /** Progress callback (0..1) + live audio input level (0..1) */
  onProgress?: (progress: number, level: number) => void
  /** Optional AbortSignal to cancel capture cleanly */
  signal?: AbortSignal
}

export interface BpmDetectResult {
  bpm: number
  confidence: number
}

interface TimedSample {
  tMs: number
  flux: number
}

/** Resample unevenly-timed JS interval samples onto an exact uniform grid (e.g. 100 Hz = 10ms/step) */
function resampleUniform(samples: TimedSample[], targetHz: number): Float32Array {
  if (samples.length < 10) return new Float32Array(0)
  const t0 = samples[0].tMs
  const tEnd = samples[samples.length - 1].tMs
  const totalSec = (tEnd - t0) / 1000
  if (totalSec < 3.0) return new Float32Array(0)

  const count = Math.floor(totalSec * targetHz)
  const out = new Float32Array(count)
  const stepMs = 1000 / targetHz

  let cursor = 0
  for (let i = 0; i < count; i++) {
    const targetT = t0 + i * stepMs
    while (cursor < samples.length - 2 && samples[cursor + 1].tMs < targetT) {
      cursor++
    }
    const a = samples[cursor]
    const b = samples[cursor + 1]
    const span = Math.max(0.001, b.tMs - a.tMs)
    const frac = Math.max(0, Math.min(1, (targetT - a.tMs) / span))
    out[i] = a.flux + (b.flux - a.flux) * frac
  }
  return out
}

function estimateBpmFromTimedEnvelope(samples: TimedSample[]): BpmDetectResult | null {
  const FS = 100 // exact 100 Hz uniform grid (10ms resolution)
  const uniform = resampleUniform(samples, FS)
  const n = uniform.length
  if (n < FS * 3.5) return null

  // Adaptive local-mean subtraction + half-wave rectification to isolate crisp beat onsets
  const halfWin = Math.round(FS * 0.22)
  const onset = new Float32Array(n)
  let maxOnset = 0
  for (let i = 0; i < n; i++) {
    let sum = 0
    let cnt = 0
    const start = Math.max(0, i - halfWin)
    const end = Math.min(n - 1, i + halfWin)
    for (let j = start; j <= end; j++) {
      sum += uniform[j]
      cnt++
    }
    const v = Math.max(0, uniform[i] - (sum / cnt) * 1.05)
    onset[i] = v
    if (v > maxOnset) maxOnset = v
  }
  if (maxOnset < 1e-4) return null

  // Normalize and lightly smooth (3-tap) so slight human timing drift aligns cleanly
  const norm = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const prev = i > 0 ? onset[i - 1] : onset[i]
    const next = i < n - 1 ? onset[i + 1] : onset[i]
    norm[i] = (0.25 * prev + 0.5 * onset[i] + 0.25 * next) / maxOnset
  }

  // Precompute normalized autocorrelation r[lag] up to 4.5s
  const maxLag = Math.min(Math.floor(n * 0.65), Math.round(FS * 4.5))
  const acf = new Float32Array(maxLag + 1)
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0
    const count = n - lag
    for (let i = 0; i < count; i++) {
      sum += norm[i] * norm[i + lag]
    }
    acf[lag] = sum / count
  }

  const readAcf = (exactLag: number): number => {
    const lo = Math.floor(exactLag)
    const hi = lo + 1
    if (lo < 1 || hi > maxLag) return 0
    const frac = exactLag - lo
    return acf[lo] * (1 - frac) + acf[hi] * frac
  }

  // Harmonic comb-filter scan across 60.0 .. 180.0 BPM (0.5 BPM steps)
  // Rewards tempos that align on 1 beat, 2 beats, 3 beats, AND 4 beats (full bar)
  let bestBpm = 100
  let bestScore = -1
  const allScores: number[] = []

  for (let bpm = 60; bpm <= 180; bpm += 0.5) {
    const lag1 = (FS * 60) / bpm
    const r1 = readAcf(lag1)
    const r2 = readAcf(lag1 * 2)
    const r3 = readAcf(lag1 * 3)
    const r4 = readAcf(lag1 * 4)
    const rHalf = readAcf(lag1 * 0.5)

    // Strongest weight on 1-beat + 2-beat + 4-beat bar alignment
    const comb = r1 * 1.0 + r2 * 0.78 + r3 * 0.35 + r4 * 0.65 + rHalf * 0.22

    // Gentle musical tempo preference centered around 80..145 BPM to break exact 2x/0.5x ties
    const prior =
      bpm >= 78 && bpm <= 146
        ? 1.0
        : bpm >= 66 && bpm <= 164
          ? 0.94
          : 0.86

    const score = comb * prior
    allScores.push(score)
    if (score > bestScore) {
      bestScore = score
      bestBpm = bpm
    }
  }

  if (bestScore <= 1e-5) return null

  allScores.sort((a, b) => a - b)
  const median = allScores[Math.floor(allScores.length / 2)] || 1e-5
  const confidence = Math.min(1, Math.max(0, (bestScore / median - 1) / 2.5))

  return { bpm: Math.round(bestBpm), confidence }
}

/**
 * Prompt the user to share the current browser tab's audio, analyze ~8 seconds of beats,
 * and stop all capture tracks automatically as soon as detection finishes or cancels.
 */
export async function detectBpmFromTabAudio(
  options: BpmDetectOptions = {},
): Promise<BpmDetectResult> {
  const durationMs = options.durationMs ?? 8000
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('UNSUPPORTED')
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new AudioCtx()
  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => {})
  }

  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      } as MediaTrackConstraints,
      preferCurrentTab: true,
      selfBrowserSurface: 'include',
      systemAudio: 'include',
    } as DisplayMediaStreamOptions)
  } catch (err) {
    void ctx.close().catch(() => {})
    const name = err instanceof Error ? err.name : ''
    if (name === 'NotAllowedError' || name === 'AbortError') {
      throw new Error('PERMISSION_DENIED')
    }
    throw new Error('UNSUPPORTED')
  }

  const audioTracks = stream.getAudioTracks()
  if (audioTracks.length === 0) {
    stream.getTracks().forEach((t) => t.stop())
    void ctx.close().catch(() => {})
    throw new Error('NO_AUDIO_TRACK')
  }

  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => {})
  }

  const source = ctx.createMediaStreamSource(stream)
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 2048
  analyser.smoothingTimeConstant = 0.12

  const silentSink = ctx.createGain()
  silentSink.gain.value = 0
  source.connect(analyser)
  analyser.connect(silentSink)
  silentSink.connect(ctx.destination)

  const freqData = new Uint8Array(analyser.frequencyBinCount)
  const prevFreq = new Uint8Array(analyser.frequencyBinCount)
  const samples: TimedSample[] = []

  const hzPerBin = ctx.sampleRate / analyser.fftSize
  const minBin = Math.max(1, Math.floor(40 / hzPerBin))
  const lowEndBin = Math.min(analyser.frequencyBinCount - 1, Math.ceil(240 / hzPerBin))
  const maxBin = Math.min(analyser.frequencyBinCount - 1, Math.ceil(3500 / hzPerBin))

  const cleanup = () => {
    stream.getTracks().forEach((t) => t.stop())
    void ctx.close().catch(() => {})
  }

  return new Promise<BpmDetectResult>((resolve, reject) => {
    const startWall = performance.now()
    let finished = false
    let maxObservedEnergy = 0

    const finish = (err?: Error) => {
      if (finished) return
      finished = true
      window.clearInterval(timer)
      options.signal?.removeEventListener('abort', onAbort)
      cleanup()
      if (err) {
        reject(err)
        return
      }
      if (maxObservedEnergy < 2) {
        reject(new Error('NO_SIGNAL'))
        return
      }
      const result = estimateBpmFromTimedEnvelope(samples)
      if (!result) {
        reject(new Error('NO_SIGNAL'))
      } else {
        resolve(result)
      }
    }

    const onAbort = () => finish(new Error('ABORTED'))
    options.signal?.addEventListener('abort', onAbort)
    audioTracks[0].addEventListener('ended', () => finish(new Error('ABORTED')))

    // Sample at ~16ms with exact performance.now() timestamps (resampled cleanly to 100Hz)
    const timer = window.setInterval(() => {
      analyser.getByteFrequencyData(freqData)

      let flux = 0
      let energySum = 0
      for (let bin = minBin; bin <= maxBin; bin++) {
        const cur = freqData[bin]
        energySum += cur
        const diff = cur - prevFreq[bin]
        if (diff > 0) {
          flux += bin <= lowEndBin ? diff * 2.0 : diff * 0.65
        }
        prevFreq[bin] = cur
      }

      const avgEnergy = energySum / Math.max(1, maxBin - minBin + 1)
      if (avgEnergy > maxObservedEnergy) maxObservedEnergy = avgEnergy
      const level = Math.min(1, avgEnergy / 90)
      const now = performance.now()
      samples.push({ tMs: now, flux })

      const elapsed = now - startWall
      options.onProgress?.(Math.min(1, elapsed / durationMs), level)
      if (elapsed >= durationMs) {
        finish()
      }
    }, 16)
  })
}
