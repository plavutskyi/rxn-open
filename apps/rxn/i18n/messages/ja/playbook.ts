import type { Messages } from '../index.ts';

/**
 * Words of a playbook in Japanese (対応プラン), です/ます: the card of a HIP-3 position before an event that can
 * jump past a 損切り (ギャップ), its numbers, three actions that only lower the risk, and the fact after it. Said plainly:
 * neither a stop nor the Guard protects from a gap. No promise.
 */
const playbook = {
  name: '対応プラン',
  about: 'この対応プランについて',
  head: '{event}',
  liquidates: '{leverage}倍では、逆方向に{move}動くと清算されます',
  noLiquidation: 'この証拠金では清算価格がありません',
  guard: 'Guard {price}・あと{move}',
  guardOff: 'Guardオフ',
  stop: '損切り {price}・あと{move}',
  gap: '損切りもGuardも窓開け（ギャップ）は防げません。価格がそれを飛び越えると、設定価格から大きく離れて約定するか、約定しないことがあります。',
  internal: '{from}〜{until}：株式そのものの価格は止まり、XYZの{coin}はHyperliquidでの取引だけで動きます。その価格が戻ると飛ぶことがあります。',
  within: 'ポジションの評価額は証拠金の{leverage}倍で、このイベントに対するRXNの目安{cap}倍以下に収まっています。',
  reduced: 'このイベントに向けて縮小済みです。証拠金も評価額と一緒に減ったため{leverage}倍のままで、さらに決済しても下がりません。',
  reduce: '{cap}倍まで減らす',
  moveStop: '損切りを近づける',
  addStop: '損切りを置く',
  keep: 'このままにする',
  kept: 'このままにしました。',
  change: '変更',
  advice: '予測ではなくRXNの目安です。このイベントをまたぐなら最大{cap}倍。カードが自分で動くことはありません。どの操作も先に確認する注文で、ポジションを増やすものはありません。',
  sources: '出典：<sources></sources>。時刻はお使いのタイムゾーンです。',
  reduceReview: {
    title: '{coin}を{cap}倍まで減らしますか？',
    what: '{size} {coin}を成行で決済します。決済のみ：ポジションを小さくすることしかできません。',
    left: '残り{size} {coin}、評価額{value}。現在の証拠金{margin}の{leverage}倍です。手数料は約{fee}。',
    whole: 'ポジション全体です。1ロット未満しか残らないためです。手数料は約{fee}。',
    act: '減らす',
  },
  stopReview: {
    title: '{coin}の損切りを動かす',
    field: '損切り価格',
    fires: '{move}の値動きで発動します。そこで約定すれば手数料込みで{result}。',
    problem: {
      NO_PRICE: '価格を入力してください。',
      SIDE: '価格の反対側です。すぐに発動してしまいます。',
      LOOSER: 'いまの損切り（{at}）より遠いです。ここでは損切りを近づけることしかできません。',
      PAST_LIQUIDATION: '清算価格（{at}）を越えています。',
    },
    note: 'ギャップでは、損切り価格から大きく離れて約定するか、約定しないことがあります。',
    act: '損切りを動かす',
  },
  after: '{kind, select, earnings {決算のあと} closed {再開のあと} other {{title}のあと}}',
  afterOf: '{coin}・{kind, select, earnings {決算のあと} closed {再開のあと} other {{title}のあと}}',
  jump: '{gap, select, yes {ギャップあり} other {ギャップなし}}：{span, select, report {決算をまたいで} other {5分間で}}{move}（{from} → {to}）。',
  jumpUnknown: 'いまはその時点前後の価格を読み取れません。',
  fired: {
    guard: 'Guardが{size} {coin}を{price}で決済しました{trigger, select, yes {（{at}に置いていました）} other {}}。',
    stop: '損切りが{size} {coin}を{price}で決済しました{trigger, select, yes {（{at}に置いていました）} other {}}。',
    liquidation: '清算：{size} {coin}、{price}。',
    close: '決済：{size} {coin}、{price}。',
    none: 'ポジションを決済したものはありません。',
  },
  dismiss: '閉じる',
  dismissOf: '{coin}の対応プランを閉じる',
} satisfies Messages['playbook'];

export default playbook;
