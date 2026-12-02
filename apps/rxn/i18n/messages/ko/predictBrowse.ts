/** 예측 쇼케이스 문구 — 영어와 키 하나하나 같게. */
const predictBrowse = {
  names: {
    draw: '무승부',
    tie: '무승부',
    other: '기타',
    none: '해당 없음',
    yes: '예',
    no: '아니요',
    over: '오버',
    under: '언더',
    up: '상승',
    down: '하락',
  },
  lines: {
    over: '오버 {line}',
    under: '언더 {line}',
    higher: '더 높음',
    lower: '더 낮음',
  },
  viewOnly: '보기 전용',
  viewOnlyTitle: '{venues}에서만 거래돼요. RXN이 그곳에서 대신 매수할 수 없어요',
  fastAll: '전체',
  embed: {
    action: '퍼가기',
    title: '이 이벤트 퍼가기',
    line: '어느 사이트나 블로그든 한 줄이면 돼요. 확률, 작은 차트, RXN 거래 버튼이 담겨요.',
    code: '파트너 코드',
    optional: '선택',
    copy: '복사',
    copied: '복사됨',
  },
  widget: {
    chance: '확률',
    week: '7일',
    ends: '{date} 종료',
    thin: '유동성 얕은 마켓',
    none: '아직 가격 없음',
    lost: '이 이벤트는 지금 RXN에 없어요.',
    down: '거래소가 응답하지 않았어요. 1분 뒤에 다시 시도해 주세요.',
    open: 'RXN에서 열기',
    sourceAgg: '{venues} · AGG 경유 · {time} UTC',
    title: '{title} — RXN 확률',
  },
};

export default predictBrowse;
