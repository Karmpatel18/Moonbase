export type SoundEffectKind = 'insult' | 'wave' | 'laugh' | 'point' | 'sparkle';

let audioCtx: AudioContext | null = null;
let insultBuffer: AudioBuffer | null = null;
let insultLoading: Promise<void> | null = null;
let fallbackAudio: HTMLAudioElement | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) {
      audioCtx = new Ctor();
    }
  }
  return audioCtx;
}

async function preloadInsultBuffer(): Promise<void> {
  const ctx = getCtx();
  if (!ctx || insultBuffer) return;
  if (!insultLoading) {
    insultLoading = (async () => {
      try {
        const res = await fetch('/faaa.mp3');
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        insultBuffer = await ctx.decodeAudioData(arr.slice(0));
      } catch {
        // Fallback to HTMLAudioElement if decodeAudioData fails
      }
    })();
  }
  await insultLoading;
}

export async function unlockSoundEngine(): Promise<void> {
  const ctx = getCtx();
  if (ctx && ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // Ignore resume error
    }
  }
  if (!fallbackAudio && typeof Audio !== 'undefined') {
    fallbackAudio = new Audio('/faaa.mp3');
    fallbackAudio.preload = 'auto';
  }
  void preloadInsultBuffer();
}

export function playInsultSound(): void {
  const ctx = getCtx();
  if (ctx && insultBuffer) {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    try {
      const src = ctx.createBufferSource();
      src.buffer = insultBuffer;
      const gain = ctx.createGain();
      gain.gain.value = 0.95;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0);
      return;
    } catch {
      // Fall through to HTMLAudioElement
    }
  }

  // Reliable HTMLAudioElement fallback (creates fresh element if needed so overlapping/cold plays work)
  try {
    const el = new Audio('/faaa.mp3');
    el.volume = 1;
    void el.play().catch(() => {});
  } catch {
    // Audio unavailable
  }
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'sine',
  peakGain = 0.16
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.02, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playEmoteSound(emote: 'wave' | 'laugh' | 'point' | 'sparkle'): void {
  const ctx = getCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  if (emote === 'wave') {
    // Friendly rising two-note greeting chime
    playTone(ctx, 523.25, 587.33, 0, 0.12, 'sine', 0.16);
    playTone(ctx, 659.25, 783.99, 0.11, 0.18, 'sine', 0.16);
  } else if (emote === 'laugh') {
    // Playful bouncy chuckle cadence ("ha-ha-ha-ha!")
    playTone(ctx, 420, 520, 0, 0.08, 'triangle', 0.18);
    playTone(ctx, 480, 580, 0.09, 0.08, 'triangle', 0.18);
    playTone(ctx, 440, 540, 0.18, 0.08, 'triangle', 0.16);
    playTone(ctx, 520, 660, 0.27, 0.12, 'triangle', 0.18);
  } else if (emote === 'point') {
    // Crisp ping/callout blip
    playTone(ctx, 880, 1244.51, 0, 0.09, 'sine', 0.18);
    playTone(ctx, 1174.66, 1174.66, 0.08, 0.08, 'triangle', 0.12);
  } else if (emote === 'sparkle') {
    // Shimmering crystalline arpeggio
    const notes = [783.99, 987.77, 1174.66, 1567.98, 1975.53];
    notes.forEach((f, i) => {
      playTone(ctx, f, f * 1.03, i * 0.055, 0.18, 'sine', 0.12);
    });
  }
}

export function playSoundEffect(kind: SoundEffectKind): void {
  if (kind === 'insult') {
    playInsultSound();
  } else {
    playEmoteSound(kind);
  }
}
