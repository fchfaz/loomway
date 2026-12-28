const SOUND_KEY = 'loomway-sound'

let audioCtx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!audioCtx) audioCtx = new Ctor()
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

function tone(freq: number, duration: number, startOffset = 0, type: OscillatorType = 'sine', gain = 0.08) {
  const ctx = getCtx()
  if (!ctx) return
  const now = ctx.currentTime + startOffset
  const osc = ctx.createOscillator()
  const vol = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, now)
  vol.gain.setValueAtTime(0.0001, now)
  vol.gain.exponentialRampToValueAtTime(gain, now + 0.015)
  vol.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  osc.connect(vol)
  vol.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + duration + 0.02)
}

export function getSavedSoundEnabled(): boolean {
  try {
    const val = window.localStorage.getItem(SOUND_KEY)
    return val !== '0'
  } catch {
    return true
  }
}

export function saveSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_KEY, enabled ? '1' : '0')
  } catch {
    // ignore storage errors
  }
}

export function playCue(cue: 'open' | 'tick' | 'reveal' | 'finish' | 'submit'): void {
  try {
    if (cue === 'open') {
      tone(523.25, 0.14, 0, 'triangle', 0.09)
      tone(659.25, 0.18, 0.09, 'triangle', 0.09)
    } else if (cue === 'tick') {
      tone(880, 0.06, 0, 'sine', 0.05)
    } else if (cue === 'reveal') {
      tone(523.25, 0.16, 0, 'triangle', 0.07)
      tone(659.25, 0.16, 0.06, 'triangle', 0.07)
      tone(783.99, 0.28, 0.12, 'triangle', 0.08)
    } else if (cue === 'finish') {
      tone(523.25, 0.18, 0, 'triangle', 0.09)
      tone(659.25, 0.18, 0.1, 'triangle', 0.09)
      tone(783.99, 0.18, 0.2, 'triangle', 0.09)
      tone(1046.5, 0.42, 0.3, 'triangle', 0.1)
    } else if (cue === 'submit') {
      tone(600, 0.08, 0, 'sine', 0.05)
    }
  } catch {
    // audio playback is optional
  }
}
