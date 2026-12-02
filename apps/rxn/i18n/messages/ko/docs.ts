import type { Messages } from '../index.ts';

/** rxn.gg/docs의 틀. 본문은 `lib/docs/content/ko.ts`. */
const docs = {
  name: "문서",
  groups: { basics: "기본", use: "RXN 사용하기", auto: "자동화와 에이전트", reference: "참고", company: "회사" },
  menu: "목차",
  menuButton: "목차",
  search: {
    label: "문서 검색",
    placeholder: "문서 검색",
    empty: "“{query}”에 대한 결과가 없습니다",
    keys: "/ 키로 검색",
    count: "{n, plural, other {결과 #개}}",
  },
  onThisPage: "이 페이지",
  prev: "이전",
  next: "다음",
  updated: "{date} 업데이트",
  readTime: "{n}분 분량",
  fallback: "이 장은 아직 {language}로 제공되지 않습니다. 영어 원문을 보여 드립니다.",
  anchor: "이 부분으로 연결",
  notes: { info: "알아 두기", warn: "위험", off: "아직 켜지지 않음" },
  stateLabel: "상태",
  states: { live: "운영 중", early: "얼리 액세스", practice: "모의 거래", building: "개발 중", planned: "계획" },
  stateHints: { live: "지금 rxn.gg에서 작동합니다", early: "첫 사용자에게 열려 있으며 바뀔 수 있습니다", practice: "모의 거래에서 가상 자금으로 작동합니다", building: "지금 만들고 있으며 아직 rxn.gg에 없습니다", planned: "모두 설명했지만 작업은 아직 시작하지 않았습니다" },
  mapEmpty: "지금 이 사이트에는 이 상태의 기능이 없습니다.",
  mapCount: "{n, plural, other {기능 #개}}",
  mapFeature: "기능",
  mapWhere: "장",
  copy: "복사",
  copied: "복사됨",
  copyLabel: "주소 복사",
  copyCommand: "명령 복사",
  copyPage: "페이지 복사",
  copyPageLabel: "이 페이지를 AI나 메모용 Markdown으로 복사",
  markdown: "Markdown",
  markdownLabel: "이 페이지를 Markdown으로 열기",
  foot: "RXN은 소프트웨어이며 투자 조언이 아닙니다. 여기의 어떤 내용도 수익을 약속하지 않습니다. 무기한 선물 거래는 예상보다 큰 손실을 낼 수 있습니다.",
} satisfies Messages['docs'];

export default docs;
