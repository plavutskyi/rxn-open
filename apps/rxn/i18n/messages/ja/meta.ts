import type { Messages } from '../index.ts';

const meta = {
  home: {
    title: 'RXN｜Hyperliquid全市場の無期限先物ターミナル',
    description: '株式・金・原油・FX・暗号資産の無期限先物を、Hyperliquidの全市場で24時間取引。注文前に総コストを確認でき、資金は常にご自身の口座にあります。',
    alt: 'RXN：すべての市場を、ひとつのターミナルで。日曜のNVDA、午前3時のBTC。NYSE休場中のNVDAを表示したRXNターミナル：チャート、板、注文パネル。',
  },
  trade: {
    title: 'RXNターミナル｜Hyperliquid全市場の無期限先物',
    description: 'Hyperliquid全市場のリアルタイムチャート、板、注文パネル、ポジション。暗号資産、株式、指数、金、原油、FXに対応。ウォレットなしで開けます。',
    alt: 'RXNターミナル：Hyperliquid全市場の無期限先物。暗号資産、株式、指数、上場前企業、金、原油、FX。ウォレットなしで開けます。',
    heading: 'RXNターミナル：Hyperliquid全市場の無期限先物',
  },
  docs: {
    title: 'RXNドキュメント｜キー・手数料・Guard・入金',
    description: 'RXNの仕組み：取引はできても出金できないキー、手数料、Builderアドレス、Guard、入金、AIエージェント、無期限先物のリスク。',
    alt: 'RXNドキュメント：RXNの仕組み。キー、手数料、Guard、入金、無期限先物のリスク。',
  },
  points: {
    title: 'RXNポイント｜シーズン1の順位',
    description: 'RXNシーズン1のポイント：あなたのポイント、順位、上位ウォレット。RXNで支払ったBuilder手数料から算出します。ポイントに現金価値はありません。',
    alt: 'RXNポイント・シーズン1：RXNで支払ったBuilder手数料に応じたポイント、あなたの順位と上位ウォレット。12週間。ポイントに現金価値はありません。',
  },
  leaderboard: {
    title: 'RXNランキング｜取引高と損益の上位トレーダー',
    description: 'RXNシーズン1の上位トレーダーを取引高と損益で。今週、直近4週、シーズン全体。Hyperliquidの公開データから算出します。',
    alt: 'RXNランキング：シーズン1のRXN上位トレーダーを取引高と損益で。今週、直近4週、シーズン全体。',
  },
  referrals: {
    title: 'RXN友達紹介｜RXN手数料の25%を毎週支払い',
    description: 'RXNの紹介リンクを共有すると、紹介したトレーダーが支払うRXN手数料の25%を初回取引から12か月間受け取れます。毎週月曜日にUSDCで支払い。',
    alt: 'RXN友達紹介：リンクを共有して、紹介したトレーダーが支払うRXN手数料の25%を初回取引から12か月間。毎週月曜日にUSDCで支払い。',
  },
  portfolio: {
    title: 'RXNポートフォリオ｜Hyperliquid口座を1ページで',
    description: '口座評価額と損益の推移、残高、ポジション、未約定注文、約定履歴、資金調達料、入出金。Hyperliquid口座を閲覧のみで表示します。',
    alt: 'RXNポートフォリオ：Hyperliquid口座を1ページで。評価額と損益の推移、残高、ポジション、注文、履歴。閲覧のみ。',
  },
  markets: {
    title: 'RXNマーケット｜Hyperliquid無期限先物の全銘柄',
    description: 'Hyperliquidの全無期限先物のリアルタイム価格、24時間騰落率、取引高、未決済建玉、資金調達率。暗号資産、株式、指数、コモディティ、FX。',
  },
  agents: {
    title: 'RXNエージェント｜AI自動売買をご自身の口座で',
    description: 'トレーダーが作ったAIエージェントを、Hyperliquidの実際の約定でランク付け。決めた予算で実行できます。作成者は勝ち負けにかかわらずRXN手数料の30%を受け取ります。',
    alt: 'RXNエージェント：エージェントを選ぶと、ご自身のHyperliquid口座で代わりに取引します。実際の約定でランク付け。作成者は勝ち負けにかかわらずRXN手数料の30%を受け取ります。',
  },
  apps: {
    title: 'RXNを入手｜Webアプリ・Windows・Android・Telegram',
    description: 'どのスマホやPCにもRXNをWebアプリとしてインストールできます。WindowsとAndroidのアプリ、Telegramボットは公開され次第ここにダウンロードボタンが付きます。',
    alt: 'RXNを入手：Webアプリは今すぐブラウザからインストールできます。WindowsとAndroidのアプリ、Telegramボットは近日公開。',
  },
} satisfies Messages['meta'];

export default meta;
