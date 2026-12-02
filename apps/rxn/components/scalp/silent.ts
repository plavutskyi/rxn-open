import type { ChartSource } from '../../lib/chart/contract.ts';

/** What a source sends over time: the silent source answers each with nothing. */
const STREAMS = new Set<PropertyKey>(['subscribe', 'subscribeBook', 'subscribeTrades', 'subscribePerp', 'subscribeSeries']);
const silent = new WeakMap<ChartSource, ChartSource>();

/**
 * A source that hears nothing: the same instrument and the same reads of what is kept, but every stream answered with
 * nothing and no book read. A pinned market's book and tape stay drawn on it while the page is hidden — so
 * their step, units and fields stay as the person left them — and ask the venue for nothing until the page is seen again.
 */
export function silentSource(source: ChartSource): ChartSource {
  let quiet = silent.get(source);
  if (!quiet) {
    quiet = new Proxy(source, {
      get(target, key) {
        if (STREAMS.has(key)) return () => () => {};
        if (key === 'book') return async () => null;
        const value = Reflect.get(target, key, target) as unknown;
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    silent.set(source, quiet);
  }
  return quiet;
}
