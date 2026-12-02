import type { Messages } from '../index.ts';

const pwa = {
  install: {
    go: 'RXNをインストール',
    share: '<icon></icon> 共有をタップし、ホーム画面に追加を選びます。',
  },
  alerts: {
    on: 'アラート',
    blocked: 'アラートがブロックされています',
    allow: 'ブラウザの設定でこのサイトの通知を許可してください。',
    full: 'RXNを閉じているときのアラートは、現在受け付けられません。RXNを開いている間は届きます。',
    account: 'このアカウントは、このネットワークからRXNを閉じているときにアラートを受け取る端末数が上限です。ここでRXNを開いている間は届きます。',
    busy: '本日はこのネットワークからの新しい端末が多すぎます。RXNを開いている間はアラートが届きます。',
  },
  bell: {
    title: '価格アラート · {coin}',
    field: '{coin}のアラート価格',
    add: '追加',
    none: '{coin}のアラートはまだありません。価格を入力すると、市場がその価格に達したときに通知します。',
    side: '{op, select, above {以上} other {以下}}',
    remove: '{price}{op, select, above {以上} other {以下}}のアラートを削除',
  },
  window: {
    full: '全画面表示',
    exitFull: '全画面表示を終了',
    close: '閉じる',
    openWindows: '開いているブロック',
    goOut: '別のモニターで開く',
    backToDesk: 'デスクに戻す',
    confirmInWallet: 'ウォレットで承認してください',
    outTray: '別のモニターのブロック',
    bringBack: '{title}を戻す',
    loading: '読み込み中',
    snap: 'ここに配置',
  },
  offline: {
    title: '接続がありません',
    retry: '再試行',
  },
  desktop: {
    title: 'RXNデスクトップ',
    soon: '取引はまもなく開始',
  },
  wayBack: {
    label: 'このページを離れる',
    terminal: 'ターミナルを開く',
    download: 'Windows版RXNを入手',
    home: 'ホーム',
  },
  aggCheck: {
    wait: '少々お待ちください。サインインが混み合っているため、AGGが簡単な確認を求めています。',
    wrongWay: 'RXNの予測市場の注文パネルから開いてください。',
    done: '完了しました。注文パネルに戻ってください。',
    failed: '確認を読み込めませんでした。このウィンドウを閉じて、もう一度お試しください。',
  },
} satisfies Messages['pwa'];

export default pwa;
