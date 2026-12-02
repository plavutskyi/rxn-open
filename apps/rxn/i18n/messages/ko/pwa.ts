import type { Messages } from '../index.ts';

/** Words of RXN as an app and its service pages, in Korean. */
const pwa = {
  install: {
    go: 'RXN 설치',
    share: '<icon></icon> 공유를 누른 다음 홈 화면에 추가를 누르세요.',
  },
  alerts: {
    on: '알림',
    blocked: '알림 차단됨',
    allow: '브라우저 설정에서 이 사이트의 알림을 허용하세요.',
    full: '지금은 RXN을 닫았을 때 받는 알림에 자리가 없어요. RXN이 열려 있으면 알림은 계속 와요.',
    account: '이 계정은 이 네트워크에서 RXN을 닫았을 때 알림을 받는 기기 수가 이미 최대예요. 여기서 RXN이 열려 있으면 알림은 계속 와요.',
    busy: '오늘 이 네트워크에서 새 기기가 너무 많아요. RXN이 열려 있으면 알림은 계속 와요.',
  },
  bell: {
    title: '가격 알림 · {coin}',
    field: '{coin} 알림 가격',
    add: '추가',
    none: '아직 {coin} 알림이 없어요. 가격을 입력하면 현재가가 그 가격을 넘을 때 알려 드려요.',
    side: '{op, select, above {이상} other {이하}}',
    remove: '{price} {op, select, above {이상} other {이하}} 알림 삭제',
  },
  window: {
    full: '전체 화면',
    exitFull: '전체 화면 종료',
    close: '닫기',
    openWindows: '열린 블록',
    goOut: '다른 모니터에서 열기',
    backToDesk: '데스크로 돌아가기',
    confirmInWallet: '지갑에서 확인하세요',
    outTray: '다른 모니터에 있는 블록',
    bringBack: '{title} 다시 가져오기',
    loading: '불러오는 중',
    snap: '여기에 붙이기',
  },
  offline: {
    title: '연결 없음',
    retry: '다시 시도',
  },
  desktop: {
    title: 'RXN 데스크톱',
    soon: '곧 거래가 열려요',
  },
  wayBack: {
    label: '이 페이지 나가기',
    terminal: '터미널 열기',
    download: 'Windows용 RXN 받기',
    home: '홈',
  },
  aggCheck: {
    wait: '잠시만요: 로그인하는 사람이 많아 AGG가 간단한 확인을 요청해요.',
    wrongWay: 'RXN의 예측 주문창에서 여세요.',
    done: '완료. 주문창으로 돌아가세요.',
    failed: '확인 화면이 열리지 않았어요. 이 창을 닫고 다시 시도하세요.',
  },
} satisfies Messages['pwa'];

export default pwa;
