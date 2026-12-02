import type { Messages } from '../index.ts';

/** Words of the leaderboard, in Korean. A week's PnL is a record of the past — never a promise. */
const leaderboard = {
  title: '리더보드',
  past: '과거 실적이며, 미래를 보장하지 않아요.',
  card: {
    kicker: '시즌 {season} · {metric, select, volume {거래량} other {손익}} · {period, select, week {이번 주} month {최근 4주} other {시즌}}',
  },
  post: 'RXN {period, select, week {{week}주 차} month {최근 4주} other {시즌 {season} 누적}} {metric, select, volume {거래량 {figure}} other {손익 {figure}}}, {of}명 중 {rank}위.',
  sub: '시즌 {n} · RXN 트레이더',
  volume: '거래량',
  pnl: '손익',
  week: '주간',
  month: '월간',
  season: '시즌',
  table: '순위표',
  period: '기간',
  search: '지갑 검색 0x…',
  searchLabel: '지갑 검색',
  you: '나',
  notOn: '아직 이 순위표에 없어요',
  share: '공유',
  rank: '순위',
  trader: '트레이더',
  showMore: '더 보기',
  noMatch: '이 순위표에 일치하는 지갑이 없어요.',
  noOne: '아직 이 순위표에 아무도 없어요.',
  ranked: '{n}명 집계',
  top: '{of}명 중 상위 {shown}명',
  how: '집계 방식',
  rule1: '거래량은 RXN을 통해 거래한 금액이에요. 내 체결의 10분의 1 이상이 포인트 규칙에 걸린 주는 0으로 계산해요.',
  rule2: '손익은 주간 손익 순위 조건을 충족한 각 주의 달러 손익이에요: 계정에 $1,000, RXN 거래액 $25,000, 2일에 걸친 종료 체결 5건, 레버리지는 항상 20배 이하.',
  rule3: '월간은 시즌의 최근 4주, 시즌은 지금까지의 모든 주예요. 한 주 집계가 끝난 뒤 주 1회 업데이트돼요.',
  rule4: 'RXN 체결에 대한 Hyperliquid 공개 데이터로 집계해요.',
  notYetLine: '이번 주 RXN에서 거래하면 첫 순위표(거래량, 손익)에 올라요.',
  openTerminal: '터미널 열기',
} satisfies Messages['leaderboard'];

export default leaderboard;
