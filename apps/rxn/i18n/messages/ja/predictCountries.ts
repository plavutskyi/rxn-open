import type { Messages } from '../index.ts';

/** 予測を買えない地域。英語の `predictCountries.ts` と同じ内容です。 */
const predictCountries = {
  ticket: '一部の国では利用できません',
  head: {
    venue: '取引所',
    where: '利用できない地域',
    source: '出典',
  },
  rows: {
    rxn: 'RXN のすべての予測',
    hyperliquid: 'Hyperliquid（無期限先物、現物、HIP-3、結果市場 HIP-4）',
    agg: 'AGG と以下のすべての取引所',
  },
  places: {
    usTerritories: '米国の海外領土',
    ontario: 'オンタリオ州（カナダ）',
    crimea: 'クリミア',
    donetsk: 'ドネツク州',
    luhansk: 'ルハンスク州',
    occupied: 'ロシア占領下のウクライナ地域',
    russiaBelarus: 'ロシアとベラルーシ（制裁が適用される範囲で）',
    sanctioned: '制裁対象者',
    exportControls: '制裁または輸出規制の対象地域',
  },
  placeNote: '{places}：{note}',
  factJoin: '。',
  notes: {
    uaRegulator: '{date} 付の国の電子通信規制当局（NKEK）の決定によりアクセスを制限',
    hlCitizens: '制裁または輸出規制の対象地域の国民も、居住地を問わず対象',
    hip4More: '結果市場（HIP-4）は、Hyperliquid が指定するその他の地域でも利用できない場合があります',
    venueList: '{venue} 独自のリストにある地域',
    venueTerms: '{venue} 独自の規約にある地域',
    eachTerms: '各取引所の規約にある地域',
  },
  source: {
    rxn: '制限対象の法域',
    sanctioned: '制裁対象の法域',
    terms: '{venue} 規約',
    list: '{venue} のリスト',
    site: '{venue} のサイト',
    decision: {
      nkek: 'NKEK 決定 第 {number} 号（{date}）',
    },
    others: '各取引所の規約',
    checked: '{date} 照合',
  },
  prevail: '各取引所の現行規約がこの表より優先されます。',
  yours: 'お住まいの地域で予測が認められているかの確認は、ご自身の責任です。',
} satisfies Messages['predictCountries'];

export default predictCountries;
