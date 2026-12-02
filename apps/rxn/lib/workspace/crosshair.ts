import type { LinkColor } from './contract.ts';

/**
 * The crosshair a link group's charts share on this page: the chart under the pointer says the bar's time, the others of
 * the colour light the same moment — whatever their intervals (5 minutes, an hour, a day). One channel a colour, made
 * when a chart of it first asks. The shape is the core chart's own `crosshair.channel`.
 */

export type CrosshairAt = Readonly<{ t: number; from: string }>;

export type CrosshairChannel = Readonly<{
  get: () => CrosshairAt | null;
  last: () => CrosshairAt | null;
  set: (t: number | null, from: string) => void;
  subscribe: (listener: (at: CrosshairAt | null) => void) => () => void;
}>;

/** A crosshair channel: where it stands, where it last stood, and who hears it move. */
export function crosshairChannel(): CrosshairChannel {
  let now: CrosshairAt | null = null;
  let last: CrosshairAt | null = null;
  const listeners = new Set<(at: CrosshairAt | null) => void>();
  return {
    get: () => now,
    last: () => last,
    set: (t, from) => {
      const next = t === null || !Number.isFinite(t) ? null : { t, from };
      if (next === null && now?.from !== from) return;
      if (next && now && next.t === now.t && next.from === now.from) return;
      now = next;
      if (next) last = next;
      for (const listener of [...listeners]) listener(now);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const channels = new Map<LinkColor, CrosshairChannel>();

/** The page's crosshair of a link colour. */
export function linkCrosshair(link: LinkColor): CrosshairChannel {
  let channel = channels.get(link);
  if (!channel) {
    channel = crosshairChannel();
    channels.set(link, channel);
  }
  return channel;
}
