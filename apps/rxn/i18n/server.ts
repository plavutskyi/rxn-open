/**
 * The words on the server: a page knows its language from its address (`app/<lang>`, or the English root
 * `app/(site)`) and hands it down — nothing reads the request, so a page built once stays built once.
 *
 *   const t = getT(locale, 'common');
 *   t('notFound.heading');
 */
import type { Locale } from './config.ts';
import { formatOf, type Format } from './format.ts';
import { en, messagesOf, type Namespace } from './messages/index.ts';
import { translator, type T } from './t.ts';

export function getT<N extends Namespace>(locale: Locale, namespace: N): T<N> {
  return translator(locale, messagesOf(locale), namespace, en);
}

export function getFormat(locale: Locale): Format {
  return formatOf(locale);
}
