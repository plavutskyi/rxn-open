import type { Messages } from '../index.ts';

/** The smart order's words — the same keys as English's (`../en/smart.ts`). */
const smart = {
  label: '체결 방식',
  passive: '패시브',
  balanced: '균형',
  urgent: '즉시',
  risk: { mayNot: '체결 안 될 수 있음', after: '{s}초 후 시장가', now: '바로 체결' },
  line: '{risk} · RXN 수수료 {usd}',
  sum: { thin: '얇은 호가', pastCap: '넓은 스프레드' },
  thin: '호가가 너무 얇아요',
  pastCap: '스프레드가 {cap}보다 넓어요',
  noExits: '균형은 TP/SL과 위험 기준 수량을 지원하지 않아요',
  about: '세 가지 방식 안내',
  aboutText: '같은 주문을 세 가지 방식으로 체결해요. 각각 지금 호가에서 이 수량 기준으로 계산해요: 체결 가격, Hyperliquid 수수료와 RXN 수수료, 중간가 대비 총비용. 패시브: 최우선 매수호가(매도라면 최우선 매도호가)에 메이커 전용 주문 하나 — Hyperliquid 메이커 수수료. 가격이 멀어지면 체결되지 않고 기다릴 수 있어요. 균형: 체이스 — 최우선 가격에 메이커 전용으로 두고 {cap}까지 따라가요(이 페이지가 열려 있는 동안). {s}초 후 남은 수량은 시장가로, 그 가격을 넘지 않아요. 즉시: 지금 시장가 주문, 중간가에서 {slip} 이내. 비교일 뿐 조언이 아니에요: 호가는 움직여요. 선택은 이 기기에 저장돼요.',
  button: {
    way: '{coin} {way, select, reduce {축소} long {롱} other {숏}} · {fill}',
    noExits: '균형: TP/SL 불가',
  },
  allIn: '총비용 {price}',
  press: {
    STALE: '호가가 갱신되지 않아요: 주문을 둘 가격이 없어요. 갱신되면 다시 눌러 주세요.',
    MOVED: '행이 표시된 뒤 최우선 가격이 움직였어요. 확인하고 다시 눌러 주세요.',
    NO_PRICE: '아직 주문을 둘 최우선 가격이 없어요. 잠시 후 다시 눌러 주세요.',
  },
} satisfies Messages['smart'];

export default smart;
