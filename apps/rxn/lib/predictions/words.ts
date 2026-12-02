/**
 * The Predictions tab's words in a language: its `t` and its formats, as a page hands them to the pure functions
 * here (`untilWords`, `chanceNote`…). Without them those speak English — the dictionary's source — so the Node tests and
 * any caller with no page read the same words the English site shows. Pure (relative imports only).
 */
import { formatOf, type Format } from '../../i18n/format.ts';
import predictions from '../../i18n/messages/en/predictions.ts';
import type { Messages } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';

export type Say = T<'predictions'>;
export type Words = Readonly<{ t: Say; f: Format }>;

/** English: the source. Only this namespace is read, so a module of the tab carries no other page's words. */
export const ENGLISH: Words = { t: translator('en', { predictions } as unknown as Messages, 'predictions'), f: formatOf('en') };
