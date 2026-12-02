import type { Messages } from '../index.ts';

/** The header's Live / Demo switch and the practice account it opens: the same keys as English's (`../en/demo.ts`). */
const demo = {
  label: '거래 모드',
  live: '실전',
  demo: '모의',
  title: '모의 자금 {amount}로 실시간 가격에서 거래하기',
  elsewhere: '모의 거래가 다른 탭에서 열려 있어요. 누르면 여기서 이어서 할 수 있어요',
  details: '계정 세부 정보',
  guardNone: 'Guard <b>필요 없음</b>',
} satisfies Messages['demo'];

export default demo;
