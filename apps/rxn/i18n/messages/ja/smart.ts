import type { Messages } from '../index.ts';

/** The smart order's words — the same keys as English's (`../en/smart.ts`). */
const smart = {
  label: '約定のしかた',
  passive: 'パッシブ',
  balanced: 'バランス',
  urgent: '即時',
  risk: { mayNot: '約定しない場合あり', after: '{s}秒後に成行', now: 'すぐ約定' },
  line: '{risk} · RXN手数料 {usd}',
  sum: { thin: '板が薄い', pastCap: 'スプレッドが広い' },
  thin: '板が薄すぎます',
  pastCap: 'スプレッドが{cap}より広い',
  noExits: 'バランスはTP/SLとリスク指定のサイズに非対応',
  about: '3つの約定方法について',
  aboutText: '同じ注文を3つの方法で約定させます。それぞれ現在の板でこのサイズについて計算します: 約定価格、Hyperliquidの手数料とRXNの手数料、仲値からの総コスト。パッシブ: 最良買い気配(売りなら最良売り気配)へのポストオンリー注文1件 — Hyperliquidのメイカー手数料。価格が離れると約定しないまま待つことがあります。バランス: チェイス — 最良価格にポストオンリーで置き、{cap}先まで追いかけます(このページを開いている間)。{s}秒後に残りは成行で、その価格を超えることはありません。即時: 今すぐ成行注文、仲値から{slip}以内。比較であって助言ではありません: 板は動きます。選択はこの端末に保存されます。',
  button: {
    way: '{way, select, reduce {決済} long {ロング} other {ショート}} {coin} · {fill}',
    noExits: 'バランス: TP/SLなし',
  },
  allIn: '総コスト {price}',
  press: {
    STALE: '板が更新されていません: 注文を置く価格がありません。更新されてからもう一度押してください。',
    MOVED: '行を表示した後に最良価格が動きました。確認してもう一度押してください。',
    NO_PRICE: '注文を置く最良価格がまだありません。少ししてからもう一度押してください。',
  },
} satisfies Messages['smart'];

export default smart;
