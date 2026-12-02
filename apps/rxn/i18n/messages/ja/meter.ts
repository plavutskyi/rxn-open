import type { Messages } from '../index.ts';

/** rxn.gg/portfolio の手数料カウンター：直近30日と今週のまとめ。事実のみで、評価や「もっと取引を」は書きません。 */
const meter = {
  month: '直近30日',
  week: '直近7日',
  since: '{day}以降',
  volume: '取引高',
  fees: '手数料',
  funding: '資金調達料',
  net: '純損益',
  netNote: '{funding, select, part {決済済みの取引、手数料を反映、資金調達料は一部のみ} other {決済済みの取引、手数料と資金調達料を反映}}',
  share: '手数料 = 平均口座評価額の{pct}（{value}）',
  perDay: '1日あたりの取引数',
  closed: '{n, plural, other {決済済み#件}}',
  makerTaker: 'メイカー · テイカー',
  ofVolume: '取引高に占める割合',
  guard: 'Guardの発動',
  times: '{n, plural, other {#回}}',
  noneMonth: '直近30日の取引はありません。',
  noneWeek: '直近7日の取引はありません。',
  about: 'これらの数値の計算方法',
  about1: 'Hyperliquidでの約定と資金調達料から計算しています。成績カードと同じ数値です。決済済みポジションのみです。',
  about2: '手数料：無期限先物のすべての手数料で、HyperliquidとRXNの分です。取引高：Hyperliquid自身の数字で、無期限先物と現物を含みます。',
  about3: 'メイカー：注文が板で待ってから約定しました。テイカー：板の価格ですぐに約定しました。',
  about4: 'Guard：清算価格の手前に置くRXNのストップです。発動：ポジションを決済しました。',
  about5: 'すべての数値は不利な方向に丸めています。',
  about6: '純損益は決済済みの取引だけを数えます。上の損益は保有中のポジションも含みます。',
} satisfies Messages['meter'];

export default meter;
