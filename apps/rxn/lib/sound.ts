/**
 * The short sound of a fill (the gear's «Sound on fills»): two soft notes made by the browser itself, no file to
 * load — up for a buy, down for a sell. Quiet, once per fill, nothing if the browser has no sound.
 */

let ctx: AudioContext | null = null;

export function fillSound(side: 'buy' | 'sell'): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    const notes = side === 'buy' ? [660, 880] : [880, 660];
    notes.forEach((hz, i) => {
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = hz;
      const at = now + i * 0.09;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.08, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(at);
      osc.stop(at + 0.18);
    });
  } catch {
    /* No sound in this browser: the fill shows on screen all the same. */
  }
}
