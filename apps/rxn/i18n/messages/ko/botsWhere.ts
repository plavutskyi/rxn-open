/** Where a bot runs now in Korean, from `../en/botsWhere.ts`: the same keys, the same placeholders. */
const botsWhere = {
  app: '이 컴퓨터의 RXN 앱에서 돌아가요. RXN이 거래 페이지에 있는 동안은 창을 닫아도 계속돼요.',
  tab: '이 탭이 열려 있는 동안 돌아가요.',
  window: '이 창이 열려 있는 동안 돌아가요.',
  elsewhere: '다른 탭이나 창에서 돌아가고 있어요.',
  trayOpen: 'RXN 열기',
  trayStopAll: '모든 봇 중지',
  trayQuit: 'RXN 종료',
  trayRunning: 'RXN · {n, plural, other {봇 #개 실행 중}}',
  awayTitle: '봇이 계속 돌아가요',
  awayBody: '컴퓨터가 켜져 있는 동안 RXN이 봇을 돌려요. 시계 옆 RXN 아이콘에서 열거나 종료하세요.',
  stopAllNote: '모든 봇을 즉시 멈춥니다 — 오토파일럿 실행, 복사, 그리드, Chase — 그리고 Hyperliquid의 주문과, 이 브라우저나 앱에서 RXN으로 시작한 TWAP을 취소합니다. 다른 곳에서 시작한 TWAP은 계속 돌아갑니다. 열린 포지션의 스톱은 청산할 때까지 남습니다.',
  stopAllNoteShadow: '모든 실전 봇을 즉시 멈춥니다 — 오토파일럿 실행, 복사, 그리드, Chase — 그리고 Hyperliquid의 주문과, 이 브라우저나 앱에서 RXN으로 시작한 TWAP을 취소합니다. 다른 곳에서 시작한 TWAP은 계속 돌아갑니다. 열린 포지션의 스톱은 청산할 때까지 남습니다. 섀도 봇은 계속 돌아갑니다: 각 카드에서 따로 멈추세요.',
  stopAllLine: '모든 봇을 멈추고 주문을 취소해요. 열린 포지션의 스톱은 남아요.',
  stopAllLineShadow: '모든 실전 봇을 멈추고 주문을 취소해요. 섀도 봇은 계속 돌아가요.',
  details: '자세히',
  leftGrid: '{coin} 그리드',
  leftChase: '{coin} Chase',
  leftTwaps: 'RXN에서 시작한 TWAP {n, plural, other {#개}}',
  leftTwapsUnread: 'RXN에서 시작한 TWAP (Hyperliquid가 목록을 주지 않았어요)',
  stopLeft: '아직 멈추지 않았어요: {what}. 계속 돌아가고 있을 수 있어요 — 전체 중지를 다시 누르거나 터미널에서 멈추세요.',
};

export default botsWhere;
