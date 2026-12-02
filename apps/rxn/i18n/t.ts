/**
 * `t()`: a namespace's words in a language, with values in. The same function on the server
 * (`i18n/server.ts` `getT`) and in the browser (`i18n/client.tsx` `useT`). Pure (relative imports only).
 */
import { DEFAULT_LOCALE, LOCALE_INFO, type Locale } from './config.ts';
import { format, type Values } from './icu.ts';
import type { Messages, Namespace } from './messages/index.ts';

/** Every key of a namespace, dotted: `'notFound.title'`. */
export type Key<T> = { [K in keyof T & string]: T[K] extends string ? K : `${K}.${Key<T[K]>}` }[keyof T & string];

export type T<N extends Namespace> = (key: Key<Messages[N]>, values?: Values) => string;

function lookup(tree: unknown, key: string): string | undefined {
  let node = tree;
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

/**
 * `t` for `namespace` of `messages` (the language's whole dictionary). A key the language lacks says `fallback`'s
 * (English's) words; with none — in the browser, which never carries English beside another language — the key itself.
 * A live language lacks none: the build's types and the tests see to it.
 */
export function translator<N extends Namespace>(locale: Locale, messages: Messages, namespace: N, fallback?: Messages): T<N> {
  const intl = LOCALE_INFO[locale].intl;
  return (key, values) => {
    const own = lookup(messages[namespace], key);
    if (own !== undefined) return format(own, values, intl);
    const source = fallback && lookup(fallback[namespace], key);
    if (source === undefined || source === '') return `${namespace}.${key}`;
    return format(source, values, LOCALE_INFO[DEFAULT_LOCALE].intl);
  };
}
