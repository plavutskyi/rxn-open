import type { MarketClass } from './classes.ts';

/**
 * The words a market is found by beyond its ticker and its name: its class — «stocks», «акції», «divisas»
 * — and, for the metals, energy, grains and currencies a person names in their own language, that name — «золото»,
 * «oro», «金». Every language of the site at once: a person types the word they know, whatever language the page is in,
 * as the leading terminals' search finds «gold» or «forex». Search words, not words of the interface: they are matched,
 * never shown. Pure; relative imports only (`node --test` imports it directly).
 */

/** Each class by the words people search it by, in the twelve languages of the site. */
export const CLASS_WORDS: Readonly<Record<MarketClass, readonly string[]>> = {
  crypto: ['crypto', 'cryptocurrency', 'coins', 'крипта', 'криптовалюта', 'криптовалюти', 'криптовалюты', 'cripto', 'criptomonedas', 'cryptomonnaies', 'criptomoedas', 'kripto', 'tiền điện tử', '暗号資産', '仮想通貨', '암호화폐', '코인', '加密货币', '加密'],
  stocks: ['stocks', 'stock', 'shares', 'equities', 'акції', 'акція', 'акции', 'акция', 'acciones', 'actions', 'ações', 'saham', 'hisse', 'hisseler', 'cổ phiếu', '株', '株式', '주식', '股票'],
  indices: ['indices', 'index', 'indexes', 'індекси', 'індекс', 'индексы', 'индекс', 'índices', 'índice', 'indeks', 'endeks', 'endeksler', 'chỉ số', '指数', '지수'],
  preipo: ['pre-ipo', 'preipo', 'ipo', 'private'],
  commodities: ['commodities', 'commodity', 'metals', 'energy', 'сировина', 'метали', 'сырьё', 'сырье', 'металлы', 'materias primas', 'metales', 'matières premières', 'métaux', 'matérias-primas', 'metais', 'komoditas', 'logam', 'emtia', 'metaller', 'hàng hóa', 'kim loại', 'コモディティ', '商品', '金属', '원자재', '금속', '大宗商品'],
  fx: ['fx', 'forex', 'currencies', 'currency', 'валюти', 'валюта', 'валюты', 'форекс', 'divisas', 'monedas', 'devises', 'moedas', 'câmbio', 'valas', 'mata uang', 'döviz', 'ngoại hối', '為替', '通貨', '외환', '환율', '外汇', '货币'],
  rates: ['rates', 'bonds', 'yields', 'treasury', 'ставки', 'облігації', 'облигации', 'дохідність', 'доходность', 'bonos', 'taux', 'obligations', 'juros', 'títulos', 'obligasi', 'suku bunga', 'faiz', 'tahvil', 'lãi suất', 'trái phiếu', '金利', '債券', '금리', '채권', '利率', '债券'],
};

/** The words for one thing — a metal, a fuel, a grain, a currency, a coin — and the symbols that are it on any venue. */
const NAMED: readonly (readonly [readonly string[], readonly string[]])[] = [
  [['GOLD'], ['gold', 'золото', 'oro', 'or', 'ouro', 'emas', 'altın', 'vàng', '金', '금', '黄金']],
  [['SILVER'], ['silver', 'срібло', 'серебро', 'plata', 'argent', 'prata', 'perak', 'gümüş', 'bạc', '銀', '은', '白银']],
  [['BRENTOIL', 'CL', 'OIL', 'USOIL'], ['oil', 'нафта', 'нефть', 'petróleo', 'pétrole', 'minyak', 'petrol', 'dầu', '原油', '석유']],
  [['GAS', 'NATGAS'], ['gas', 'газ', 'gaz', 'gás', 'khí', '天然ガス', '가스', '天然气']],
  [['COPPER'], ['copper', 'мідь', 'медь', 'cobre', 'cuivre', 'tembaga', 'bakır', 'đồng', '銅', '구리', '铜']],
  [['PLATINUM'], ['platinum', 'платина', 'platino', 'platine', 'platina', 'platin', 'bạch kim', 'プラチナ', '백금', '铂金']],
  [['PALLADIUM'], ['palladium', 'паладій', 'палладий', 'paladio', 'paládio', 'paladyum', 'パラジウム', '팔라듐', '钯金']],
  [['ALUMINIUM'], ['aluminium', 'aluminum', 'алюміній', 'алюминий', 'aluminio', 'alumínio', 'alüminyum', 'nhôm', 'アルミ', '알루미늄', '铝']],
  [['WHEAT'], ['wheat', 'пшениця', 'пшеница', 'trigo', 'blé', 'gandum', 'buğday', 'lúa mì', '小麦', '밀']],
  [['CORN'], ['corn', 'кукурудза', 'кукуруза', 'maíz', 'maïs', 'milho', 'jagung', 'mısır', 'ngô', 'トウモロコシ', '옥수수', '玉米']],
  [['SOY'], ['soy', 'soybeans', 'соя', 'soja', 'kedelai', 'soya', 'đậu nành', '大豆', '대두']],
  [['EUR'], ['euro', 'євро', 'евро', 'ユーロ', '유로', '欧元']],
  [['GBP'], ['pound', 'sterling', 'фунт', 'libra', 'livre', 'sterlin', 'bảng anh', 'ポンド', '파운드', '英镑']],
  [['JPY'], ['yen', 'єна', 'иена', 'iene', 'yên', '円', '엔', '日元']],
  [['KRW'], ['won', 'вона', '원', '韩元']],
  [['DXY'], ['dollar', 'долар', 'доллар', 'dólar', 'dolar', 'đô la', 'ドル', '달러', '美元']],
  [['BTC'], ['bitcoin', 'біткоїн', 'біткойн', 'биткоин', 'биткойн', 'ビットコイン', '비트코인', '比特币']],
  [['ETH'], ['ethereum', 'ефір', 'ефіріум', 'эфир', 'эфириум', 'イーサリアム', '이더리움', '以太坊']],
];

const NAMED_BY_SYMBOL: ReadonlyMap<string, readonly string[]> = new Map(NAMED.flatMap(([symbols, words]) => symbols.map((symbol) => [symbol, words] as const)));

/**
 * A word as a search compares it: small letters of any script, no accents, no spaces or signs — and put back together
 * (NFC), so a Korean syllable stays one sign: «금» is gold, never its letters ㄱ ㅡ ㅁ that start «금리» and «금속».
 */
export const findPlain = (value: string): string =>
  value
    .toLocaleLowerCase('en-US')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]/gu, '');

/** A market's own search words: its class's and, for a metal, a fuel, a grain, a currency or a coin, its name. */
export function findWordsOf(row: Readonly<{ symbol: string; cls: MarketClass | null }>): readonly string[] {
  return [...(row.cls ? CLASS_WORDS[row.cls] : []), ...(NAMED_BY_SYMBOL.get(row.symbol) ?? [])];
}

/** Chinese, Japanese and Korean: two signs already say a word. */
const DENSE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/**
 * Whether one of the words starts with what was typed (`findPlain` of it): from three letters on (two signs of Chinese,
 * Japanese or Korean) — a word as short as «fx», «or» or «金» only whole — so two letters never pull a whole class in.
 */
export function findsBy(words: readonly string[], typed: string): boolean {
  if (!typed) return false;
  const enough = typed.length >= 3 || (typed.length >= 2 && DENSE.test(typed));
  return words.some((word) => {
    const w = findPlain(word);
    return w === typed || (enough && w.startsWith(typed));
  });
}
