import type { Messages } from '../index.ts';

/**
 * Words of a playbook in Korean (대응 플랜): the card of a HIP-3 position before an event that can jump past a
 * 스탑 (갭), its numbers, three actions that only lower the risk, and the fact after it. Said plainly: neither a stop nor
 * the Guard protects from a gap. No promise.
 */
const playbook = {
  name: '대응 플랜',
  about: '이 대응 플랜에 대해',
  head: '{event}',
  liquidates: '{leverage}배에서 반대로 {move} 움직이면 청산됩니다',
  noLiquidation: '이 증거금에서는 청산가가 없습니다',
  guard: 'Guard {price} · {move} 거리',
  guardOff: 'Guard 꺼짐',
  stop: '스탑 {price} · {move} 거리',
  gap: '스탑과 Guard는 갭을 막지 못합니다. 가격이 그 너머로 뛰면 설정 가격에서 멀리 떨어져 체결되거나 아예 체결되지 않을 수 있습니다.',
  internal: '{from} – {until}: 주식 자체의 가격이 멈춰 있어, XYZ의 {coin}은 Hyperliquid 거래로만 움직이며 그 가격이 돌아올 때 뛸 수 있습니다.',
  within: '포지션 가치는 증거금의 {leverage}배로, 이 이벤트에 대한 RXN 권장 ≤{cap}배 이내입니다.',
  reduced: '이 이벤트에 맞춰 이미 줄였습니다. 증거금도 가치와 함께 줄어 여전히 {leverage}배이며, 더 청산해도 낮아지지 않습니다.',
  reduce: '{cap}배로 축소',
  moveStop: '스탑 당기기',
  addStop: '스탑 설정',
  keep: '그대로 두기',
  kept: '그대로 둡니다.',
  change: '변경',
  advice: '예측이 아닌 RXN의 권장: 이 이벤트 동안 최대 {cap}배. 카드는 스스로 아무것도 하지 않습니다. 모든 동작은 먼저 확인하는 주문이며, 어느 것도 포지션을 늘리지 않습니다.',
  sources: '출처: <sources></sources>. 시간은 사용자 시간대 기준입니다.',
  reduceReview: {
    title: '{coin}을 {cap}배로 축소할까요?',
    what: '{size} {coin}을 시장가로 종료합니다. 축소 전용: 포지션을 줄이기만 합니다.',
    left: '남는 수량: {size} {coin}, 가치 {value} — 현재 증거금 {margin}의 {leverage}배. 수수료 약 {fee}.',
    whole: '포지션 전체입니다: 1랏 미만이 남게 됩니다. 수수료 약 {fee}.',
    act: '축소',
  },
  stopReview: {
    title: '{coin} 스탑 이동',
    field: '스탑 가격',
    fires: '{move} 움직이면 발동합니다. 그 가격에 체결되면: 수수료 포함 {result}.',
    problem: {
      NO_PRICE: '가격을 입력하세요.',
      SIDE: '가격의 반대편입니다: 즉시 발동됩니다.',
      LOOSER: '현재 스탑({at})보다 멉니다: 여기서는 스탑을 당기기만 할 수 있습니다.',
      PAST_LIQUIDATION: '청산가({at})를 넘었습니다.',
    },
    note: '갭이 나면 스탑 가격에서 멀리 떨어져 체결되거나 아예 체결되지 않을 수 있습니다.',
    act: '스탑 이동',
  },
  after: '{kind, select, earnings {실적 발표 후} closed {재개장 후} other {{title} 후}}',
  afterOf: '{coin} · {kind, select, earnings {실적 발표 후} closed {재개장 후} other {{title} 후}}',
  jump: '{gap, select, yes {갭 발생} other {갭 없음}}: {span, select, report {실적 발표 전후} other {5분 동안}} {move} ({from} → {to}).',
  jumpUnknown: '지금은 그 시점 전후의 가격을 읽을 수 없습니다.',
  fired: {
    guard: 'Guard가 {size} {coin}을 {price}에 종료했습니다{trigger, select, yes { — {at}에 있었습니다} other {}}.',
    stop: '스탑이 {size} {coin}을 {price}에 종료했습니다{trigger, select, yes { — {at}에 있었습니다} other {}}.',
    liquidation: '청산: {size} {coin}, {price}.',
    close: '종료: {size} {coin}, {price}.',
    none: '포지션을 종료한 것이 없습니다.',
  },
  dismiss: '닫기',
  dismissOf: '{coin} 대응 플랜 닫기',
} satisfies Messages['playbook'];

export default playbook;
