import type { Messages } from '../index.ts';

/** rxn.gg/portfolio의 수수료 집계: 최근 30일과 이번 주 요약. 사실만 보여 주고, 평가나 「더 거래하세요」는 없어요. */
const meter = {
  month: '최근 30일',
  week: '최근 7일',
  since: '{day}부터',
  volume: '거래대금',
  fees: '수수료',
  funding: '펀딩비',
  net: '순손익',
  netNote: '{funding, select, part {청산된 거래, 수수료 반영, 펀딩비 일부 반영} other {청산된 거래, 수수료와 펀딩비 반영}}',
  share: '수수료 = 평균 총 자산의 {pct} ({value})',
  perDay: '하루 거래 수',
  closed: '{n, plural, other {종료된 거래 #건}}',
  makerTaker: '메이커 · 테이커',
  ofVolume: '거래대금 비중',
  guard: 'Guard 작동',
  times: '{n, plural, other {#회}}',
  noneMonth: '최근 30일 동안 거래가 없어요.',
  noneWeek: '최근 7일 동안 거래가 없어요.',
  about: '이 수치는 이렇게 계산해요',
  about1: 'Hyperliquid 체결과 펀딩비로 계산해요. 실적 카드와 같은 수치예요. 종료된 포지션만 포함해요.',
  about2: '수수료: 무기한 선물의 모든 수수료로, Hyperliquid와 RXN 몫이에요. 거래대금: Hyperliquid 자체 수치로, 무기한 선물과 현물을 포함해요.',
  about3: '메이커: 주문이 호가창에서 기다렸다가 체결됐어요. 테이커: 호가창 가격에 바로 체결됐어요.',
  about4: 'Guard: 청산가 앞에 두는 RXN의 스탑이에요. 작동: 포지션을 종료했어요.',
  about5: '모든 수치는 불리한 쪽으로 반올림해요.',
  about6: '순손익은 청산된 거래만 계산해요. 위의 손익은 열린 포지션도 포함해요.',
} satisfies Messages['meter'];

export default meter;
