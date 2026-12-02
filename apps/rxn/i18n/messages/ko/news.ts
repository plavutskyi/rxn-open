/**
 * Words of rxn.gg/news, in Korean (합니다체 in page text): the list, the sections, an article's frame, the
 * author, how the desk works and its method, written whole by the server (lib/news/pages.ts). An article's own words
 * are its file's (content/news), and its translations' (content/news/ko/). The titles and descriptions for search are
 * `meta`.
 */
const news = {
  skip: '본문으로 건너뛰기',
  blog: '블로그',
  sub: '강의, 마켓, 그리고 우리가 만드는 것. 모든 수치는 데이터에서 읽습니다.',
  howWeWork: '운영 방식',
  methodology: '방법론',
  rss: 'RSS',
  sections: '섹션',
  all: '전체',
  empty: {
    title: '첫 기사가 곧 나옵니다.',
    text: '마켓 데이터를 확인하고 승인한 뒤에 게시합니다.',
  },
  // The blog's sections (lib/news/article.ts CATEGORIES): a name, and a line under it on its page.
  category: {
    news: { name: '뉴스', line: 'Hyperliquid 마켓에서 방금 일어난 일을 숫자로 전합니다.' },
    learn: { name: '알아보기', line: 'RXN과 무기한 선물의 작동 방식: 수수료, 주문, 위험, 터미널을 쉽게 설명합니다.' },
    'stocks-indices': { name: '주식·지수', line: 'Hyperliquid의 주식·지수 무기한 선물: 실적, 공시, 그리고 거래소가 문을 닫은 동안의 거래.' },
    crypto: { name: '암호화폐', line: 'Hyperliquid의 비트코인, 이더리움, 그 밖의 암호화폐를 숫자로 전합니다.' },
    'commodities-fx': { name: '금·원유·외환', line: 'Hyperliquid에서 무기한 선물로 거래되는 금, 은, 원유, 외환을 숫자로 전합니다.' },
    predictions: { name: '예측', line: 'RXN과 Hyperliquid의 예측 마켓: 어떤 마켓인지, 어떻게 정산되는지, 무엇이 거래됐는지.' },
    'rxn-updates': { name: 'RXN 업데이트', line: 'RXN 터미널의 새로운 기능과 작동 방식.' },
  },
  categoryEmpty: {
    title: '이 섹션에는 아직 기사가 없습니다.',
    text: '모든 기사는 사람이 승인한 뒤에 게시됩니다.',
  },
  chip: {
    draft: '초안 · 미승인',
    sample: '샘플 · rxn.gg에 없음',
    corrected: '정정됨',
    english: '영어 원문',
  },
  // {when}: a day and a time, «2 Nov 2026, 10:00 UTC».
  published: '{when} 게시',
  notPublished: '게시 전',
  updated: '{when} 업데이트',
  seeCorrections: '정정 내용 보기',
  corrections: '정정',
  // {ticker}: the market's ticker without the «$», «NVDA».
  trade: 'RXN에서 {ticker} 거래하기',
  tradeAny: 'RXN에서 거래하기',
  made: {
    guide: '모든 수치는 rxn.gg/docs에 나온 그대로이며, 코드로 확인했습니다.',
    data: '데이터를 바탕으로 작성했습니다. 모든 숫자는 코드로 확인했습니다.',
    approved: '게시 전에 사람이 승인했습니다.',
    notApproved: '아직 사람이 승인하지 않았습니다.',
  },
  sources: '출처',
  // {n}: whole minutes. The contents of a long article; the lessons at the top of the blog.
  minRead: '{n}분 읽기',
  onThisPage: '이 페이지에서',
  keepLearning: '계속 배우기',
  startHere: '여기서 시작',
  startHereLine: '터미널 실제 화면으로 한 단계씩.',
  latest: '최신',
  // An article read in another language: one translated, and one not yet translated (shown in English).
  // {language}: the language's own name, «한국어».
  translated: '영어 원문을 번역했습니다. 모든 숫자는 원문과 같으며, 코드로 확인했습니다.',
  readEnglish: '영어로 읽기',
  untranslated: '이 기사는 아직 {language}로 번역되지 않았습니다. 영어 원문으로 보여 드립니다.',
  breadcrumb: '이동 경로',
  author: {
    line: 'Hyperliquid 마켓을 숫자로 전합니다. 모델이 초안을 쓰고, 코드가 모든 숫자를 확인하며, 사람이 모든 기사를 승인합니다.',
    articles: '기사',
    none: '아직 기사가 없습니다.',
    noneText: '모든 기사는 사람이 승인한 뒤에 게시됩니다.',
  },
  steps: {
    title: '작동 방식',
    read: '읽기',
    readText: '코드가 Hyperliquid 공개 데이터를 읽습니다. 모델은 숫자를 추측하지 않습니다.',
    draft: '초안',
    draftText: '모델이 그 숫자로 영어 기사를 쓰고, 사이트의 언어로 번역합니다.',
    check: '확인',
    checkText: '코드가 본문과 각 번역의 모든 숫자를 데이터와 대조하고, 표현이 RXN의 원칙에 맞는지 확인합니다.',
    approve: '승인',
    approveText: '사람이 영어 기사를 읽고 승인합니다. 승인 없이는 아무것도 게시되지 않습니다.',
  },
  how: {
    sub: '모델이 초안을 씁니다. 코드가 모든 숫자를 확인합니다. 사람이 모든 기사를 승인합니다.',
    rules: '운영 원칙',
    rule1: '사실과 숫자를 출처, UTC 시간과 함께 전합니다.',
    rule2: '전망, 투자 조언, 수익 약속은 하지 않습니다.',
    rule3: '다른 매체의 기사를 옮겨 싣지 않습니다: 사실과 숫자, 그리고 최초 출처로 가는 링크만 씁니다.',
    rule4: '정정 내용은 날짜와 함께 기사 상단과 하단에 남깁니다.',
    model: '모델이 하는 일과 하지 않는 일',
    model1: '모델은 코드가 이미 읽은 숫자를 바탕으로 문장을 씁니다. 숫자가 무엇인지는 모델이 정하지 않습니다: 본문에 기사 데이터에 없는 숫자가 있으면, 그 기사는 사람에게 전달되기 전에 멈춥니다.',
    model2: '모든 기사는 게시 전에 사람이 읽으며, 수정하거나 내릴 수 있습니다. 자동으로 게시되는 것은 없습니다.',
    languages: '다른 언어',
    languages1: '모든 기사는 영어로 작성되고, 사람이 승인한 뒤 사이트의 다른 언어로 번역됩니다. 코드는 번역의 모든 숫자, 티커, 링크가 원문과 같은지 확인합니다. 통과하지 못한 번역은 표시하지 않고, 대신 영어 원문을 보여 줍니다.',
    mistakes: '오류',
    mistakes1: '잘못된 내용이 있으면 바로잡고, 무엇이 언제 바뀌었는지 기사에 밝힙니다. 변경 날짜는 게시 날짜 옆에 표시됩니다.',
  },
  method: {
    sub: '숫자의 출처와 반올림 방식.',
    data: '데이터',
    source: '출처.',
    sourceText: 'Hyperliquid 공개 API: 마켓, 가격, 캔들, 펀딩비, 미결제약정.',
    time: '시간.',
    timeText: 'UTC 기준입니다. 하루는 00:00부터 24:00 UTC까지이고, 주말은 UTC 기준 토요일과 일요일입니다.',
    volume: '거래대금.',
    volumeText: '명목 금액, 미국 달러 기준입니다. 캔들로 추정한 경우에는 기사에 밝힙니다.',
    rounding: '반올림.',
    roundingText: '유효숫자 두세 자리입니다. 기사의 모든 숫자는 출처와 함께 기사 데이터에 저장되며, 코드가 본문을 그 데이터와 대조합니다.',
    weekend: '주말·휴일 가격',
    weekendText: 'HIP-3 마켓은 24시간 거래되며, 기초자산이 상장된 거래소가 문을 닫은 동안에도 거래됩니다. 주말 가격은 개장 전까지 호가창에서 정해지므로, 기초자산 시장이 열릴 때의 가격과 차이가 날 수 있습니다.',
    dont: '하지 않는 일',
    dontText: '가격을 전망하거나 무엇을 거래하라고 권하지 않습니다. rxn.gg/news의 숫자는 표시된 시점에 Hyperliquid에서 일어난 일을 나타낼 뿐입니다.',
  },
  lost: {
    title: '찾을 수 없음',
    text: '이 기사는 rxn.gg에 없습니다.',
    all: '전체 글',
  },
  unavailable: {
    title: '곧 돌아옵니다',
    text: '지금은 블로그를 이용할 수 없습니다.',
    open: '터미널 열기',
  },
  // A search result's words for each page; {name}: a section's name.
  meta: {
    list: { title: 'RXN 블로그 | Hyperliquid 마켓을 숫자로', description: 'Hyperliquid 마켓 데이터 기사: HIP-3 주식·지수·원자재, 펀딩비, 상장, 주말 거래. 모든 숫자는 데이터에서 읽습니다.' },
    howWeWork: { title: '운영 방식 | RXN 블로그', description: 'RXN 블로그 제작 방식: 모델이 Hyperliquid 데이터로 초안을 쓰고, 코드가 모든 숫자를 확인하며, 사람이 모든 기사를 승인합니다.' },
    methodology: { title: '방법론 | RXN 블로그', description: 'RXN 블로그 숫자의 출처: Hyperliquid 공개 API, UTC 기준 하루, 명목 거래대금, 반올림, 주말 가격.' },
    author: { title: 'RXN Data Desk | RXN 블로그', description: 'RXN Data Desk는 Hyperliquid 마켓을 숫자로 전합니다. 모델이 초안을 쓰고, 코드가 모든 숫자를 확인하며, 사람이 승인합니다.' },
    category: '{name} | RXN 블로그',
    article: '{title} | RXN 블로그',
    lost: '찾을 수 없음 | RXN 블로그',
    lostText: '이 페이지는 rxn.gg에 없습니다.',
    unavailable: '이용 불가 | RXN 블로그',
    previewAlt: 'RXN — 모든 마켓. 하나의 터미널. 암호화폐, 주식, 지수, 상장 전, 금, 원유, 외환. Hyperliquid 기반 무기한 선물을 24시간 연중무휴로.',
  },
};

export default news;
