/**
 * The trader journal and the week's mirror, in this language: every key of `en/journal.ts`, the same values in
 * braces.
 */
const journal = {
  tab: '거래',
  lead: '내가 직접 한 거래, 각각 진입 시점의 시장과 함께.',
  device: '내 메모는 이 기기에만 저장돼요.',
  empty: '최근 30일 동안 직접 한 거래가 없어요.',
  more: '더 보기',
  open: '보유 중',
  capped: 'Hyperliquid는 최근 2,000건의 체결만 제공해요: 더 오래된 거래는 여기에 없어요.',
  partial: '일부 시장 데이터를 불러오지 못했어요: 해당 기록은 «읽지 못함»으로 표시돼요.',
  // The trades' results without the funding of their hours, when it could not be read.
  beforeFunding: '펀딩비 제외',
  noFunding: '일부 펀딩비를 불러오지 못했어요: 해당 거래는 수수료 차감 후, 펀딩비 제외예요. 다음 방문 때 불러와요.',
  // While the funding of the trades' hours is still being read.
  fundingReading: '펀딩비를 불러오는 중: 그때까지 결과는 수수료 차감 후예요.',
  // Builder-deployed markets: their funding is not counted in the results yet.
  hip3Funding: '다른 거래소의 일부 마켓: 수수료 차감 후, 펀딩비 제외 — Hyperliquid가 펀딩비를 모두 제공하지 않아요.',
  entry: '진입가',
  funding: '펀딩비율',
  fundingRate: '시간당 {rate}',
  trend: '추세',
  frames: {
    h1: '1시간',
    h4: '4시간',
    d1: '1일',
  },
  way: {
    up: '상승',
    down: '하락',
    flat: '횡보',
    unread: '읽지 못함',
  },
  align: {
    with: '추세 방향',
    against: '추세 역방향',
    mixed: '혼합',
    unread: '읽지 못함',
  },
  checks: {
    AGAINST_TREND: '추세 역방향',
    REENTRY_AFTER_GUARD: 'Guard 후 재진입',
    TOPUP_AFTER_LIMIT: '일일 한도 후 입금',
    OVERNIGHT: '오버나이트 보유',
  },
  plan: '계획',
  noPlan: '계획 없음',
  why: {
    trend: '추세',
    level: '가격대',
    news: '뉴스',
    other: '기타',
  },
  planLine: '{why} · 손절 {stop} · 리스크 {risk}',
  // A closed trade's result in parts: each line whole, {funding} — a number only (funded).
  result: '결과',
  resultLine: {
    funded: '손익 {pnl} · 수수료 {fees} · 펀딩비 {funding}',
    reading: '손익 {pnl} · 수수료 {fees} · 펀딩비 불러오는 중',
    unread: '손익 {pnl} · 수수료 {fees} · 펀딩비 불러오지 못함',
    hip3: '손익 {pnl} · 수수료 {fees} · 이 마켓의 펀딩비는 Hyperliquid가 모두 제공하지 않음',
  },
  news: '그 시간의 뉴스',
  noNews: '그 시간에는 뉴스가 없었어요',
  note: '내 메모',
  add: '메모 추가',
  edit: '수정',
  save: '저장',
  cancel: '취소',
  placeholder: '왜 진입했는지, 무엇을 봤는지',
  notSaved: '이 브라우저는 아무것도 저장하지 않아요: 메모는 이번 방문 동안만 남아요.',
  mirror: {
    title: '이번 주',
    with: '추세 방향',
    against: '추세 역방향',
    afterGuard: 'Guard 이후',
    kept: '계획 준수',
    broken: '계획 위반',
    mixed: '혼합',
    unread: '읽지 못함',
    closed: '종료',
    // {count}: «2» — the week's closed trades whose result is without funding.
    unfunded: '{count}건 펀딩비 제외',
    reading: '펀딩비 불러오는 중',
    planPending: '펀딩비를 불러온 뒤 표시',
    open: '보유 중',
    none: '이번 주에 종료된 거래가 없어요.',
    // What the week could not count. {count}: «2»; {date}: «Nov 10, 14:00».
    outside: '집계 안 됨: 이번 주 종료됐지만 30일 넘게 전에 또는 읽은 가장 오래된 체결 전에 연 거래 {count}건.',
    before: 'Hyperliquid는 최근 2,000건의 체결만 제공해요: 이번 주 {date} 이전은 집계되지 않았어요.',
    about: '이번 주 집계 방법',
    about1: '추세 방향: 진입 시 1시간, 4시간, 1일이 모두 거래 방향이었어요. 역방향: 셋 모두 반대. 혼합: 나머지.',
    about2: 'Guard 이후: Guard가 같은 시장과 방향을 6시간 안에 두 번 종료한 뒤 연 거래.',
    about3: '이번 주(이 기기 시계 기준 월요일~일요일)에 종료된 거래와 수수료·펀딩비를 뺀 결과.',
    about3Fees: '이번 주(이 기기 시계 기준 월요일~일요일)에 종료된 거래와 수수료를 뺀 결과. 펀딩비는 불러온 만큼만.',
    about4: '추세는 가격이 이미 움직인 길이지 예측이 아니에요.',
    // {times}: «1.5».
    about5: '계획 위반: 계획을 세우고 연 거래가 계획 크기를 넘었거나, 계획 리스크의 {times}배보다 더 잃었어요.',
  },
};

export default journal;
