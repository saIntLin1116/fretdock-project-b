import { Soundfont } from 'smplr'
import type { RhythmEvent } from './rhythms'
import type { DrumPiece } from './backingTrack'

export type InstrumentId =
  | 'acoustic_guitar_steel'
  | 'acoustic_guitar_nylon'
  | 'electric_piano_1'
  | 'electric_guitar_jazz'
  | 'electric_guitar_clean'
  | 'overdriven_guitar'
  | 'distortion_guitar'
  | 'electric_guitar_muted'
  | 'acoustic_grand_piano'
  | 'pad_2_warm'

export type AudioStatus = 'idle' | 'loading' | 'ready' | 'fallback'

export interface InteractiveNoteHandle {
  slideTo(targetMidi: number, glideSec?: number): void
  stop(quickTap?: boolean): void
}

class GuitarAudioEngine {
  private ctx: AudioContext | null = null
  private instruments = new Map<InstrumentId, Soundfont>()
  private loadingPromises = new Map<InstrumentId, Promise<Soundfont | null>>()
  private currentInstrument: InstrumentId = 'acoustic_guitar_steel'
  private sustainScale = 0.72
  private globalMuted = false
  private statusListeners = new Set<(status: AudioStatus) => void>()
  private status: AudioStatus = 'idle'

  setGlobalMuted(muted: boolean): void {
    this.globalMuted = muted
  }

  getGlobalMuted(): boolean {
    return this.globalMuted
  }

  setSustainScale(scale: number): void {
    if (!Number.isFinite(scale)) return
    this.sustainScale = Math.min(1.4, Math.max(0.35, scale))
  }

  getSustainScale(): number {
    return this.sustainScale
  }

  private getContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new AudioCtx()
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  private setStatus(next: AudioStatus) {
    this.status = next
    this.statusListeners.forEach((cb) => cb(next))
  }

  subscribe(cb: (status: AudioStatus) => void): () => void {
    this.statusListeners.add(cb)
    cb(this.status)
    return () => {
      this.statusListeners.delete(cb)
    }
  }

  async setInstrument(id: InstrumentId): Promise<void> {
    this.currentInstrument = id
    await this.ensureLoaded(id)
  }

  private async ensureLoaded(id: InstrumentId): Promise<Soundfont | null> {
    const cached = this.instruments.get(id)
    if (cached) {
      this.setStatus('ready')
      return cached
    }

    const inflight = this.loadingPromises.get(id)
    if (inflight) return inflight

    const ctx = this.getContext()
    this.setStatus('loading')

    const promise = (async () => {
      try {
        const sf = new Soundfont(ctx, { instrument: id, volume: 100 })
        await sf.load
        this.instruments.set(id, sf)
        if (this.currentInstrument === id) {
          this.setStatus('ready')
        }
        return sf
      } catch {
        if (this.currentInstrument === id) {
          this.setStatus('fallback')
        }
        return null
      } finally {
        this.loadingPromises.delete(id)
      }
    })()

    this.loadingPromises.set(id, promise)
    return promise
  }

  /** Warm, plucked Web Audio fallback when soundfont CDN is unavailable or still loading */
  private playSynthNote(midi: number, delaySec = 0, durationSec = 1.6) {
    const ctx = this.getContext()
    const startTime = ctx.currentTime + delaySec
    const freq = 440 * Math.pow(2, (midi - 69) / 12)

    const osc1 = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()

    osc1.type = 'triangle'
    osc2.type = 'sine'
    osc1.frequency.setValueAtTime(freq, startTime)
    osc2.frequency.setValueAtTime(freq * 2, startTime)

    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(Math.min(freq * 6, 4500), startTime)
    filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.5, 420), startTime + durationSec)

    gain.gain.setValueAtTime(0.0001, startTime)
    gain.gain.linearRampToValueAtTime(0.18, startTime + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec)

    osc1.connect(filter)
    osc2.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)

    osc1.start(startTime)
    osc2.start(startTime)
    osc1.stop(startTime + durationSec + 0.05)
    osc2.stop(startTime + durationSec + 0.05)
  }

  async playNote(midi: number): Promise<void> {
    if (this.globalMuted) return
    const ctx = this.getContext()
    const sf = this.instruments.get(this.currentInstrument)
    const dur = Math.max(0.37, 0.72 * this.sustainScale)
    const decay = Math.max(0.17, Math.min(0.35, 0.29 * this.sustainScale))
    if (sf) {
      sf.start({ note: midi, velocity: 92, duration: dur, decayTime: decay })
      return
    }
    this.playSynthNote(midi, 0, dur)
    void this.ensureLoaded(this.currentInstrument)
    void ctx
  }

  private getSynthProfile(id: InstrumentId): {
    osc1: OscillatorType
    osc2: OscillatorType
    osc2Mult: number
    cutoffMult: number
    sustainGain: number
  } {
    switch (id) {
      case 'acoustic_guitar_nylon':
        return { osc1: 'triangle', osc2: 'sine', osc2Mult: 2, cutoffMult: 4.2, sustainGain: 0.11 }
      case 'electric_guitar_jazz':
        return { osc1: 'sine', osc2: 'triangle', osc2Mult: 2, cutoffMult: 3.2, sustainGain: 0.12 }
      case 'electric_guitar_clean':
        return { osc1: 'triangle', osc2: 'sawtooth', osc2Mult: 2, cutoffMult: 5.8, sustainGain: 0.1 }
      case 'overdriven_guitar':
        return { osc1: 'sawtooth', osc2: 'square', osc2Mult: 2, cutoffMult: 5.2, sustainGain: 0.1 }
      case 'distortion_guitar':
        return { osc1: 'sawtooth', osc2: 'square', osc2Mult: 1, cutoffMult: 6.4, sustainGain: 0.1 }
      case 'electric_guitar_muted':
        return { osc1: 'triangle', osc2: 'sine', osc2Mult: 2, cutoffMult: 2.6, sustainGain: 0.075 }
      case 'electric_piano_1':
        return { osc1: 'sine', osc2: 'triangle', osc2Mult: 3, cutoffMult: 4.5, sustainGain: 0.11 }
      case 'acoustic_grand_piano':
        return { osc1: 'triangle', osc2: 'sine', osc2Mult: 2, cutoffMult: 6.2, sustainGain: 0.1 }
      case 'pad_2_warm':
        return { osc1: 'sine', osc2: 'triangle', osc2Mult: 1, cutoffMult: 2.4, sustainGain: 0.13 }
      case 'acoustic_guitar_steel':
      default:
        return { osc1: 'triangle', osc2: 'sawtooth', osc2Mult: 2, cutoffMult: 5.5, sustainGain: 0.1 }
    }
  }

  /** Start an expressive interactive note using the active Soundfont instrument,
   *  with same-instrument subtle passing-fret slides, clear target/ending notes,
   *  and release/ring duration synced with the studio sustainScale setting. */
  startInteractiveNote(midi: number): InteractiveNoteHandle | null {
    if (this.globalMuted || !Number.isFinite(midi)) return null

    const ctx = this.getContext()
    const now = ctx.currentTime
    const instrumentId = this.currentInstrument
    const sf = this.instruments.get(instrumentId)
    const profile = this.getSynthProfile(instrumentId)

    // smplr's createDecayEnvelope does a linear ramp from 1 -> 0 over `decayTime` seconds
    // ONLY when `duration` is omitted from sf.start() (passing duration locks stopAt early!).
    const getReleaseSec = () => Math.max(0.19, Math.min(0.37, 0.31 * this.sustainScale))
    const getQuickTapRingSec = () => Math.max(0.29, 0.59 * this.sustainScale)

    if (!sf) {
      void this.ensureLoaded(instrumentId)
    }

    let currentMidi = midi
    let stopped = false
    let hasSlid = false
    let landedMidi: number | null = midi
    let landingTimer: ReturnType<typeof setTimeout> | null = null
    let activeSfStop: ((time?: number) => void) | null = null

    const stopActiveSf = (atTime = ctx.currentTime) => {
      if (!activeSfStop) return
      const stopPrev = activeSfStop
      activeSfStop = null
      try {
        stopPrev(atTime)
      } catch {
        // ignore already-stopped sample
      }
    }

    const startSoundfontNote = (
      targetMidi: number,
      velocity: number,
      durationSec?: number,
      decaySec = getReleaseSec(),
      lpfCutoffHz?: number,
    ) => {
      const liveSf = this.instruments.get(instrumentId)
      if (!liveSf) return false
      stopActiveSf(ctx.currentTime)
      activeSfStop = liveSf.start({
        note: targetMidi,
        velocity,
        ...(durationSec !== undefined ? { duration: durationSec } : {}),
        decayTime: decaySec,
        ...(lpfCutoffHz ? { lpfCutoffHz } : {}),
      })
      return true
    }

    // Fallback synth ONLY when Soundfont hasn't loaded yet (never mixed into Soundfont slides)
    let fallbackOsc1: OscillatorNode | null = null
    let fallbackOsc2: OscillatorNode | null = null
    let fallbackFilter: BiquadFilterNode | null = null
    let fallbackGain: GainNode | null = null

    const startFallbackSynth = (startMidi: number) => {
      const freq = 440 * Math.pow(2, (startMidi - 69) / 12)
      const osc1 = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()

      osc1.type = profile.osc1
      osc2.type = profile.osc2
      osc1.frequency.setValueAtTime(freq, now)
      osc2.frequency.setValueAtTime(freq * profile.osc2Mult, now)
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(Math.min(freq * profile.cutoffMult, 4800), now)

      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.linearRampToValueAtTime(profile.sustainGain * 1.5, now + 0.012)
      gain.gain.exponentialRampToValueAtTime(profile.sustainGain, now + 0.14)

      osc1.connect(filter)
      osc2.connect(filter)
      filter.connect(gain)
      gain.connect(ctx.destination)
      osc1.start(now)
      osc2.start(now)

      fallbackOsc1 = osc1
      fallbackOsc2 = osc2
      fallbackFilter = filter
      fallbackGain = gain
    }

    const stopFallbackSynth = (fadeSec: number) => {
      if (!fallbackGain || !fallbackOsc1 || !fallbackOsc2 || !fallbackFilter) return
      const t0 = ctx.currentTime
      fallbackGain.gain.cancelAndHoldAtTime(t0)
      fallbackGain.gain.exponentialRampToValueAtTime(0.0001, t0 + fadeSec)
      fallbackFilter.frequency.cancelAndHoldAtTime(t0)
      fallbackFilter.frequency.setTargetAtTime(280, t0, Math.max(0.018, fadeSec * 0.35))
      const o1 = fallbackOsc1
      const o2 = fallbackOsc2
      fallbackOsc1 = null
      fallbackOsc2 = null
      fallbackFilter = null
      fallbackGain = null
      try {
        o1.stop(t0 + fadeSec + 0.03)
        o2.stop(t0 + fadeSec + 0.03)
      } catch {
        // ignore
      }
    }

    // Play start note with the selected Soundfont instrument (omit duration so stop() fades cleanly!)
    const usedSf = startSoundfontNote(midi, 94)
    if (!usedSf) {
      startFallbackSynth(midi)
    }

    const articulateLandingNote = (targetMidi: number, isEndingRelease: boolean) => {
      if (stopped && !isEndingRelease) return
      landedMidi = targetMidi
      const rel = getReleaseSec()
      const liveSf = this.instruments.get(instrumentId)
      if (liveSf) {
        startSoundfontNote(
          targetMidi,
          isEndingRelease ? 78 : 86,
          isEndingRelease ? Math.max(0.08, 0.16 * this.sustainScale) : undefined,
          rel,
        )
        stopFallbackSynth(0.04)
      } else if (fallbackGain && fallbackFilter) {
        const at = ctx.currentTime
        const freq = 440 * Math.pow(2, (targetMidi - 69) / 12)
        fallbackFilter.frequency.cancelAndHoldAtTime(at)
        fallbackFilter.frequency.exponentialRampToValueAtTime(
          Math.min(freq * profile.cutoffMult, 4400),
          at + 0.025,
        )
        fallbackGain.gain.cancelAndHoldAtTime(at)
        fallbackGain.gain.linearRampToValueAtTime(profile.sustainGain * 1.2, at + 0.02)
      }
    }

    return {
      slideTo: (targetMidi, glideSec = 0.05) => {
        if (stopped || !Number.isFinite(targetMidi) || targetMidi === currentMidi) return
        currentMidi = targetMidi
        hasSlid = true
        landedMidi = null

        if (landingTimer) {
          clearTimeout(landingTimer)
          landingTimer = null
        }

        const liveSf = this.instruments.get(instrumentId)
        if (liveSf) {
          // Pure same-instrument subtle passing ghost note (soft velocity + warm lowpass, no synth bleed!)
          startSoundfontNote(targetMidi, 24, undefined, 0.05, 1300)
          stopFallbackSynth(0.03)
        } else if (fallbackOsc1 && fallbackOsc2 && fallbackFilter && fallbackGain) {
          const at = ctx.currentTime
          const duration = Math.max(0.018, glideSec)
          const targetFrequency = 440 * Math.pow(2, (targetMidi - 69) / 12)
          fallbackOsc1.frequency.cancelAndHoldAtTime(at)
          fallbackOsc1.frequency.exponentialRampToValueAtTime(Math.max(targetFrequency, 1), at + duration)
          fallbackOsc2.frequency.cancelAndHoldAtTime(at)
          fallbackOsc2.frequency.exponentialRampToValueAtTime(
            Math.max(targetFrequency * profile.osc2Mult, 1),
            at + duration,
          )
          fallbackFilter.frequency.cancelAndHoldAtTime(at)
          fallbackFilter.frequency.setTargetAtTime(
            Math.min(Math.max(targetFrequency * 1.8, 380), 1400),
            at,
            0.02,
          )
          fallbackGain.gain.cancelAndHoldAtTime(at)
          fallbackGain.gain.setTargetAtTime(profile.sustainGain * 0.35, at, 0.015)
        }

        // Once the finger settles on a target fret for ~75ms, clearly articulate the target note
        landingTimer = setTimeout(() => {
          landingTimer = null
          if (!stopped) {
            articulateLandingNote(currentMidi, false)
          }
        }, 75)
      },
      stop: (quickTap = false) => {
        if (stopped) return
        stopped = true
        if (landingTimer) {
          clearTimeout(landingTimer)
          landingTimer = null
        }

        const at = ctx.currentTime
        const rel = getReleaseSec()

        // If lifted right at the end of a slide before settling, articulate the ending note clearly
        if (hasSlid && landedMidi !== currentMidi) {
          articulateLandingNote(currentMidi, true)
          stopFallbackSynth(rel)
          return
        }

        if (activeSfStop) {
          stopActiveSf(quickTap ? at + getQuickTapRingSec() : at)
        }

        stopFallbackSynth(quickTap ? getQuickTapRingSec() + rel : rel)
      },
    }
  }

  async strumChord(
    midiNotes: number[],
    options: { strumMs?: number; arpeggio?: boolean; durationSec?: number } = {},
  ): Promise<void> {
    if (this.globalMuted || midiNotes.length === 0) return
    const ctx = this.getContext()
    const gapSec = (options.arpeggio ? 115 : (options.strumMs ?? 24)) / 1000
    const sf = this.instruments.get(this.currentInstrument)

    if (sf) {
      const now = ctx.currentTime + 0.01
      midiNotes.forEach((midi, idx) => {
        sf.start({
          note: midi,
          time: now + idx * gapSec,
          velocity: Math.max(72, 96 - idx * 3),
          duration: options.durationSec ?? (options.arpeggio ? 1.5 : 1.25) * this.sustainScale,
        })
      })
      return
    }

    // Immediate fallback so first click never feels silent while soundfont loads
    midiNotes.forEach((midi, idx) => {
      this.playSynthNote(midi, idx * gapSec, options.durationSec ?? 1.15 * this.sustainScale)
    })
    void this.ensureLoaded(this.currentInstrument)
  }

  /** Crisp Web Audio woodblock metronome click (accented on downbeat) */
  playMetronomeClick(isAccent = false, volume = 1.0): void {
    if (this.globalMuted) return
    const ctx = this.getContext()
    const now = ctx.currentTime + 0.004
    const vol = Math.max(0.05, Math.min(2.5, volume))
    const peakGain = Math.min(0.95, (isAccent ? 0.42 : 0.26) * vol)
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'triangle'
    osc.frequency.setValueAtTime(isAccent ? 1520 : 1040, now)
    osc.frequency.exponentialRampToValueAtTime(isAccent ? 760 : 520, now + 0.032)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.052)
  }

  /** Synthesized studio drum hit (kick, snare, hi-hat, open hat, ride, wood rim, clap) */
  playDrumHit(piece: DrumPiece, velocity = 0.8): void {
    if (this.globalMuted) return
    const ctx = this.getContext()
    const now = ctx.currentTime + 0.005
    const v = Math.max(0.1, Math.min(1, velocity))

    if (piece === 'kick') {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(145, now)
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11)
      gain.gain.setValueAtTime(0.001, now)
      gain.gain.linearRampToValueAtTime(0.48 * v, now + 0.005)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.26)
      return
    }

    if (piece === 'rim') {
      // Authentic wooden cross-stick / rimshot for Bossa Nova & Neo-Soul (no electronic beep)
      const clickDur = 0.022
      const clickBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * clickDur), ctx.sampleRate)
      const clickData = clickBuf.getChannelData(0)
      for (let i = 0; i < clickData.length; i++) {
        clickData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (clickData.length * 0.28))
      }
      const noise = ctx.createBufferSource()
      noise.buffer = clickBuf
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(1550, now)
      bp.Q.setValueAtTime(3.2, now)
      const nGain = ctx.createGain()
      nGain.gain.setValueAtTime(0.55 * v, now)
      nGain.gain.exponentialRampToValueAtTime(0.001, now + clickDur)
      noise.connect(bp)
      bp.connect(nGain)
      nGain.connect(ctx.destination)
      noise.start(now)
      noise.stop(now + clickDur + 0.005)

      // Subtle short wooden shell knock (~420Hz, 18ms)
      const wood = ctx.createOscillator()
      const wGain = ctx.createGain()
      wood.type = 'sine'
      wood.frequency.setValueAtTime(440, now)
      wood.frequency.exponentialRampToValueAtTime(320, now + 0.015)
      wGain.gain.setValueAtTime(0.16 * v, now)
      wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.02)
      wood.connect(wGain)
      wGain.connect(ctx.destination)
      wood.start(now)
      wood.stop(now + 0.025)
      return
    }

    if (piece === 'clap') {
      // Multi-tap layered handclap for Synth Pop / Funk / Disco
      const taps = [0, 0.011, 0.023]
      for (let tIdx = 0; tIdx < taps.length; tIdx++) {
        const tapTime = now + taps[tIdx]
        const dur = tIdx === taps.length - 1 ? 0.14 : 0.03
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
        const d = buf.getChannelData(0)
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
        const src = ctx.createBufferSource()
        src.buffer = buf
        const bp = ctx.createBiquadFilter()
        bp.type = 'bandpass'
        bp.frequency.setValueAtTime(1250, tapTime)
        bp.Q.setValueAtTime(1.1, tapTime)
        const g = ctx.createGain()
        g.gain.setValueAtTime((tIdx === taps.length - 1 ? 0.24 : 0.16) * v, tapTime)
        g.gain.exponentialRampToValueAtTime(0.001, tapTime + dur)
        src.connect(bp)
        bp.connect(g)
        g.connect(ctx.destination)
        src.start(tapTime)
        src.stop(tapTime + dur + 0.01)
      }
      return
    }

    // Noise-based percussion: snare, hi-hat, open_hat, ride
    const dur =
      piece === 'ride'
        ? 0.28
        : piece === 'open_hat'
          ? 0.22
          : piece === 'snare'
            ? 0.17
            : 0.055
    const bufSize = Math.floor(ctx.sampleRate * dur)
    const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < bufSize; i++) {
      data[i] = Math.random() * 2 - 1
    }

    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()

    if (piece === 'snare') {
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(1950, now)
      filter.Q.setValueAtTime(0.85, now)
      gain.gain.setValueAtTime(0.28 * v, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur)
      // Snare body tone
      const body = ctx.createOscillator()
      const bGain = ctx.createGain()
      body.type = 'triangle'
      body.frequency.setValueAtTime(195, now)
      body.frequency.exponentialRampToValueAtTime(118, now + 0.07)
      bGain.gain.setValueAtTime(0.2 * v, now)
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095)
      body.connect(bGain)
      bGain.connect(ctx.destination)
      body.start(now)
      body.stop(now + 0.105)
    } else if (piece === 'ride') {
      filter.type = 'highpass'
      filter.frequency.setValueAtTime(5200, now)
      gain.gain.setValueAtTime(0.13 * v, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur)
    } else if (piece === 'open_hat') {
      filter.type = 'highpass'
      filter.frequency.setValueAtTime(6400, now)
      gain.gain.setValueAtTime(0.15 * v, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur)
    } else {
      // Closed hi-hat
      filter.type = 'highpass'
      filter.frequency.setValueAtTime(7500, now)
      gain.gain.setValueAtTime(0.14 * v, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur)
    }

    noise.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)
    noise.start(now)
    noise.stop(now + dur + 0.01)
  }

  /** Warm electric/synth bass note with full musical sustain plateau */
  playBassNote(midi: number, durationSec = 1.1, velocity = 0.88): void {
    if (this.globalMuted) return
    const ctx = this.getContext()
    const now = ctx.currentTime + 0.006
    const freq = 440 * Math.pow(2, (midi - 69) / 12)
    const dur = Math.max(0.2, Math.min(durationSec, 4.0))

    const osc1 = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    const osc3 = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()

    osc1.type = 'triangle'
    osc2.type = 'sine'
    osc3.type = 'sawtooth'
    osc1.frequency.setValueAtTime(freq, now)
    osc2.frequency.setValueAtTime(freq * 0.5, now)
    osc3.frequency.setValueAtTime(freq, now)

    const osc3Gain = ctx.createGain()
    osc3Gain.gain.setValueAtTime(0.18, now)

    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(Math.min(freq * 5.2, 1100), now)
    filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 2.2, 260), now + dur * 0.75)

    // Proper ADSR envelope: punchy attack -> warm sustained plateau -> smooth release
    const peak = 0.3 * velocity
    const sustainLevel = peak * 0.78
    const sustainEnd = now + Math.max(0.08, dur * 0.76)

    gain.gain.setValueAtTime(0.001, now)
    gain.gain.linearRampToValueAtTime(peak, now + 0.014)
    gain.gain.linearRampToValueAtTime(sustainLevel, now + Math.min(0.09, dur * 0.25))
    gain.gain.setValueAtTime(sustainLevel, sustainEnd)
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur)

    osc1.connect(filter)
    osc2.connect(filter)
    osc3.connect(osc3Gain)
    osc3Gain.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)

    osc1.start(now)
    osc2.start(now)
    osc3.start(now)
    osc1.stop(now + dur + 0.05)
    osc2.stop(now + dur + 0.05)
    osc3.stop(now + dur + 0.05)
  }

  /** Execute a single rhythm stroke event (down, up, mute chuck, bass, pluck, or arpeggio pick) */
  playRhythmEvent(midiNotes: number[], event: RhythmEvent, beatSec: number): void {
    if (this.globalMuted || midiNotes.length === 0) return
    const ctx = this.getContext()
    const sf = this.instruments.get(this.currentInstrument)
    const now = ctx.currentTime + 0.008
    const durSec = Math.max(0.06, event.durationBeats * beatSec * this.sustainScale)
    const vel = Math.round(Math.min(115, Math.max(35, event.intensity * 96)))

    const triggerList = (
      notes: number[],
      staggerSec: number,
      noteDur: number,
      velocity: number,
    ) => {
      if (sf) {
        notes.forEach((midi, idx) => {
          sf.start({
            note: midi,
            time: now + idx * staggerSec,
            velocity: Math.max(30, velocity - idx * 2),
            duration: noteDur,
          })
        })
      } else {
        notes.forEach((midi, idx) => {
          this.playSynthNote(midi, idx * staggerSec, Math.min(noteDur, 1.5))
        })
        void this.ensureLoaded(this.currentInstrument)
      }
    }

    switch (event.action) {
      case 'down':
        triggerList(midiNotes, 0.02, durSec, vel)
        break
      case 'up': {
        // Upstrokes naturally catch the top 3-4 strings from high to low
        const top = midiNotes.slice(-Math.min(4, midiNotes.length)).reverse()
        triggerList(top, 0.016, durSec, Math.round(vel * 0.85))
        break
      }
      case 'mute': {
        // Short percussive muted chuck on middle/upper strings
        const top = midiNotes.slice(-Math.min(4, midiNotes.length))
        triggerList(top, 0.008, 0.055, Math.round(vel * 0.55))
        break
      }
      case 'bass':
        triggerList([midiNotes[0]], 0, durSec, vel)
        break
      case 'pluck': {
        // Simultaneous fingerstyle pinch (upper 3-4 strings, or all if <=4)
        const target =
          midiNotes.length > 4 ? midiNotes.slice(1) : midiNotes
        triggerList(target, 0.005, durSec, vel)
        break
      }
      case 'arp': {
        const idx = (event.arpIndex ?? 0) % midiNotes.length
        triggerList([midiNotes[idx]], 0, durSec, vel)
        break
      }
    }
  }
}

export const audioEngine = new GuitarAudioEngine()
