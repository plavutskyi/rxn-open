/**
 * The rows of `predict.ts` in a language: the venue, where it is not available — fact by fact — and each fact's
 * source with the day RXN checked it: the table the legal pages draw and the cells the docs' predictions chapter names.
 * Countries by their names in that language (`Intl.DisplayNames`), the places without a code, the notes and the sources
 * in the dictionary's words (`predictCountries`). Server only (it reads the deployment's venues). Relative imports only.
 */
import { LOCALE_INFO, type Locale } from '../../i18n/config.ts';
import { formatOf } from '../../i18n/format.ts';
import { getT } from '../../i18n/server.ts';
import { PREDICT_ROWS, predictRowsFor, sourcesOf, venueName, type PredictPlace, type PredictRowId, type PredictSource } from './predict.ts';
import { aggVenuesOf } from './values.ts';

export type PredictSourceCell = Readonly<{
  /** The source as it reads; where it points (an address of the English site or the page itself) — null, no one page. */
  text: string;
  href: string | null;
  /** «Checked on Nov 5, 2026», or null when RXN has not checked it (or it is RXN's own page). */
  checked: string | null;
}>;

export type PredictCell = Readonly<{
  id: PredictRowId;
  /** The venue, or the venues, the row stands for. */
  venue: string;
  /** Where it is not available, one line a fact. */
  facts: readonly string[];
  /** The same, one plain string: the facts run together as sentences. */
  where: string;
  /** Each source once, in the order the facts name them. */
  sources: readonly PredictSourceCell[];
}>;

/** The rows a deployment shows, in `locale`. */
export function predictCells(locale: Locale, env: Readonly<Record<string, string | undefined>> = process.env): readonly PredictCell[] {
  const t = getT(locale, 'predictCountries');
  const f = formatOf(locale);
  const intl = LOCALE_INFO[locale].intl;
  const names = new Intl.DisplayNames([intl], { type: 'region' });
  const list = new Intl.ListFormat(intl, { type: 'unit', style: 'short' });
  const day = (iso: string) => f.date(`${iso}T12:00:00Z`, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  // The days in the source column, short: they stand in a narrow column.
  const short = (iso: string) => f.date(`${iso}T12:00:00Z`, { dateStyle: 'medium', timeZone: 'UTC' });
  const place = (p: PredictPlace) => ('iso' in p ? (names.of(p.iso) ?? p.iso) : t(`places.${p.word}`));
  return predictRowsFor(aggVenuesOf(env)).map((row) => {
    const venue = row.id === 'rxn' || row.id === 'hyperliquid' || row.id === 'agg' ? t(`rows.${row.id}`) : list.format(row.venues.map(venueName));
    const name = row.id === 'hyperliquid' ? 'Hyperliquid' : row.id === 'agg' ? 'AGG' : venueName(row.id);
    const facts = row.facts.map((fact) => {
      const note =
        fact.note === null
          ? ''
          : fact.note === 'uaRegulator' && fact.source.decision
            ? t('notes.uaRegulator', { date: day(fact.source.decision.decided) })
            : fact.note === 'venueList' || fact.note === 'venueTerms'
              ? t(`notes.${fact.note}`, { venue: name })
              : t(`notes.${fact.note}`);
      const places = fact.places.length ? list.format(fact.places.map(place)) : '';
      return places && note ? t('placeNote', { places, note }) : places || note;
    });
    const sourceText = (source: PredictSource) =>
      source.kind === 'decision' && source.decision
        ? t(`source.decision.${source.decision.body}`, { number: source.decision.number, date: short(source.decision.decided) })
        : source.kind === 'rxn' || source.kind === 'sanctioned' || source.kind === 'others'
          ? t(`source.${source.kind}`)
          : source.kind === 'decision'
            ? t('source.others')
            : t(`source.${source.kind}`, { venue: name });
    return {
      id: row.id,
      venue,
      facts,
      // A fact that already ends on a dot (a date's own, «2025 р.») gives it to the sentence: never two dots.
      where: facts.map((fact, i) => (i < facts.length - 1 && fact.endsWith('.') ? fact.slice(0, -1) : fact)).join(t('factJoin')),
      sources: sourcesOf(row).map((source) => ({
        text: sourceText(source),
        href: source.href,
        checked: source.checked === null ? null : t('source.checked', { date: short(source.checked) }),
      })),
    };
  });
}

/**
 * The docs' predictions chapter's cells (`lib/docs/facts.ts`): `{predictRxn}`, `{predictHyperliquid}`… for where each
 * row is not available — every row present, a venue the deployment does not route to included, so a chapter never names
 * a value nobody fills — and `{predictOtherVenues}`, the names of the venues «others» stands for here.
 */
export function predictDocValues(locale: Locale, env: Readonly<Record<string, string | undefined>> = process.env): Readonly<Record<string, string>> {
  const all = Object.fromEntries(predictCells(locale, { ...env, RXN_AGG_VENUES: undefined }).map((c) => [c.id, c]));
  const shown = predictCells(locale, env).find((c) => c.id === 'others');
  const out: Record<string, string> = {};
  for (const { id } of PREDICT_ROWS) out[`predict${id.charAt(0).toUpperCase()}${id.slice(1)}`] = all[id]?.where ?? '—';
  out.predictOtherVenues = shown?.venue ?? all.others?.venue ?? '—';
  return out;
}
