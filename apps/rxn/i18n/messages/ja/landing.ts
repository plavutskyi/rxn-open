import type { Messages } from '../index.ts';

const landing = {
  nav: {
    label: 'メイン',
    brand: 'RXN、ページの先頭へ',
    x: 'RXNのXアカウント',
    menu: 'メニュー',
    leaderboard: 'ランキング',
  },
  cta: {
    open: 'ターミナルを開く',
    start: '取引を始める',
    demo: 'デモ取引を試す',
    openFull: 'ターミナルを開く',
    practice: 'リアルタイム価格でデモ取引',
    more: 'もっと見る',
  },
  invite: {
    line: '{code} さんからの招待です。まずはデモ取引で：ビットコインをリアルタイム価格で、ウォレット不要。',
  },
  hero: {
    title: '<line>{market}を、{when, select, sat {土曜日に} sun {日曜日に} other {いつでも}}。</line><line>年中無休。</line>',
    titlePlain: 'NVDAを、いつでも。年中無休。',
    rotate: 'NVDA · ゴールド · テスラ · 原油 · S&P 500',
    sub: 'Hyperliquidの全市場をひとつのターミナルで。清算の手前にGuard、クリック前にコストのすべてを。',
  },
  status: {
    nyse: 'NYSE <b>{state}</b>',
    state: '{state, select, open {取引中} other {休場中}}',
    newYork: 'ニューヨーク {time}',
    timeFallback: '月 9:30',
    rxn: 'RXNは取引可能',
  },
  ticker: {
    label: 'Hyperliquidのリアルタイム市場データ',
  },
  safety: {
    title: 'ターミナルです。\n資金は預かりません。',
    link: '取引用キーの仕組み',
    wallet: {
      tag: 'あなたのウォレット',
      title: '署名するのはすべてあなた',
      line: '入金と出金はHyperliquid上でのみ、あなたの署名で行われます。署名1回で取引用キーが有効になります。',
    },
    terminal: {
      tag: 'RXNターミナル',
      title: '取引はできても、出金はできない',
      line: 'チャート、板、注文パネル、Guard。持っているのは取引専用のキーだけで、有効期間は{min}〜{max}日。期限が来たら再署名します。',
    },
    account: {
      tag: 'Hyperliquid口座',
      title: '資金はここにあります',
      line: '証拠金とポジションは、あなた名義のHyperliquid口座にあります。約定も決済もそこで行われます。',
    },
    signs: 'キーに署名',
    sends: '注文を送信',
    fine: '取引にはリスクが伴います。相場が急変すると、Guardは不利な価格で約定することがあります。',
    can: {
      title: 'RXNキーにできること',
      orders: '注文の発注と取消',
      guard: 'Guardの損切りを設定',
      close: 'ポジションの決済',
    },
    never: {
      title: '決してできないこと',
      withdraw: '資金の出金',
      transfer: '第三者への振替',
      outlive: '{max, plural, other {#日間}}を超えて使われること',
    },
  },
  markets: {
    title: 'すべての市場を、\nひとつの画面で。',
    shares: 'ここでの株式と指数は、価格に連動する無期限先物です。株式そのものではありません。',
    seeAll: 'すべての市場を見る',
    live: 'Hyperliquidからリアルタイム',
  },
  screener: {
    counts: {
      all: '{n, plural, other {市場}}',
      stocks: '{n, plural, other {米国株、24時間}}',
      crypto: '{n, plural, other {暗号資産の無期限先物}}',
      other: '{n, plural, other {指数・コモディティ・FXなど}}',
    },
    label: 'Hyperliquidのリアルタイム市場データ',
    kinds: '市場の種類',
    tabs: { all: 'すべて', crypto: '暗号資産', stocks: '株式', indices: '指数', commodities: 'コモディティ', fx: 'FX' },
    kind: { crypto: '暗号資産', stocks: '株式', indices: '指数', commodities: 'コモディティ', fx: 'FX', preipo: '上場前', rates: '金利' },
    market: '市場',
    price: '価格',
    change: '24時間',
    volume: '取引高',
    funding: '資金調達率/時',
    loading: '市場データを読み込み中…',
    // The screener's markets by the names a reader of this language knows them.
    names: { btc: 'ビットコイン', nvda: 'エヌビディア', gold: 'ゴールド', sp500: 'S&P500', eth: 'イーサリアム', oil: 'WTI原油', tsla: 'テスラ', eur: 'ユーロ/ドル' },
  },
  weekend: {
    title: '週末も、\nずっと取引。',
    hours: '時間。金曜の引けから月曜の寄り付きまで、株式、金、原油の取引が続きます。',
  },
  clock: {
    dayShort: '{day, select, fri {金} sat {土} sun {日} other {月}}',
    when: '{day} {time}',
  },
  moments: {
    closed: {
      tag: '24時間365日',
      title: 'ウォール街が閉まっても、RXNは閉まりません。',
      line: '株式、金、原油は夜間も週末も取引が続きます。米国市場の次の取引開始時刻は注文パネルに表示されます。',
    },
    scalp: {
      tag: 'スキャルピング',
      title: '午前3時でも、1秒足。',
      line: 'ティックチャートと1秒足、板と歩み値。街が眠っている間も、リアルタイムで。',
    },
    guard: {
      tag: 'Guard',
      title: '損切りが、見張り続ける。',
      line: '清算されうるポジションには、エントリーと清算の間にGuardが置かれます。初期設定でオン。',
    },
    practice: {
      tag: 'デモ取引',
      title: 'デモ資金で予行演習。',
      line: '自分の資金を入れる前に、Hyperliquid本体の無期限先物をリアルタイム価格で。ターミナルの注文パネルと手数料もそのままです。',
    },
    bell: {
      tag: 'あなたの口座',
      title: '寄り付きの鐘が鳴る頃、もう準備は万全。',
      line: '金曜の引けから月曜の寄り付きまで、同じチャート、同じ板、同じアカウント。',
    },
  },
  figure: {
    times: '{n}倍',
    upTo: '最大{n}倍',
    days: '{n, plural, other {#日}}',
    daysShort: '{n}日',
  },
  tools: {
    title: 'すべては、\n次のティックのために。',
    scalp: {
      tag: 'スキャルピング画面',
      title: '1秒足。価格ごとの約定。',
      alt: 'RXNのScalpビュー：取引所の刻み幅の板と、各価格での約定',
    },
    risk: {
      tag: 'リスクからサイズ',
      title: 'リスクを選ぶだけ。サイズは注文パネルが決めます。',
      result: '= {size}',
      stop: '損切り {stop}',
    },
    guard: {
      tag: 'Guard',
      title: '清算までの{share}の位置に損切り。',
      line: 'Hyperliquid上で、清算されうるすべてのポジションに。初期設定でオン。',
      entry: 'エントリー',
      liq: '清算',
    },
    chase: {
      tag: 'チェイスとスケール',
      title: '価格に追従するポストオンリー注文。',
      alt: 'RXNチケットの「その他の設定」のチェイス：上限まで価格を追うポストオンリー注文',
    },
    desk: {
      tag: 'あなたのデスク',
      title: '一度並べたら、そのまま。',
      alt: 'パソコンのRXNターミナル：チャート、板、約定、注文チケットが1画面に',
    },
  },
  predictions: {
    eyebrow: '予測市場',
    title: 'イベントも取引できます。',
    open: '予測市場を開く',
    // The card's live event: over it while it is live; while the list is read; with nothing to show.
    live: 'ライブ',
    loading: 'マーケットを読み込み中…',
    none: 'いま表示できるライブ価格はありません。一覧はワンタップで開けます。',
  },
  cost: {
    title: '注文前に、\nコストのすべてを。',
    cap: 'RXNの手数料はHyperliquid自体の手数料に上乗せされます。TWAP注文にはRXNの手数料はかかりません。',
    more: '手数料の仕組み',
  },
  fees: {
    what: {
      standard: '暗号資産と標準市場',
      growth: 'グロースモードの市場（株式の多くを含む）',
      postOnly: 'ご自身で出すポストオンリーの指値注文',
      algo: 'チェイスやスケールのポストオンリー注文',
    },
  },
  calc: {
    title: 'RXNの手数料はいくら？',
    size: 'ポジションサイズ',
    kind: '注文タイプ',
    kinds: { standard: '標準市場', growth: 'グロースモード', algo: 'チェイス / スケール', postOnly: 'ご自身のポストオンリー指値' },
    fee: 'RXN手数料',
    of: '{size}の{rate}',
  },
  agents: {
    eyebrow: 'エージェント',
    early: 'アーリーアクセス',
    readOnly: '現在は閲覧のみ',
    title: 'エージェントに渡すのは予算。\n鍵ではありません。',
    figures: {
      tools: '市場を読み取るツール',
      days: '最長の委任期間',
      withdraw: '出金の手段',
    },
    mandate: {
      label: 'エージェント用に署名する上限の例',
      head: 'エージェントの上限',
      tag: '例',
      loss: '損失上限',
      size: 'ポジション上限',
      guard: 'Guard',
      guardValue: '清算されうるポジションに',
      note: 'ウォレットで一度だけ署名。決済は常に実行できます。',
    },
    board: {
      title: 'または、ランキングから選ぶ',
      ranked: '実際の約定{n}回から順位付け',
      fresh: '新規',
      'funding-harvest': '全市場',
      'trend-rider': 'BTCとETH',
      'earnings-guard': '米国株の無期限先物',
      'weekend-index': 'S&P 500無期限先物',
    },
    link: 'エージェントを見る',
  },
  practice: {
    eyebrow: 'デモ取引',
    title: '本番の前に練習を。',
    line: 'Hyperliquid自身の無期限先物で{balance}のデモ資金。ウォレット不要。',
    figures: {
      balance: 'デモ残高',
      replay: '前日の相場をリプレイする最高速度',
    },
  },
  partners: {
    title: 'トレーダーを紹介して、\n手数料の{share}を受け取る。',
    line: '紹介したトレーダーが支払うRXN手数料が対象。初回取引から{months, plural, other {#か月間}}。',
    fine: '対象は新規トレーダーのみ。ご自身のウォレットは含まれません。',
    steps: {
      share: { title: 'リンクを共有' },
      trade: { title: 'RXNで取引' },
      paid: { title: 'USDCで受け取り' },
    },
    go: '友達紹介を開く',
    creators: {
      tag: 'エージェント作成者',
      line: 'エージェントの取引で支払われるRXN手数料が対象。勝ち負けにかかわらず受け取れます。実際の約定でランク付け。',
      go: 'エージェントを作る',
    },
  },
  blog: {
    eyebrow: 'ブログ',
    title: '数字で見るマーケット。',
    all: 'すべての記事',
    english: '英語',
    day: '{year}年{month}{day}日',
  },
  start: {
    title: '最初の取引まで4ステップ。',
    connect: { title: '接続', line: 'いつものEVMウォレットで。Rabby、MetaMaskなど何でも使えます。' },
    fund: { title: '入金', line: 'どのネットワークからでも、1分ほどで入金できます。資金はあなた自身のHyperliquidアカウントに置かれます。' },
    enable: { title: '取引を有効化', line: '署名は1回。取引はできても出金できないキーです。' },
    trade: { title: '取引', line: '選んだリスクからサイズを決定。初期設定で清算の手前にGuard。' },
    paused: '取引はまもなく開始',
    pausedLine: 'すべての市場はすでにターミナルで公開中。閲覧だけならウォレット不要です。',
  },
  faq: {
    title: 'よくある質問',
    docs: 'ドキュメントを読む',
    money: {
      q: '資金はどこにありますか？',
      a: 'ご自身のHyperliquid口座に、あなた名義であります。RXNが資金を預かることはありません。入金と出金はHyperliquid上でのみ、あなたのウォレットの署名で行われます。',
    },
    key: {
      q: 'RXNキーで出金できますか？',
      a: 'いいえ。取引はできますが、出金や振替はできず、有効期間は{min}〜{max}日です。ただし、キーが出した注文で証拠金を失うことはあります。',
    },
    wallet: {
      q: '見るだけでもウォレットは必要ですか？',
      a: 'いいえ。すべての市場、チャート、板はウォレットなしで開けます。デモ取引ではリアルタイム価格で{balance}を使えます。ウォレットの接続が必要なのは、本番で取引するときだけです。',
    },
    cost: {
      q: '費用はいくらですか？',
      a: 'Hyperliquidの手数料にRXNの手数料が加わります。暗号資産と標準市場は{standard}、グロースモードの市場（株式の多くを含む）は{growth}、チェイスやスケールのポストオンリー注文は{algo}、ご自身で出すポストオンリーの指値注文は{postOnly}。注文パネルは署名前に総コストを表示します。',
    },
    stocks: {
      q: 'ここで取引する株は、本物の株式ですか？',
      a: 'いいえ。価格に連動する無期限先物です。所有権、配当、議決権はありません。',
    },
    sunday: {
      q: '日曜日に株式をどう取引するのですか？',
      a: 'Hyperliquid上に構築された取引所の株式無期限先物は、24時間取引されています。米国の取引時間外は各取引所の板で価格が決まるため、値動きやスプレッドが大きくなることがあります。米国市場の次の取引開始時刻は注文パネルに表示されます。',
    },
    guard: {
      q: 'Guardなら確実に決済できますか？',
      a: 'いいえ。GuardはHyperliquid上の損切りで、エントリーから清算までの{share}の位置に置かれます。相場が急変すると、損切りは不利な価格で約定することがあります。',
    },
    independent: {
      q: 'RXNはHyperliquidの一部ですか？',
      a: 'いいえ。RXNはHyperliquidの公開APIを使って構築された独立したターミナルです。注文はHyperliquidに送られ、そこで決済されます。',
    },
  },
  final: {
    closed: '米国市場は休場。\nRXNは、眠らない。',
    open: '米国市場は取引中。\nRXNは、眠らない。',
  },
} satisfies Messages['landing'];

export default landing;
