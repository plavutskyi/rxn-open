import type { Messages } from '../index.ts';

/** The points season before it opens: «soon» — no dates, no week's number, no tables. */
const season = {
  soon: '시즌 {n} · 곧 시작',
  word: '곧 시작',
  points: '시즌이 열리면 포인트는 RXN에서 낸 수수료를 따라가요.',
  leaderboard: '시즌이 열리면 RXN 트레이더의 거래량·손익 순위가 여기에 나와요.',
  meta: {
    points: {
      title: 'RXN 포인트 | 시즌 1 곧 시작',
      description: 'RXN 포인트 시즌 1이 곧 시작돼요. 포인트는 RXN에서 낸 빌더 수수료를 따라가요. 포인트는 현금 가치가 없어요.',
      alt: 'RXN 포인트 — 시즌 1, 곧 시작: 포인트는 RXN에서 낸 빌더 수수료를 따라가요. 포인트는 현금 가치가 없어요.',
    },
    leaderboard: {
      title: 'RXN 리더보드 | 시즌 1 곧 시작',
      description: 'RXN 리더보드 시즌 1이 곧 시작돼요. RXN 트레이더를 거래량과 손익으로, Hyperliquid 공개 데이터로 집계해요.',
      alt: 'RXN 리더보드 — 시즌 1, 곧 시작: RXN 트레이더를 거래량과 손익으로.',
    },
  },
} satisfies Messages['season'];

export default season;
