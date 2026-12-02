/**
 * The account's mode in the page's words: on rxn.gg/portfolio a card — the mode's name, what it means for the
 * margin in one sentence, and one tap away the mode's facts and what each other mode would change; at the ticket's foot
 * the name, with its sentence behind the «i». Every fact is the engine's (`engine/account-mode.ts`), every word the
 * page's language (`i18n/messages/<lang>/mode.ts`). No advice to switch, no word on which mode is better.
 *
 * The ticket reads the mode on its own (`readModeOf`): the terminal's store keeps only where the margin sits, standard or
 * unified, and a portfolio-margin account is unified there.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { MODE_FACTS, otherModes, parseAccountKind, type AccountKind, type AccountModeRead, type ModeChange } from '../../engine/account-mode.ts';
import { LOCALE_INFO, type Locale } from '../../i18n/config.ts';
import type { Messages } from '../../i18n/messages/index.ts';
import modeEn from '../../i18n/messages/en/mode.ts';
import { translator, type T } from '../../i18n/t.ts';
import { HL } from '../network.ts';
import { hlFetch } from '../market/info.ts';

/** Hyperliquid's own page on its modes: where a person reads them in full. */
export const MODE_DOCS = 'https://hyperliquid.gitbook.io/hyperliquid-docs/trading/account-abstraction-modes';

export type ModeLang = Readonly<{ t: T<'mode'>; locale: Locale }>;
export const ENGLISH: ModeLang = { t: translator('en', { mode: modeEn } as unknown as Messages, 'mode'), locale: 'en' };

export type ModeRow = Readonly<{ key: 'venues' | 'liquidation' | 'actions' | 'limits'; label: string; value: string }>;
export type OtherMode = Readonly<{ kind: AccountKind; name: string; lines: readonly string[] }>;
export type ModeView = Readonly<{ kind: AccountKind | 'other'; name: string; means: string; rows: readonly ModeRow[]; others: readonly OtherMode[] }>;

/**
 * What the page says of `mode`. The rows are the mode's own facts, a mode RXN does not describe has none; each other mode
 * says what it would change, as its own facts (`modeChanges`), and its one sentence when nothing it changes can be said.
 */
export function modeView(mode: AccountModeRead, lang: ModeLang = ENGLISH): ModeView {
  const intl = LOCALE_INFO[lang.locale].intl;
  const { t } = lang;
  const ratio = (r: number) => new Intl.NumberFormat(intl, { style: 'percent', maximumFractionDigits: 1 }).format(r);
  const count = (n: number) => new Intl.NumberFormat(intl).format(n);
  const nameOf = (kind: AccountKind) => t(`name.${kind}`);
  const meansOf = (kind: AccountKind) => t(`means.${kind}`);

  const lineOf = (kind: AccountKind, change: ModeChange): string => {
    const f = MODE_FACTS[kind];
    switch (change) {
      case 'money':
        return t(`change.money.${f.money}`);
      case 'collateral':
        return t(f.collateral.length ? 'change.collateral.some' : 'change.collateral.none');
      case 'liquidation':
        return f.liquidation?.by === 'account' ? t('change.liquidation.account', { ratio: ratio(f.liquidation.ratio) }) : t('change.liquidation.venue');
      case 'actions':
        return f.actionsADay === null ? t('change.actions.none') : t('change.actions.limit', { n: count(f.actionsADay) });
    }
  };
  const others = otherModes(mode.kind).map(({ kind, changes }) => ({ kind, name: nameOf(kind), lines: changes.length ? changes.map((c) => lineOf(kind, c)) : [meansOf(kind)] }));

  if (mode.kind === 'other') return { kind: 'other', name: mode.name, means: t('means.other', { name: mode.name }), rows: [], others };
  const f = MODE_FACTS[mode.kind];
  const rows: ModeRow[] = [
    { key: 'venues', label: t('fact.venues'), value: t(f.money === 'venue' ? 'fact.venuesApart' : 'fact.venuesShared') },
    ...(f.liquidation ? [{ key: 'liquidation' as const, label: t('fact.liquidation'), value: f.liquidation.by === 'account' ? t('fact.byAccount', { ratio: ratio(f.liquidation.ratio) }) : t('fact.byVenue') }] : []),
    { key: 'actions', label: t('fact.actions'), value: f.actionsADay === null ? t('fact.noCap') : t('fact.upTo', { n: count(f.actionsADay) }) },
    ...(f.fallsBack ? [{ key: 'limits' as const, label: t('fact.limits'), value: t('fact.capped') }] : []),
  ];
  return { kind: mode.kind, name: nameOf(mode.kind), means: meansOf(mode.kind), rows, others };
}

/** What the ticket's line says: the name, and the sentence behind its «i». */
export function modeShort(mode: AccountModeRead, lang: ModeLang = ENGLISH): Readonly<{ name: string; means: string }> {
  const view = modeView(mode, lang);
  return { name: view.name, means: view.means };
}

/** How long a mode read stands for the ticket: a switch elsewhere shows at the next look after it. */
export const MODE_READ_MS = 60_000;
const reads = new Map<string, Readonly<{ at: number; mode: Promise<AccountModeRead> }>>();

/**
 * `userAbstraction` for the ticket's line, at most once a minute an address (weight 1 of Hyperliquid's 1 200 a minute);
 * `again` reads anew — the store's own mode changed. Unread (an error, an answer that is not a word): it throws, and
 * the line says nothing.
 */
export function readModeOf(user: string, again = false, fetchImpl: typeof fetch = hlFetch, now: number = Date.now()): Promise<AccountModeRead> {
  const address = user.toLowerCase();
  const kept = reads.get(address);
  if (kept && !again && now - kept.at < MODE_READ_MS) return kept.mode;
  const mode = fetchImpl(HL.info, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'userAbstraction', user: address }), signal: AbortSignal.timeout(12_000), cache: 'no-store' })
    .then((response) => {
      if (!response.ok) throw new Error(`hyperliquid info ${response.status}`);
      return response.json();
    })
    .then((body) => {
      const read = parseAccountKind(body);
      if (!read) throw new Error('mode');
      return read;
    });
  reads.set(address, { at: now, mode });
  mode.catch(() => reads.get(address)?.mode === mode && reads.delete(address));
  return mode;
}
