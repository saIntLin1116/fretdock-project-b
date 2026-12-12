import { Soundfont } from 'smplr'
import type { RhythmEvent } from './rhythms'
import type { DrumPiece } from './backingTrack'

export type InstrumentId =
  | 'acoustic_guitar_steel'
  | 'acoustic_guitar_nylon'
  | 'electric_piano_1'
  | 'electric_guitar_jazz'
  | 'electric_guitar_clean'
  | 'electric_guitar_muted'
  | 'acoustic_grand_piano'
  | 'pad_2_warm'

export type AudioStatus = 'idle' | 'loading' | 'ready' | 'fallback'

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
    if (sf) {
      sf.start({ note: midi, velocity: 92, duration: 1.8 })
      return
    }
    this.playSynthNote(midi, 0, 1.4)
    void this.ensureLoaded(this.currentInstrument)
    void ctx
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
