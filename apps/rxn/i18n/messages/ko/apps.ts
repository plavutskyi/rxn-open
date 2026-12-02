import type { Messages } from '../index.ts';

/** Words of rxn.gg/apps — «Get RXN», in Korean. */
const apps = {
  title: 'RXN 받기',
  sub: '거래하는 모든 화면에서 같은 터미널, 같은 계정.',
  ready: '사용 가능',
  web: {
    title: '모바일 또는 Mac 바로가기',
    line: '설치 파일 없이 iPhone, iPad, Android 홈 화면이나 Mac Dock에 rxn.gg 아이콘을 추가해 독립 창으로 실행합니다.',
  },
  ships: {
    desktop: {
      line: '독립된 창의 터미널을 여러 모니터에 걸쳐서. 지갑 서명은 그대로 브라우저에서 해요. 아직 서명 전이라 Windows가 확인을 요청할 수 있어요.',
      action: 'Windows용 다운로드',
    },
    android: {
      line: "Solana Seeker 스토어에 출시됨 — Solana Seeker 및 Android용 전체 화면 네이티브 RXN 앱.",
      action: 'Android용 다운로드',
    },
    bot: {
      line: '가격, 펀딩비, 청산 알림, /status 명령으로 보는 내 포지션, RXN에서 열리는 거래 링크.',
      action: 'Telegram에서 열기',
      actionNamed: '{bot} 열기',
    },
  },
  more: 'AI 에이전트로 거래하나요? <docs>가이드의 에이전트 항목</docs> · 아니면 바로 <terminal>터미널 열기</terminal>',
  install: {
    go: '바로가기 추가',
    installed: '이 기기에 설치됐어요. 홈 화면이나 앱 목록에서 RXN을 여세요.',
    share: '<icon></icon> <b>공유</b>를 누른 다음 <b>홈 화면에 추가</b>를 누르세요.',
    elsewhere: 'Chrome과 Edge: 주소창이나 메뉴에서 설치. Mac의 Safari: 파일 → Dock에 추가.',
    apple: 'iPhone 또는 iPad: 공유를 누른 다음 홈 화면에 추가.',
  },
} satisfies Messages['apps'];

export default apps;
