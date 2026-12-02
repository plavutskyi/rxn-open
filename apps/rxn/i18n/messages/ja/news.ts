/**
 * Words of rxn.gg/news: the list, the sections, an article's frame, the author, how the desk works and its
 * method, written whole by the server (lib/news/pages.ts). An article's own words are its file's (content/news), and
 * its translations' (content/news/<lang>/). The titles and descriptions for search are `meta`; English's are the same
 * as `lib/site.ts` PAGES (a test keeps them so).
 */
const news = {
  skip: 'コンテンツへスキップ',
  blog: 'ブログ',
  sub: 'レッスン、市場、そして私たちが作っているもの。すべての数値はデータから読み取っています。',
  howWeWork: '制作方針',
  methodology: '算出方法',
  rss: 'RSSフィード',
  sections: 'カテゴリー',
  all: 'すべて',
  empty: {
    title: '最初の記事を準備中です。',
    text: '市場データは、確認と承認を経てから公開します。',
  },
  // The blog's sections (lib/news/article.ts CATEGORIES): a name, and a line under it on its page.
  category: {
    news: { name: 'ニュース', line: 'Hyperliquidの市場でいま起きたことを、数字で伝えます。' },
    learn: { name: '学ぶ', line: 'RXNと無期限先物の仕組み。手数料、注文、リスク、ターミナルをわかりやすく解説します。' },
    'stocks-indices': { name: '株式・指数', line: 'Hyperliquidの株式・指数の無期限先物。決算、開示書類、取引所の休場中の取引を扱います。' },
    crypto: { name: '暗号資産', line: 'ビットコイン、イーサリアムをはじめとするHyperliquidの暗号資産を、数字で伝えます。' },
    'commodities-fx': { name: '金・原油・為替', line: 'Hyperliquidの無期限先物で取引される金、銀、原油、為替を、数字で伝えます。' },
    predictions: { name: '予測市場', line: 'RXNとHyperliquidの予測市場。どんな市場か、どう決済されるか、何が取引されたか。' },
    'rxn-updates': { name: 'RXNの最新情報', line: 'RXNターミナルの新機能と、その仕組み。' },
  },
  categoryEmpty: {
    title: 'このカテゴリーにはまだ記事がありません。',
    text: '記事はすべて、公開前に人が承認します。',
  },
  chip: {
    draft: '下書き · 未承認',
    sample: 'サンプル · rxn.ggには非掲載',
    corrected: '訂正あり',
    english: '英語版',
  },
  // {when}: a day and a time, «2 Nov 2026, 10:00 UTC».
  published: '公開：{when}',
  notPublished: '未公開',
  updated: '更新：{when}',
  seeCorrections: '訂正を見る',
  corrections: '訂正',
  // {ticker}: the market's ticker without the «$», «NVDA».
  trade: 'RXNで{ticker}を取引',
  tradeAny: 'RXNで取引',
  made: {
    guide: 'すべての数値はrxn.gg/docsに記載されたもので、コードで確認しています。',
    data: 'データをもとに作成。すべての数値をコードで確認しています。',
    approved: '公開前に人が承認しています。',
    notApproved: 'まだ人による承認を受けていません。',
  },
  sources: '出典',
  // {n}: whole minutes. The contents of a long article; the lessons at the top of the blog.
  minRead: '{n}分で読めます',
  onThisPage: 'このページの内容',
  keepLearning: '続けて学ぶ',
  startHere: 'ここから始める',
  startHereLine: 'ターミナルの実際の画面で、一歩ずつ。',
  latest: '最新',
  // An article read in another language: one translated, and one not yet translated (shown in English).
  // {language}: the language's own name, «Українська».
  translated: '英語からの翻訳です。数値はすべて原文のもので、コードで照合しています。',
  readEnglish: '英語で読む',
  untranslated: 'この記事はまだ{language}に翻訳されていません。英語版を表示しています。',
  breadcrumb: 'パンくずリスト',
  author: {
    line: 'Hyperliquidの市場を数字で。モデルが下書きし、すべての数値をコードで確認し、すべての記事を人が承認します。',
    articles: '記事',
    none: 'まだ記事はありません。',
    noneText: '記事はすべて、公開前に人が承認します。',
  },
  steps: {
    title: '仕組み',
    read: '取得',
    readText: 'コードがHyperliquidの公開データを読み取ります。モデルが数値を推測することはありません。',
    draft: '執筆',
    draftText: 'モデルがその数値をもとに英語で本文を書き、サイトの各言語に翻訳します。',
    check: '確認',
    checkText: '本文と各翻訳のすべての数値をコードがデータと照合し、表現も私たちのルールに沿っているかを確認します。',
    approve: '承認',
    approveText: '人が英語の記事を読み、承認します。承認なしに公開されるものはありません。',
  },
  how: {
    sub: 'モデルが下書きし、コードがすべての数値を確認し、人がすべての記事を承認します。',
    rules: '編集ルール',
    rule1: '事実と数値を、その出典とUTCの時刻とともに伝えます。',
    rule2: '予測、助言、利益の約束はしません。',
    rule3: '他媒体の記事は転載しません。示すのは事実、数値、一次情報源へのリンクです。',
    rule4: '訂正は日付を付けて、記事の冒頭と末尾に掲載します。',
    model: 'モデルがすること、しないこと',
    model1: 'モデルは、コードがすでに読み取った数値をもとに文章を書きます。数値を決める権限はありません。記事のデータにない数値が本文に含まれていれば、その記事は人の目に届く前に止まります。',
    model2: '記事はすべて公開前に人が読み、修正や取り下げを行えます。自動で公開されるものはありません。',
    languages: '他の言語',
    languages1: '記事は英語で書かれ、人が承認した後にサイトの他の言語へ翻訳されます。翻訳のすべての数値、ティッカー、リンクが原文と一致するかをコードが確認し、通らなかった翻訳は表示せず、代わりに英語の本文を表示します。',
    mistakes: '誤りについて',
    mistakes1: '誤りがあれば修正し、何をいつ変更したかを記事に明記します。変更日は公開日の横に表示されます。',
  },
  method: {
    sub: '数値の出典と、端数の丸め方。',
    data: 'データ',
    source: '出典。',
    sourceText: 'Hyperliquidの公開API：市場、価格、ローソク足、資金調達率、未決済建玉。',
    time: '時刻。',
    timeText: 'UTC。1日はUTCの00:00から24:00まで、週末はUTCの土曜日と日曜日です。',
    volume: '取引高。',
    volumeText: '想定元本ベース、米ドル建て。ローソク足から推定した場合は、記事にその旨を記載します。',
    rounding: '端数処理。',
    roundingText: '有効数字2〜3桁。記事の各数値は出典とともにデータに保存され、コードが本文と照合します。',
    weekend: '週末と祝日の価格',
    weekendText: 'HIP-3市場は、原資産を上場する取引所が休場している間も含めて24時間取引されています。週末の価格は取引開始まで板から決まるため、原資産の寄り付き価格から乖離することがあります。',
    dont: '私たちがしないこと',
    dontText: '価格を予測したり、何を取引すべきかを勧めたりはしません。rxn.gg/newsの数値は、記載された時点でHyperliquid上で起きたことを示すものです。',
  },
  lost: {
    title: 'ページが見つかりません',
    text: 'この記事はrxn.ggにありません。',
    all: 'すべての記事',
  },
  unavailable: {
    title: 'まもなく復旧します',
    text: '現在、ブログを利用できません。',
    open: 'ターミナルを開く',
  },
  // A search result's words for each page; {name}: a section's name.
  meta: {
    list: { title: 'RXNブログ｜Hyperliquidの市場を数字で', description: 'Hyperliquid市場のデータ記事。HIP-3の株式・指数・コモディティ、資金調達率、新規上場、週末の取引まで。すべての数値はデータから読み取っています。' },
    howWeWork: { title: '制作方針｜RXNブログ', description: 'RXNブログの作り方。Hyperliquidのデータからモデルが下書きし、コードがすべての数値を確認し、人がすべての記事を承認します。' },
    methodology: { title: '算出方法｜RXNブログ', description: 'RXNブログの数値の出典と算出方法。Hyperliquidの公開API、UTC基準の1日、想定元本ベースの取引高、端数処理、週末の価格について。' },
    author: { title: 'RXN Data Desk｜RXNブログ', description: 'RXN Data Deskは、Hyperliquidの市場を数字で伝えます。モデルが下書きし、すべての数値をコードで確認し、人が承認しています。' },
    category: '{name}｜RXNブログ',
    article: '{title}｜RXNブログ',
    lost: '見つかりません｜RXNブログ',
    lostText: 'このページはrxn.ggにありません。',
    unavailable: '利用できません｜RXNブログ',
    previewAlt: 'RXN — すべての市場を、ひとつのターミナルで。暗号資産、株式、指数、上場前企業、金、原油、為替。無期限先物を24/7で。Hyperliquid上に構築。',
  },
};

export default news;
