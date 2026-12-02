import type { Messages } from '../index.ts';

/** Words every page shares, in Korean. */
const common = {
  notFound: {
    title: '페이지를 찾을 수 없어요 | RXN',
    heading: '페이지를 찾을 수 없어요',
    line: 'rxn.gg에 없는 주소예요. 아래에서 골라 보세요.',
    terminal: '터미널 열기',
    markets: '마켓',
    docs: '가이드',
    home: '홈',
  },
  /** A wallet's answer on the account pages. */
  wallet: {
    declined: '지갑에서 거절했어요.',
    silent: '지갑이 응답하지 않았어요.',
  },
} satisfies Messages['common'];

export default common;
