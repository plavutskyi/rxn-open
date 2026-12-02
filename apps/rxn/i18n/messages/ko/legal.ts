import type { Messages } from '../index.ts';

/** The legal pages' own words. The documents themselves: lib/legal/text/. */
const legal = {
  eyebrow: '법적 고지',
  titles: { legal: '법적 고지', terms: '이용약관', privacy: '개인정보 처리방침', risk: '위험 고지', cookies: '쿠키 정책', restricted: '제한 관할 지역', disclaimer: '면책 조항', contact: '문의' },
  desc: {
    legal: 'rxn.gg의 약관, 데이터 처리 방식, rxn.gg를 통한 거래의 위험, 그리고 팀에 연락하는 방법이에요.',
    terms: 'Hyperliquid와 다른 거래소를 위한 비수탁 인터페이스 rxn.gg의 이용약관이에요. 자금은 언제나 내 계정에 있어요.',
    privacy: 'rxn.gg가 수집하는 것과 수집하지 않는 것: 제3자 분석 없음, 쿠키 없는 방문 집계, 공개된 지갑 주소.',
    risk: '무기한 선물, 레버리지, 청산, 펀딩, HIP-3 마켓, 예측 마켓, 브리지, 에이전트와 스마트 컨트랙트의 위험이에요.',
    cookies: 'rxn.gg가 쓰는 몇 가지 쿠키와 브라우저 저장소, 각각의 용도와 삭제 방법이에요.',
    restricted: 'rxn.gg를 이용할 수 없는 곳: 제재 지역과 Hyperliquid 및 다른 거래소가 제한하는 관할 지역이에요.',
    disclaimer: 'rxn.gg의 어떤 내용도 금융·투자·법률·세무 조언이 아니에요. 표시된 내용을 믿기 전에 읽어 주세요.',
    contact: 'RXN 팀에 연락하기: 이메일, Telegram, X — 지원, 파트너, 언론, 보안, 개인정보 요청.',
  },
  hubLead: 'rxn.gg의 약관, 데이터 처리 방식, rxn.gg로 할 수 있는 일의 위험, 그리고 연락 방법이에요.',
  contents: '목차',
  points: '핵심 요약',
  updated: '최종 업데이트: {date}',
  translated: '편의를 위한 번역이에요. 효력이 있는 것은 영어 버전이에요: <en>영어로 읽기</en>.',
  englishOnly: '이 문서는 영어로 되어 있으며, 영어 버전이 효력을 가져요. <en>영어 페이지 열기</en>.',
  others: '다른 문서',
  email: '이메일',
} satisfies Messages['legal'];

export default legal;
