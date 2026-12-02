import type { Messages } from '../index.ts';

/** What each public page says of itself to a search and a preview, in Korean. */
const meta = {
  home: {
    title: 'RXN — Hyperliquid 무기한 선물 프로 터미널',
    description: '주식, 금, 원유, 외환, 암호화폐 무기한 선물을 모든 Hyperliquid 마켓에서 24시간. 클릭 전에 전체 비용을 확인하세요. 자금은 내 계정에.',
    alt: 'RXN — 모든 마켓. 하나의 터미널. 일요일에 NVDA. 새벽 3시에 BTC. NYSE 휴장 중 NVDA를 띄운 RXN 터미널: 차트, 호가창, 주문창.',
  },
  trade: {
    title: 'RXN 터미널 | Hyperliquid 무기한 선물',
    description: '모든 Hyperliquid 마켓의 실시간 차트, 호가창, 주문창, 포지션: 암호화폐, 주식, 지수, 금, 원유, 외환. 지갑 없이 바로 열어 보세요.',
    alt: 'RXN 터미널 — 모든 Hyperliquid 마켓의 무기한 선물: 암호화폐, 주식, 지수, 상장 전 기업, 금, 원유, 외환. 지갑 없이 열 수 있어요.',
    heading: 'RXN 터미널: 모든 Hyperliquid 마켓의 무기한 선물',
  },
  docs: {
    title: 'RXN 가이드 | 키, 수수료, Guard, 입금',
    description: 'RXN 작동 방식: 거래는 하되 출금은 못 하는 키, 수수료, 빌더 주소, Guard, 입금, 에이전트, 무기한 선물의 위험.',
    alt: 'RXN 가이드 — RXN 작동 방식: 키, 수수료, Guard, 입금, 무기한 선물의 위험.',
  },
  points: {
    title: 'RXN 포인트 | 시즌 1 순위',
    description: 'RXN 시즌 1 포인트: 내 포인트와 순위, 상위 지갑. RXN에서 낸 빌더 수수료 기준이에요. 포인트는 현금 가치가 없어요.',
    alt: 'RXN 포인트 — 시즌 1: RXN에서 낸 빌더 수수료로 쌓이는 포인트, 내 순위와 상위 지갑. 12주. 포인트는 현금 가치가 없어요.',
  },
  leaderboard: {
    title: 'RXN 리더보드 | 거래량·손익 상위 트레이더',
    description: 'RXN 시즌 1 상위 트레이더를 거래량과 손익으로: 이번 주, 최근 4주, 시즌 전체. Hyperliquid 공개 데이터로 집계해요.',
    alt: 'RXN 리더보드 — 시즌 1 상위 RXN 트레이더, 거래량과 손익 기준: 이번 주, 최근 4주, 시즌 전체.',
  },
  referrals: {
    title: 'RXN 추천 | RXN 수수료 25%, 매주 월요일',
    description: 'RXN 추천 링크를 공유하고, 추천한 트레이더가 낸 RXN 수수료의 25%를 첫 거래부터 12개월간 받으세요. 매주 월요일 USDC로 지급해요.',
    alt: 'RXN 추천 — 링크를 공유하면 추천한 트레이더가 낸 RXN 수수료의 25%를 첫 거래부터 12개월간 받아요. 매주 월요일 USDC로 지급.',
  },
  portfolio: {
    title: 'RXN 포트폴리오 | 내 Hyperliquid 계정',
    description: 'Hyperliquid 계정의 총 자산과 손익 추이, 잔고, 포지션, 미체결 주문, 체결 내역, 펀딩비, 입출금을 한 페이지에서. 읽기 전용이에요.',
    alt: 'RXN 포트폴리오 — 내 Hyperliquid 계정을 한 페이지에: 총 자산과 손익 추이, 잔고, 포지션, 주문, 내역. 읽기 전용.',
  },
  markets: {
    title: 'RXN 마켓 | 모든 Hyperliquid 무기한 선물',
    description: '모든 Hyperliquid 무기한 선물의 실시간 가격, 24시간 변동, 거래대금, 미결제약정, 펀딩비: 암호화폐, 주식, 지수, 원자재, 외환.',
  },
  agents: {
    title: 'RXN 에이전트 | AI 자동매매 에이전트',
    description: '트레이더가 만든 AI 트레이딩 에이전트, Hyperliquid 실제 체결로 순위를 매겨요. 내 예산으로 실행하세요. 제작자는 수익이든 손실이든 RXN 수수료의 30%를 받아요.',
    alt: 'RXN 에이전트 — 에이전트를 고르면 내 Hyperliquid 계정에서 대신 거래해요. 실제 체결로 순위를 매기고, 제작자는 수익이든 손실이든 RXN 수수료의 30%를 받아요.',
  },
  apps: {
    title: 'RXN 앱 | 웹 앱, Windows, Android',
    description: '휴대폰이나 컴퓨터에 RXN을 웹 앱으로 설치하세요. Windows·Android 앱과 Telegram 봇은 출시되는 대로 여기에 다운로드 버튼이 생겨요.',
    alt: 'RXN 앱 — 웹 앱은 지금 브라우저에서 설치할 수 있어요. Windows·Android 앱과 Telegram 봇은 곧 나와요.',
  },
} satisfies Messages['meta'];

export default meta;
