'use client';

/**
 * The order book's Web Audio synthesizer (RXN Pro Desk v3): zero external audio files, zero latency,
 * with master volume scaling (0–100%).
 * - `densityTone`: higher chime when a large wall appears, softer low tone when a signalled wall pulls/breaks.
 * - `tapeTone`: subtle percussive print ping scaled by side and intensity (throttled cleanly).
 * - `levelTone`: double chime when price touches a user-placed or synced chart signal level.
 * - `fillTone`: crisp confirmation chime on order fill / position close.
 */
let audio: AudioContext | null = null;
let lastDensityAt = 0;
let lastTapeAt = 0;
let lastLevelAt = 0;
let lastFillAt = 0;

const DENSITY_GAP_MS = 250;
const TAPE_GAP_MS = 95;
const LEVEL_GAP_MS = 1_200;
const FILL_GAP_MS = 180;

function volScale(volume = 75): number {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(volume) ? volume : 75));
  return clamped / 100;
}

function ctx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    return audio;
  } catch {
    return null;
  }
}

export function densityTone(kind: 'appeared' | 'gone', test = false, volume = 75): void {
  const v = volScale(volume);
  if (v <= 0 || typeof window === 'undefined' || (document.hidden && !test)) return;
  const now = performance.now();
  if (!test && now - lastDensityAt < DENSITY_GAP_MS) return;
  lastDensityAt = now;
  const c = ctx();
  if (!c) return;
  try {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = kind === 'appeared' ? 880 : 520;
    gain.gain.setValueAtTime(0.0001, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.1 * v), c.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.14);
    osc.connect(gain).connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + 0.16);
  } catch {
    /* Audio unavailable. */
  }
}

/** Tactile market-print click/chime: buy is bright emerald tone, sell is warm lower tone; intensity 0..1 scales pitch & gain. */
export function tapeTone(side: 'buy' | 'sell', intensity: number, volume = 75): void {
  const v = volScale(volume);
  if (v <= 0 || typeof window === 'undefined' || document.hidden) return;
  const now = performance.now();
  if (now - lastTapeAt < TAPE_GAP_MS) return;
  lastTapeAt = now;
  const c = ctx();
  if (!c) return;
  try {
    const k = Math.max(0, Math.min(1, intensity));
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    const baseFreq = side === 'buy' ? 620 + k * 520 : 390 - k * 140;
    osc.frequency.setValueAtTime(baseFreq, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * (side === 'buy' ? 1.12 : 0.88), c.currentTime + 0.065);
    const peak = Math.max(0.0002, (0.025 + k * 0.065) * v);
    gain.gain.setValueAtTime(0.0001, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(peak, c.currentTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.075);
    osc.connect(gain).connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + 0.085);
  } catch {
    /* Audio unavailable. */
  }
}

/** Crisp dual-pulse alert when price reaches a signal level on the ladder. */
export function levelTone(test = false, volume = 75): void {
  const v = volScale(volume);
  if (v <= 0 || typeof window === 'undefined' || (document.hidden && !test)) return;
  const now = performance.now();
  if (!test && now - lastLevelAt < LEVEL_GAP_MS) return;
  lastLevelAt = now;
  const c = ctx();
  if (!c) return;
  try {
    for (const [offset, freq] of [
      [0, 1046],
      [0.09, 1318],
    ] as const) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t0 = c.currentTime + offset;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.085 * v), t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
      osc.connect(gain).connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    }
  } catch {
    /* Audio unavailable. */
  }
}

/** Crisp tactile confirmation bell when a limit fills or position opens/closes. */
export function fillTone(kind: 'fill' | 'close' = 'fill', test = false, volume = 75): void {
  const v = volScale(volume);
  if (v <= 0 || typeof window === 'undefined' || (document.hidden && !test)) return;
  const now = performance.now();
  if (!test && now - lastFillAt < FILL_GAP_MS) return;
  lastFillAt = now;
  const c = ctx();
  if (!c) return;
  try {
    const notes: readonly (readonly [number, number])[] =
      kind === 'close'
        ? [
            [0, 659],
            [0.07, 523],
          ]
        : [
            [0, 587],
            [0.065, 880],
          ];
    for (const [offset, freq] of notes) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t0 = c.currentTime + offset;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.1 * v), t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
      osc.connect(gain).connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + 0.13);
    }
  } catch {
    /* Audio unavailable. */
  }
}
