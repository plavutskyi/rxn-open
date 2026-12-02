import type { Messages } from '../index.ts';

const apps = {
  title: 'RXNを入手',
  sub: 'どの画面で取引しても、同じターミナルと同じアカウント。',
  ready: '利用可能',
  web: {
    title: 'スマホ・Mac用ショートカット',
    line: 'インストーラー不要でiPhone、iPad、Androidのホーム画面やMacのDockにrxn.ggアイコンを追加し、独立ウィンドウで開きます。',
  },
  ships: {
    desktop: {
      line: '専用ウィンドウのターミナルを複数モニターにまたがって。署名はこれまでどおりブラウザのウォレットで行います。まだ署名がないため、Windows が確認を求めることがあります。',
      action: 'Windows版をダウンロード',
    },
    android: {
      line: "Solana Seekerストアで公開中——Solana SeekerおよびAndroid向けの全画面ネイティブRXNアプリ。",
      action: 'Android版をダウンロード',
    },
    bot: {
      line: '価格・資金調達率・清算のアラート、/statusコマンドでポジション確認、RXNで開く取引リンク。',
      action: 'Telegramで開く',
      actionNamed: '{bot}を開く',
    },
  },
  more: 'AIエージェントで取引しますか？<docs>ドキュメントでエージェントについて読む</docs>、または<terminal>ターミナルを開く</terminal>',
  install: {
    go: 'ショートカットを追加',
    installed: 'この端末にインストール済みです。ホーム画面またはアプリ一覧からRXNを開いてください。',
    share: '<icon></icon> <b>共有</b>をタップし、<b>ホーム画面に追加</b>を選びます。',
    elsewhere: 'ChromeとEdge：アドレスバーまたはメニューの「インストール」。MacのSafari：ファイル → Dockに追加。',
    apple: 'iPhoneまたはiPadの場合：共有 → ホーム画面に追加。',
  },
} satisfies Messages['apps'];

export default apps;
