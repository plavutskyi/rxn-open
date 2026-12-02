import type { Messages } from '../index.ts';

/** 哪里不能买预测，与英文 `predictCountries.ts` 一致。 */
const predictCountries = {
  ticket: '部分国家/地区不可用',
  head: {
    venue: '平台',
    where: '不可用地区',
    source: '来源',
  },
  rows: {
    rxn: 'RXN 上的所有预测',
    hyperliquid: 'Hyperliquid（永续合约、现货、HIP-3、结果市场 HIP-4）',
    agg: 'AGG 及下列每个平台',
  },
  places: {
    usTerritories: '美国海外领地',
    ontario: '安大略省（加拿大）',
    crimea: '克里米亚',
    donetsk: '顿涅茨克州',
    luhansk: '卢甘斯克州',
    occupied: '俄罗斯占领的乌克兰地区',
    russiaBelarus: '俄罗斯和白俄罗斯（在制裁适用的范围内）',
    sanctioned: '任何受制裁者',
    exportControls: '受制裁或出口管制的地区',
  },
  placeNote: '{places}：{note}',
  factJoin: '。',
  notes: {
    uaRegulator: '依据该国电子通信监管机构（NKEK）{date}的决定限制访问',
    hlCitizens: '受制裁或出口管制地区的公民，无论居住在何处，也包括在内',
    hip4More: '结果市场（HIP-4）也可能在 Hyperliquid 指定的其他地区关闭',
    venueList: '{venue} 自有名单中的地区',
    venueTerms: '{venue} 自有条款中的地区',
    eachTerms: '各平台自有条款中的地区',
  },
  source: {
    rxn: '受限司法辖区',
    sanctioned: '受制裁司法辖区',
    terms: '{venue} 条款',
    list: '{venue} 名单',
    site: '{venue} 官网',
    decision: {
      nkek: 'NKEK 第 {number} 号决定（{date}）',
    },
    others: '各平台条款',
    checked: '核对于 {date}',
  },
  prevail: '各平台的现行条款优先于本表。',
  yours: '你所在地是否允许预测，由你自行负责确认。',
} satisfies Messages['predictCountries'];

export default predictCountries;
