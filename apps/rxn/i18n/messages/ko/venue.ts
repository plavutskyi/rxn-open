import type { Messages } from '../index.ts';

/**
 * 최적 거래소 문구: 티켓의 시장가 탭에서, 여러 거래소에 있는 시장이면 이 규모로 시장가 진입이 총비용으로 가장 싼 곳을
 * 한 줄로 보여 주고, 그 아래 펀딩, 비교는 한 번 탭하면 열린다. 진입만 비교한다. 비교일 뿐 조언이나 약속이 아니다.
 */
const venue = {
  line: {
    cheaper: '{venue}에서 진입이 {bps} 더 저렴',
    here: '이 규모에는 여기 진입이 가장 저렴',
    hereOf: '여기 진입이 가장 저렴: {m}곳 중 {n}곳 비교',
    thinHere: '여기는 호가창이 너무 얇습니다. {venue}는 이 규모를 받아 줍니다',
    thinAll: '이 규모에는 모든 거래소의 호가창이 너무 얇습니다',
    reading: '거래소 비교 중…',
    noRate: '여기 수수료를 아직 읽지 못해 비교할 수 없습니다',
    alone: '같은 조건의 다른 거래소가 없습니다',
    staleAll: '다른 거래소의 호가창이 갱신되지 않아 비교할 수 없습니다',
    funding: '현재 펀딩: 그곳 {there}, 여기 {here}',
    fundingHere: '현재 펀딩: {here}',
  },
  why: {
    price: '더 나은 가격',
    book: '더 깊은 호가창',
    fees: '더 낮은 수수료',
    growth: '성장 모드',
  },
  fund: {
    pays: '시간당 {bps} 지불',
    gets: '시간당 {bps} 수령',
    zero: '없음',
    unknown: '아직 못 읽음',
  },
  compare: '비교',
  hide: '숨기기',
  region: '이 규모로 비교한 거래소',
  head: '{usd}, 지금 시장가 진입, 기준 가격 대비',
  headSize: '내 규모 기준',
  about: '거래소 비교 방식',
  aboutText: '각 거래소를 같은 달러 금액을 지금 시장가로 진입하는 경우로, 하나의 가격을 기준으로 계산합니다: 티켓이 열린 거래소의 오라클 가격입니다. 총비용은 호가창의 스프레드와 깊이(그 거래소 중간가 대비 슬리피지), 그곳의 Hyperliquid 수수료(HIP-3 거래소 몫과 성장 모드 포함), RXN 수수료에, 그 가격이 오라클에서 얼마나 떨어져 있는지를 더한 것입니다. {apart} 넘게 떨어진 가격은 다른 계약이고, 증거금을 다른 토큰으로 두는 거래소에서는 내 토큰이 놀게 되므로 둘 다 더 저렴하다고 하지 않습니다. 선택한 체결 방식은 참고로만 보여 주며, 비교는 시장가 주문으로 합니다. 펀딩은 각 거래소의 이번 시간 요율이며 매시간 바뀝니다. 깊이는 주문이 가져가는 쪽에 중간가 {slip} 이내로 쌓인 물량입니다. 비교일 뿐 조언이 아닙니다: 호가창, 수수료, 펀딩은 움직입니다. RXN은 주문을 옮기지 않습니다: 전환하면 시장이 바뀌고, 평소처럼 주문을 확인합니다.',
  aboutSign: '각 숫자는 기준 가격 대비 진입 비용입니다. 0보다 낮으면 그 거래소의 가격이 비용보다 더 많이 기준보다 유리하다는 뜻입니다. 수수료는 그래도 내며, 아래 줄에 얼마인지 나옵니다.',
  tag: {
    here: '여기',
    cheapest: '최저가',
    margin: '증거금 {token}',
    marginUnknown: '증거금 토큰을 아직 못 읽음',
    apart: '다른 계약 · 차이 {pct}',
  },
  anotherToken: '다른 토큰',
  fees: '수수료 {price}',
  slip: '스프레드와 깊이 {bps} · {gap}',
  slipOnly: '스프레드와 깊이 {bps}',
  thin: '호가창이 너무 얇음',
  reading: '호가창 읽는 중…',
  stale: '호가창 갱신 없음',
  noRate: '수수료를 아직 못 읽음',
  gap: {
    same: '가격이 기준과 같음',
    dearer: '가격이 {bps} 더 비쌈',
    better: '가격이 {bps} 더 유리',
  },
  wayRef: '{way}(참고): {price}',
  funding: {
    pays: '현재 펀딩: 시간당 {bps} · {usd} 지불',
    gets: '현재 펀딩: 시간당 {bps} · {usd} 수령',
    zero: '현재 펀딩: 없음',
    unknown: '펀딩을 아직 읽지 못함',
  },
  depth: {
    usd: '깊이 {usd}',
    none: '깊이 —',
  },
  switch: '전환',
  switchTo: '{venue}에서 거래',
} satisfies Messages['venue'];

export default venue;
