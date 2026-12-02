import type { Messages } from '../index.ts';

/**
 * 안전장치 문구, 한국어. 원문은 `en/safety.ts`. 한도는 막을 뿐, 약속하지 않아요.
 */
const safety = {
  group: '안전장치',
  strict: {
    label: '엄격 모드',
    hint: '한도를 넘으면 새 거래를 막아요',
  },
  trades: {
    label: '하루 거래 수',
    hint: '자정부터 새 거래 최대 횟수',
    empty: '한도 없음',
  },
  streak: {
    label: '연속 손실',
    hint: '그다음 새 거래 없이 쉬어요',
    off: '끔',
    pause: '쉬기',
    hours: '{h}시간',
  },
  honest: '한도가 손실 자체를 막지는 않아요. 슬리피지와 청산으로 스톱보다 더 잃을 수 있어요. RXN으로 보낸 주문만 막아요.',
  warns: '항상 알려줘요: 손실 뒤 더 큰 거래, 손실 중인 포지션에 추가하기.',
  glance: {
    strict: '엄격',
    trades: '하루 {n, plural, other {#번}}',
    streak: '{n, plural, other {#번}} 손실 후 쉬기',
  },
  find: {
    RISK_OVER: '위험 {risk}: 거래당 한도 {limit}보다 커요',
    RISK_OVER_MARGIN: '스톱 없음: 증거금 {risk}이 위험해요. 거래당 한도 {limit}보다 커요',
    RISK_OVER_ACCOUNT: '스톱 없음: 계좌 전체가 위험해요. 거래당 한도는 {limit}예요',
    TRADES_DAY: '오늘 거래: {limit}번 중 {n}번. 새 거래는 {when}부터',
    LOSS_STREAK: '{n, plural, other {#번}} 연속 손실: {when}까지 쉬어요',
    SIZE_UP: '방금 손실 난 거래보다 커요: {usd}, 이전 {last}',
    ADD_TO_LOSER: '손실 중인 {side, select, long {롱} other {숏}}에 추가: 지금 {usd}',
    UNREAD: '오늘 거래를 읽는 중…',
    UNREAD_POSITION: '포지션을 읽는 중…',
    UNREAD_PRICE: '주문 가격을 계산하는 중…',
  },
  held: '엄격 모드: {say}. 청산은 할 수 있어요.',
  open: '내 규칙',
  // The journal's «Make it a rule»: the period's longest run of losing trades, and the press that makes a pause of it.
  journal: {
    say: '가장 긴 연속 손실: {n, plural, other {#번}} 연속, {usd}',
    make: '규칙으로 만들기',
  },
} satisfies Messages['safety'];

export default safety;
