/**
 * What RXN's push says, in the language of the device that asked for it: the Guard fired, liquidation risk, a
 * price alert, funding against a position — the same four the open tab says (`lib/pwa/notes.ts`), the same tags and
 * links, so a device with the tab open still shows one. English is the tab's own words, letter for letter; the other
 * eleven are the site's languages, the terms as the site writes them: Guard, tickers and USDC stay
 * as they are, numbers as each language writes them. The calendar's warnings are the Monitor's own words, already in
 * twelve (`eventNotes` in `watch.ts`).
 *
 * The page sends its language with its subscription (`lib/pwa/push.ts`); a row from before it, or a language RXN does not
 * speak, is English.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { LOCALE_INFO, LOCALES, type Locale } from '../../i18n/config.ts';
import { coinWords, fundingNote, guardNote, liquidationNote, priceNote, type Note, type PriceOp, type Side } from '../pwa/notes.ts';

export type PushLang = Locale;

/** The page's language as push keeps it; anything else — null (English). */
export function pushLangOf(value: unknown): PushLang | null {
  if (typeof value !== 'string') return null;
  const base = value.trim().toLowerCase().split(/[-_]/)[0] ?? '';
  return (LOCALES as readonly string[]).includes(base) ? (base as PushLang) : null;
}

type Words = Readonly<{
  side: Readonly<Record<Side, string>>;
  guardTitle: (coin: string) => string;
  guardFilled: (side: string, price: string, size: string, coin: string, pnl: string) => string;
  guardClosed: (side: string, near: string | null) => string;
  riskTitle: (coin: string) => string;
  riskBody: (side: string, mark: string, liquidation: string) => string;
  priceTitle: (coin: string, op: PriceOp, level: string) => string;
  priceBody: (price: string) => string;
  fundingTitle: (coin: string) => string;
  fundingBody: (side: string, hour: string, year: string) => string;
}>;

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const WORDS: Readonly<Record<PushLang, Words>> = {
  en: {
    side: { long: 'long', short: 'short' },
    guardTitle: (coin) => `Guard fired · ${coin}`,
    guardFilled: (side, price, size, coin, pnl) => `Your ${side} closed at ${price} — ${size} ${coin}, ${pnl}, before liquidation.`,
    guardClosed: (side, near) => `Your ${side} closed${near ? ` near ${near}` : ''}, before liquidation.`,
    riskTitle: (coin) => `Liquidation risk · ${coin}`,
    riskBody: (side, mark, liquidation) => `Your ${side}: mark ${mark}, liquidation ${liquidation}.`,
    priceTitle: (coin, op, level) => `${coin} ${op} ${level}`,
    priceBody: (price) => `Now ${price}.`,
    fundingTitle: (coin) => `Funding against you · ${coin}`,
    fundingBody: (side, hour, year) => `Your ${side} pays ${hour} an hour, ${year} a year.`,
  },
  uk: {
    side: { long: 'лонг', short: 'шорт' },
    guardTitle: (coin) => `Guard спрацював · ${coin}`,
    guardFilled: (side, price, size, coin, pnl) => `Ваш ${side} закрито за ${price} — ${size} ${coin}, ${pnl}, до ліквідації.`,
    guardClosed: (side, near) => `Ваш ${side} закрито${near ? ` біля ${near}` : ''}, до ліквідації.`,
    riskTitle: (coin) => `Ризик ліквідації · ${coin}`,
    riskBody: (side, mark, liquidation) => `${cap(side)}: ціна маркування ${mark}, ліквідація ${liquidation}.`,
    priceTitle: (coin, op, level) => `${coin} ${op === 'above' ? 'вище' : 'нижче'} ${level}`,
    priceBody: (price) => `Зараз ${price}.`,
    fundingTitle: (coin) => `Фінансування проти вас · ${coin}`,
    fundingBody: (side, hour, year) => `Ваш ${side} платить ${hour} на годину, ${year} на рік.`,
  },
  ru: {
    side: { long: 'лонг', short: 'шорт' },
    guardTitle: (coin) => `Guard сработал · ${coin}`,
    guardFilled: (side, price, size, coin, pnl) => `Ваш ${side} закрыт по ${price} — ${size} ${coin}, ${pnl}, до ликвидации.`,
    guardClosed: (side, near) => `Ваш ${side} закрыт${near ? ` около ${near}` : ''}, до ликвидации.`,
    riskTitle: (coin) => `Риск ликвидации · ${coin}`,
    riskBody: (side, mark, liquidation) => `${cap(side)}: цена маркировки ${mark}, ликвидация ${liquidation}.`,
    priceTitle: (coin, op, level) => `${coin} ${op === 'above' ? 'выше' : 'ниже'} ${level}`,
    priceBody: (price) => `Сейчас ${price}.`,
    fundingTitle: (coin) => `Финансирование против вас · ${coin}`,
    fundingBody: (side, hour, year) => `Ваш ${side} платит ${hour} в час, ${year} в год.`,
  },
  es: {
    side: { long: 'long', short: 'short' },
    guardTitle: (coin) => `Guard se activó · ${coin}`,
    guardFilled: (side, price, size, coin, pnl) => `Tu ${side} se cerró a ${price} — ${size} ${coin}, ${pnl}, antes de la liquidación.`,
    guardClosed: (side, near) => `Tu ${side} se cerró${near ? ` cerca de ${near}` : ''}, antes de la liquidación.`,
    riskTitle: (coin) => `Riesgo de liquidación · ${coin}`,
    riskBody: (side, mark, liquidation) => `Tu ${side}: precio de marca ${mark}, liquidación ${liquidation}.`,
    priceTitle: (coin, op, level) => `${coin} ${op === 'above' ? 'por encima de' : 'por debajo de'} ${level}`,
    priceBody: (price) => `Ahora ${price}.`,
    fundingTitle: (coin) => `Financiación en tu contra · ${coin}`,
    fundingBody: (side, hour, year) => `Tu ${side} paga ${hour} por hora, ${year} al año.`,
  },
  fr: {
    side: { long: 'long', short: 'short' },
    guardTitle: (coin) => `Guard déclenché · ${coin}`,
    guardFilled: (side, price, size, coin, pnl) => `Votre ${side} a été clôturé à ${price} — ${size} ${coin}, ${pnl}, avant la liquidation.`,
    guardClosed: (side, near) => `Votre ${side} a été clôturé${near ? ` vers ${near}` : ''}, avant la liquidation.`,
    riskTitle: (coin) => `Risque de liquidation · ${coin}`,
    riskBody: (side, mark, liquidation) => `Votre ${side} : prix de marque ${mark}, liquidation ${liquidation}.`,
    priceTitle: (coin, op, level) => `${coin} ${op === 'above' ? 'au-dessus de' : 'en dessous de'} ${level}`,
    priceBody: (price) => `Maintenant ${price}.`,
    fundingTitle: (coin) => `Financement contre vous · ${coin}`,
    fundingBody: (side, hour, year) => `Votre ${side} paie ${hour} par heure, ${year} par an.`,
  },
  pt: {
    side: { long: 'long', short: 'short' },
    guardTitle: (coin) => `Guard acionado · ${coin}`,
    guardFilled: (side, price, size, coin, pnl) => `Seu ${side} foi fechado a ${price} — ${size} ${coin}, ${pnl}, antes da liquidação.`,
    guardClosed: (side, near) => `Seu ${side} foi fechado${near ? ` perto de ${near}` : ''}, antes da liquidação.`,
    riskTitle: (coin) => `Risco de liquidação · ${coin}`,
    riskBody: (side, mark, liquidation) => `Seu ${side}: preço de marcação ${mark}, liquidação ${liquidation}.`,
    priceTitle: (coin, op, level) => `${coin} ${op === 'above' ? 'acima de' : 'abaixo de'} ${level}`,
    priceBody: (price) => `Agora ${price}.`,
    fundingTitle: (coin) => `Financiamento contra você · ${coin}`,
    fundingBody: (side, hour, year) => `Seu ${side} paga ${hour} por hora, ${year} por ano.`,
  },
  tr: {
    side: { long: 'Long', short: 'Short' },
    guardTitle: (coin) => `Guard devreye girdi · ${coin}`,
    guardFilled: (side, price, size, coin, pnl) => `${side} pozisyonunuz ${price} fiyatından kapandı — ${size} ${coin}, ${pnl}, likidasyondan önce.`,
    guardClosed: (side, near) => `${side} pozisyonunuz${near ? ` ${near} civarında` : ''} likidasyondan önce kapandı.`,
    riskTitle: (coin) => `Likidasyon riski · ${coin}`,
    riskBody: (side, mark, liquidation) => `${side} pozisyonunuz: işaret fiyatı ${mark}, likidasyon ${liquidation}.`,
    priceTitle: (coin, op, level) => `${coin} ${level} ${op === 'above' ? 'üzerinde' : 'altında'}`,
    priceBody: (price) => `Şu an ${price}.`,
    fundingTitle: (coin) => `Fonlama aleyhinize · ${coin}`,
    fundingBody: (side, hour, year) => `${side} pozisyonunuz saatte ${hour}, yılda ${year} ödüyor.`,
  },
  zh: {
    side: { long: '多仓', short: '空仓' },
    guardTitle: (coin) => `Guard 已触发 · ${coin}`,
    guardFilled: (side, price, size, coin, pnl) => `你的${side}已在 ${price} 平仓——${size} ${coin}，${pnl}，在强平之前。`,
    guardClosed: (side, near) => `你的${side}已${near ? `在 ${near} 附近` : ''}平仓，在强平之前。`,
    riskTitle: (coin) => `强平风险 · ${coin}`,
    riskBody: (side, mark, liquidation) => `你的${side}：标记价格 ${mark}，强平价格 ${liquidation}。`,
    priceTitle: (coin, op, level) => `${coin} ${op === 'above' ? '高于' : '低于'} ${level}`,
    priceBody: (price) => `现价 ${price}。`,
    fundingTitle: (coin) => `资金费用对你不利 · ${coin}`,
    fundingBody: (side, hour, year) => `你的${side}每小时支付 ${hour}，每年 ${year}。`,
  },
  ko: {
    side: { long: '롱', short: '숏' },
    guardTitle: (coin) => `Guard 작동 · ${coin}`,
    guardFilled: (side, price, size, coin, pnl) => `${side} 포지션이 청산 전에 ${price}에 종료됐어요 — ${size} ${coin}, ${pnl}.`,
    guardClosed: (side, near) => `${side} 포지션이 청산 전에${near ? ` ${near} 근처에서` : ''} 종료됐어요.`,
    riskTitle: (coin) => `청산 위험 · ${coin}`,
    riskBody: (side, mark, liquidation) => `${side} 포지션: 마크 가격 ${mark}, 청산가 ${liquidation}.`,
    priceTitle: (coin, op, level) => `${coin} ${level} ${op === 'above' ? '돌파' : '이탈'}`,
    priceBody: (price) => `현재 ${price}.`,
    fundingTitle: (coin) => `불리한 펀딩비 · ${coin}`,
    fundingBody: (side, hour, year) => `${side} 포지션이 시간당 ${hour}, 연 ${year}를 내고 있어요.`,
  },
  ja: {
    side: { long: 'ロング', short: 'ショート' },
    guardTitle: (coin) => `Guard作動 · ${coin}`,
    guardFilled: (side, price, size, coin, pnl) => `${side}を清算前に ${price} で決済しました — ${size} ${coin}、${pnl}。`,
    guardClosed: (side, near) => `${side}を清算前に${near ? ` ${near} 付近で` : ''}決済しました。`,
    riskTitle: (coin) => `清算リスク · ${coin}`,
    riskBody: (side, mark, liquidation) => `${side}：マーク価格 ${mark}、清算価格 ${liquidation}。`,
    priceTitle: (coin, op, level) => `${coin} が ${level} を${op === 'above' ? '上回りました' : '下回りました'}`,
    priceBody: (price) => `現在 ${price}。`,
    fundingTitle: (coin) => `不利な資金調達料 · ${coin}`,
    fundingBody: (side, hour, year) => `${side}は1時間あたり ${hour}、年 ${year} を支払っています。`,
  },
  vi: {
    side: { long: 'long', short: 'short' },
    guardTitle: (coin) => `Guard đã kích hoạt · ${coin}`,
    guardFilled: (side, price, size, coin, pnl) => `Vị thế ${side} của bạn đã đóng ở ${price} — ${size} ${coin}, ${pnl}, trước khi bị thanh lý.`,
    guardClosed: (side, near) => `Vị thế ${side} của bạn đã đóng${near ? ` gần ${near}` : ''}, trước khi bị thanh lý.`,
    riskTitle: (coin) => `Rủi ro thanh lý · ${coin}`,
    riskBody: (side, mark, liquidation) => `Vị thế ${side}: giá đánh dấu ${mark}, thanh lý ${liquidation}.`,
    priceTitle: (coin, op, level) => `${coin} ${op === 'above' ? 'trên' : 'dưới'} ${level}`,
    priceBody: (price) => `Hiện ${price}.`,
    fundingTitle: (coin) => `Funding bất lợi · ${coin}`,
    fundingBody: (side, hour, year) => `Vị thế ${side} của bạn trả ${hour} mỗi giờ, ${year} mỗi năm.`,
  },
  id: {
    side: { long: 'long', short: 'short' },
    guardTitle: (coin) => `Guard aktif · ${coin}`,
    guardFilled: (side, price, size, coin, pnl) => `Posisi ${side} Anda ditutup di ${price} — ${size} ${coin}, ${pnl}, sebelum likuidasi.`,
    guardClosed: (side, near) => `Posisi ${side} Anda ditutup${near ? ` di sekitar ${near}` : ''}, sebelum likuidasi.`,
    riskTitle: (coin) => `Risiko likuidasi · ${coin}`,
    riskBody: (side, mark, liquidation) => `Posisi ${side} Anda: harga mark ${mark}, likuidasi ${liquidation}.`,
    priceTitle: (coin, op, level) => `${coin} ${op === 'above' ? 'di atas' : 'di bawah'} ${level}`,
    priceBody: (price) => `Sekarang ${price}.`,
    fundingTitle: (coin) => `Funding merugikan Anda · ${coin}`,
    fundingBody: (side, hour, year) => `Posisi ${side} Anda membayar ${hour} per jam, ${year} per tahun.`,
  },
};

const intlOf = (lang: PushLang) => LOCALE_INFO[lang].intl;
const MINUS = '−';

/** A price: six significant figures at most, grouped as the language groups them. */
export const priceWordsIn = (price: number, lang: PushLang): string => price.toLocaleString(intlOf(lang), { maximumSignificantDigits: 6 });

const sizeIn = (size: number, lang: PushLang): string => Number(size.toFixed(8)).toLocaleString(intlOf(lang), { maximumFractionDigits: 8 });

const dollarsIn = (pnl: number, lang: PushLang): string => `${pnl < 0 ? MINUS : '+'}$${Math.abs(pnl).toLocaleString(intlOf(lang), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** A percent as the language writes it: `0.0200%`, `0,0200 %` in French, `%0,0200` in Turkish. */
function percentIn(share: number, digits: number, lang: PushLang): string {
  const body = Math.abs(share * 100).toLocaleString(intlOf(lang), { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (lang === 'tr') return `%${body}`;
  return lang === 'fr' ? `${body} %` : `${body}%`;
}

/** The Guard fired, from its fills: the size, the average price and the result. */
export function guardNoteIn(lang: PushLang, input: Parameters<typeof guardNote>[0]): Note {
  const base = guardNote(input);
  const w = WORDS[lang];
  const coin = coinWords(input.coin);
  const side = w.side[input.side];
  const filled = input.filled;
  return {
    ...base,
    title: w.guardTitle(coin),
    body: filled ? w.guardFilled(side, priceWordsIn(filled.price, lang), sizeIn(filled.size, lang), coin, dollarsIn(filled.pnl, lang)) : w.guardClosed(side, input.price !== null && input.price > 0 ? priceWordsIn(input.price, lang) : null),
  };
}

export function liquidationNoteIn(lang: PushLang, input: Parameters<typeof liquidationNote>[0]): Note {
  const w = WORDS[lang];
  return { ...liquidationNote(input), title: w.riskTitle(coinWords(input.coin)), body: w.riskBody(w.side[input.side], priceWordsIn(input.mark, lang), priceWordsIn(input.liquidation, lang)) };
}

export function priceNoteIn(lang: PushLang, input: Parameters<typeof priceNote>[0]): Note {
  const w = WORDS[lang];
  return { ...priceNote(input), title: w.priceTitle(coinWords(input.coin), input.op, priceWordsIn(input.level, lang)), body: w.priceBody(priceWordsIn(input.price, lang)) };
}

export function fundingNoteIn(lang: PushLang, input: Parameters<typeof fundingNote>[0]): Note {
  const w = WORDS[lang];
  const cost = Math.abs(input.rate);
  return { ...fundingNote(input), title: w.fundingTitle(coinWords(input.coin)), body: w.fundingBody(w.side[input.side], percentIn(cost, 4, lang), percentIn(cost * 24 * 365, 1, lang)) };
}

/** Every language push speaks, for the tests and the docs. */
export const PUSH_LANGS: readonly PushLang[] = LOCALES;
