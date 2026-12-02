/** Where a bot runs now in Japanese, from `../en/botsWhere.ts`: the same keys, the same placeholders. */
const botsWhere = {
  app: 'このパソコンのRXNアプリで動きます。RXNが取引ページを開いている間は、ウィンドウを閉じても続きます。',
  tab: 'このタブを開いている間だけ動きます。',
  window: 'このウィンドウを開いている間だけ動きます。',
  elsewhere: '別のタブかウィンドウで動いています。',
  trayOpen: 'RXNを開く',
  trayStopAll: 'すべてのボットを停止',
  trayQuit: 'RXNを終了',
  trayRunning: 'RXN · {n, plural, other {#件のボットが稼働中}}',
  awayTitle: 'ボットは動き続けています',
  awayBody: 'パソコンが動いている間、RXNがボットを動かします。時計の横のRXNアイコンから開く・終了できます。',
  stopAllNote: 'すべてのボットをすぐに止めます——オートパイロットの実行、コピー、グリッド、Chase——Hyperliquid 上の注文と、このブラウザーやアプリで RXN から始めた TWAP を取り消します。ほかの場所で始めた TWAP は動き続けます。保有ポジションのストップは決済するまで残ります。',
  stopAllNoteShadow: 'すべての実戦ボットをすぐに止めます——オートパイロットの実行、コピー、グリッド、Chase——Hyperliquid 上の注文と、このブラウザーやアプリで RXN から始めた TWAP を取り消します。ほかの場所で始めた TWAP は動き続けます。保有ポジションのストップは決済するまで残ります。シャドーのボットは動き続けます：それぞれのカードで止めてください。',
  stopAllLine: 'すべてのボットを止めて注文を取り消します。保有ポジションのストップは残ります。',
  stopAllLineShadow: 'すべての実戦ボットを止めて注文を取り消します。シャドーのボットは動き続けます。',
  details: '詳細',
  leftGrid: '{coin}のグリッド',
  leftChase: '{coin}のChase',
  leftTwaps: 'RXNで始めたTWAP {n, plural, other {#件}}',
  leftTwapsUnread: 'RXNで始めたTWAP（Hyperliquidが一覧を返しませんでした）',
  stopLeft: 'まだ止まっていません：{what}。動き続けている可能性があります——もう一度「すべて停止」を押すか、ターミナルで止めてください。',
};

export default botsWhere;
