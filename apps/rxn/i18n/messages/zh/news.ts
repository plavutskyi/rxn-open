/**
 * Words of rxn.gg/news in Simplified Chinese: the list, the sections, an article's frame, the author, how the
 * desk works and its method, written whole by the server (lib/news/pages.ts). An article's own words are its
 * translation's (content/news/zh/). The titles and descriptions for search are `meta`.
 */
const news = {
  skip: '跳到正文',
  blog: '博客',
  sub: '课程、市场,以及我们在做的事。每个数字都取自数据。',
  howWeWork: '我们如何工作',
  methodology: '方法说明',
  rss: 'RSS 订阅',
  sections: '栏目',
  all: '全部',
  empty: {
    title: '首批文章即将发布。',
    text: '市场数据经过核对和审核后才会上线。',
  },
  // The blog's sections (lib/news/article.ts CATEGORIES): a name, and a line under it on its page.
  category: {
    news: { name: '新闻', line: 'Hyperliquid 市场上刚刚发生了什么，用数字说话。' },
    learn: { name: '学院', line: 'RXN 和永续合约如何运作：费用、订单、风险和交易终端，用平实的语言讲清楚。' },
    'stocks-indices': { name: '股票与指数', line: 'Hyperliquid 上的股票和指数永续合约：财报、公告，以及交易所休市时的交易。' },
    crypto: { name: '加密货币', line: 'Hyperliquid 上的比特币、以太坊和其他加密货币，用数字说话。' },
    'commodities-fx': { name: '黄金、原油与外汇', line: 'Hyperliquid 上的黄金、白银、原油和外汇永续合约，用数字说话。' },
    predictions: { name: '预测', line: 'RXN 和 Hyperliquid 上的预测市场：是什么、如何结算、成交了什么。' },
    'rxn-updates': { name: 'RXN 动态', line: 'RXN 交易终端有哪些新功能，以及它们如何运作。' },
  },
  categoryEmpty: {
    title: '本栏目暂无文章。',
    text: '每篇文章上线前都由人工审核。',
  },
  chip: {
    draft: '草稿 · 未审核',
    sample: '示例 · 未在 rxn.gg 发布',
    corrected: '已更正',
    english: '英文',
  },
  // {when}: a day and a time, «2 Nov 2026, 10:00 UTC».
  published: '发布于 {when}',
  notPublished: '未发布',
  updated: '更新于 {when}',
  seeCorrections: '查看更正',
  corrections: '更正',
  // {ticker}: the market's ticker without the «$», «NVDA».
  trade: '在 RXN 上交易 {ticker}',
  tradeAny: '在 RXN 上交易',
  made: {
    guide: '文中每个数字都是 rxn.gg/docs 所列的数字，并经代码核对。',
    data: '根据数据撰写初稿，每个数字都经代码核对。',
    approved: '发布前经人工审核。',
    notApproved: '尚未经人工审核。',
  },
  sources: '来源',
  // {n}: whole minutes. The contents of a long article; the lessons at the top of the blog.
  minRead: '阅读约 {n} 分钟',
  onThisPage: '本页内容',
  keepLearning: '继续学习',
  startHere: '从这里开始',
  startHereLine: '一步一步,配终端真实界面。',
  latest: '最新',
  // An article read in another language: one translated, and one not yet translated (shown in English).
  // {language}: the language's own name, «Українська».
  translated: '译自英文。所有数字均与原文一致，并经代码核对。',
  readEnglish: '阅读英文原文',
  untranslated: '本文尚未译成{language}，以下为英文原文。',
  breadcrumb: '面包屑导航',
  author: {
    line: '用数字看 Hyperliquid 市场。由模型撰写初稿，每个数字都经代码核对，每篇文章都经人工审核。',
    articles: '文章',
    none: '暂无文章。',
    noneText: '每篇文章上线前都由人工审核。',
  },
  steps: {
    title: '工作流程',
    read: '读取',
    readText: '代码读取 Hyperliquid 的公开数据。没有任何数字由模型猜测。',
    draft: '撰写',
    draftText: '模型根据这些数字用英文撰写正文，再译成本站的各种语言。',
    check: '核对',
    checkText: '代码将正文和每个译本中的每个数字与数据逐一比对，并按我们的规则检查用词。',
    approve: '审核',
    approveText: '由人工阅读英文文章并批准发布。未经这一步，任何内容都不会上线。',
  },
  how: {
    sub: '模型撰写初稿，代码核对每个数字，每篇文章都经人工审核。',
    rules: '我们的规则',
    rule1: '只写事实和数字，并注明来源和 UTC 时间。',
    rule2: '不做预测，不提供建议，不承诺任何收益。',
    rule3: '不转载其他媒体的报道：只引用事实、数字，并附上原始来源链接。',
    rule4: '更正会标注在文章的开头和结尾，并注明日期。',
    model: '模型做什么、不做什么',
    model1: '模型只围绕代码已经读取的数字组织语句，无权决定任何数字。如果正文中出现文章数据里没有的数字，文章会在人工看到之前就被拦下。',
    model2: '每篇文章上线前都由人工阅读，审核人可以修改或撤下。任何内容都不会自动发布。',
    languages: '其他语言',
    languages1: '每篇文章都先用英文撰写，经人工审核后再译成本站的其他语言。代码会核对译本中的每个数字、交易代码和链接都与原文一致；未通过核对的译本不会显示，页面会改为显示英文原文。',
    mistakes: '勘误',
    mistakes1: '如果我们出错，会修正并在文章中说明：改了什么、何时修改。修改日期显示在发布日期旁边。',
  },
  method: {
    sub: '我们的数字从哪里来，以及如何取整。',
    data: '数据',
    source: '来源。',
    sourceText: 'Hyperliquid 公开 API：市场、价格、K线、资金费率和持仓量。',
    time: '时间。',
    timeText: '采用 UTC。一天从 UTC 00:00 到 24:00；周末指 UTC 时间的周六和周日。',
    volume: '成交额。',
    volumeText: '名义价值，以美元计。凡是根据K线估算的，文章都会注明。',
    rounding: '取整。',
    roundingText: '保留两到三位有效数字。文章中的每个数字都连同其来源保存在文章数据中，代码据此核对正文。',
    weekend: '周末和节假日价格',
    weekendText: 'HIP-3 市场全天候交易，标的资产所在交易所休市时也照常交易。开盘前的周末价格来自订单簿，因此可能偏离标的资产的开盘价。',
    dont: '我们不做什么',
    dontText: '我们不预测价格，也不建议任何人交易什么。rxn.gg/news 上的数字描述的是 Hyperliquid 上在所注明时间发生的情况。',
  },
  lost: {
    title: '页面不存在',
    text: 'rxn.gg 上没有这篇文章。',
    all: '全部文章',
  },
  unavailable: {
    title: '即将恢复',
    text: '博客暂时无法访问。',
    open: '打开交易终端',
  },
  // A search result's words for each page; {name}: a section's name.
  meta: {
    list: { title: 'RXN 博客 | 用数字看 Hyperliquid 市场', description: 'Hyperliquid 市场数据报道：HIP-3 股票、指数和大宗商品，资金费率、新上线市场和周末交易。每个数字都取自数据。' },
    howWeWork: { title: '我们如何工作 | RXN 博客', description: 'RXN 博客如何制作：模型根据 Hyperliquid 数据撰写初稿，代码核对每个数字，每篇文章都经人工审核。' },
    methodology: { title: '方法说明 | RXN 博客', description: 'RXN 博客的数字从哪里来：Hyperliquid 公开 API、UTC 日、名义成交额、取整规则和周末价格。' },
    author: { title: 'RXN Data Desk | RXN 博客', description: 'RXN Data Desk 用数字报道 Hyperliquid 市场：模型撰写初稿，代码核对每个数字，人工审核后发布。' },
    category: '{name} | RXN 博客',
    article: '{title} | RXN 博客',
    lost: '未找到 | RXN 博客',
    lostText: 'rxn.gg 上没有这个页面。',
    unavailable: '暂不可用 | RXN 博客',
    previewAlt: 'RXN——所有市场，一个终端。加密货币、股票、指数、上市前、黄金、原油和外汇。永续合约全天候交易，基于 Hyperliquid 构建。',
  },
};

export default news;
