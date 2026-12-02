import type { Messages } from '../index.ts';

/** 한국어: 제작자 페이지 — 에이전트, 코드 버전, 실행, 수익이든 손실이든 받는 RXN 수수료 몫, 오픈 코드 표시. */
const creators = {
  metaTitle: '제작자 {who}: RXN의 AI 에이전트',
  metaDescription: '{who}의 RXN 에이전트 {n, plural, other {#개}}: 코드 버전, 실행, 그리고 수익이든 손실이든 제작자가 RXN 수수료에서 받은 몫.',
  missing: '제작자를 찾을 수 없어요',
  eyebrow: '제작자',
  sub: '이 지갑이 공개한 에이전트, 그 에이전트에 서명한 코드, 실행, 그리고 수익이든 손실이든 받는 RXN 수수료 몫이에요.',
  go: '에이전트 보기',
  build: '에이전트 만들기',
  figures: {
    agents: '에이전트',
    runs: '실행',
    running: '지금 실행 중',
    earned: '적립액(수익이든 손실이든)',
  },

  agents: {
    title: '에이전트',
    count: '{n, plural, other {에이전트 #개}}',
    runs: '{n, plural, =0 {아직 실행 없음} other {실행 #회}}',
    running: '지금 {n}건 실행 중',
    lastRun: '마지막 서명 {day}',
    earned: '수익이든 손실이든 적립 {usd}',
    withdrawn: '{day} 제공 중단',
    removed: 'RXN이 제공 중단',
    partial: '지금은 이 페이지의 일부를 읽지 못했어요: 실제보다 적게 보일 수 있어요.',
  },

  code: {
    title: '코드',
    open: '오픈 코드',
    none: '서명된 코드 없음',
    noneLine: '제작자가 코드 위치를 밝히지 않았어요.',
    commit: '커밋 {commit}',
    checkedOn: '{day} 확인',
    asOf: '{day} 기준',
    cannot: 'RXN은 실행이 이 코드를 썼는지 확인할 수 없어요: Hyperliquid 주문에는 에이전트 태그만 붙고, 주문을 낸 프로그램은 담기지 않아요.',
    versions: '{n, plural, other {버전 #개}}',
    signed: '{day} 서명',
    runs: '{n, plural, =0 {최신 버전이던 동안 서명된 실행 없음} other {최신 버전이던 동안 서명된 실행 #건}}',
    before: '코드 서명 전에 서명된 {n, plural, other {실행 #건}}',
    how: '확인 방식',
  },
  checks: {
    matches: '확인됨',
    mismatch: '불일치',
    missing: '찾을 수 없음',
    outside: '기본 브랜치에 없음',
    dropped: '브랜치에서 파일 사라짐',
    limited: 'GitHub 한도 초과',
    unread: '확인 못 함',
  },
  checkLines: {
    matches: '이 커밋은 공개되어 있고 저장소 기본 브랜치의 히스토리에 있었으며, 그 rxn-agent.json과 확인 당시 그 브랜치의 파일 모두 이 에이전트와 이 지갑을 가리켰어요.',
    mismatch: '이 커밋의 rxn-agent.json이 다른 에이전트나 다른 지갑을 가리켰어요.',
    missing: '이 주소에서 아무것도 찾지 못했어요: 저장소가 비공개이거나 옮겨졌거나 사라졌거나, GitHub가 이 저장소에서 그 커밋을 모르거나, rxn-agent.json이 루트에 없어요.',
    outside: 'rxn-agent.json은 이 에이전트와 이 지갑을 가리키지만, 커밋이 저장소 기본 브랜치의 히스토리에 없어요: 다른 브랜치나 포크에만 있을 수 있어요.',
    dropped: '이 커밋은 저장소 기본 브랜치의 히스토리에 있고 그 rxn-agent.json도 이 에이전트와 이 지갑을 가리키지만, 지금 그 브랜치의 파일은 그렇지 않아요: 지워졌거나 바뀌었거나 몇 분 전에야 푸시됐어요. 커밋만으로는 아무것도 증명되지 않아요.',
    limited: 'RXN 서버에 대한 GitHub 한도가 다 차서 이 커밋을 확인하지 못했어요. 나중에 다시 서명해 주세요.',
    unread: '저장소가 응답하지 않아 아무것도 확인하지 못했어요.',
  },

  earned: {
    title: '적립',
    line: '수익이든 손실이든 실행이 낸 RXN 수수료의 {share}: 수익의 몫이 아니라 수수료의 몫이에요. 이 에이전트를 실행하는 사람은 손실을 볼 수 있어요.',
    week: '주',
    fee: 'RXN 수수료',
    share: '제작자 몫',
    total: '보관된 모든 주',
    none: '아직 적립된 금액이 없어요: 한 주는 다음 월요일에 실행의 체결로 집계돼요.',
    paid: '받을 금액이 {min} 이상이면 추천과 같은 장부에서 매주 월요일 이 지갑으로 USDC를 보내요. 그보다 적으면 다음 주로 넘어가요. 지급 내역은 rxn.gg/agents에서 지갑 주인에게만 보여요.',
  },

  form: {
    open: '코드',
    title: '코드 위치에 서명',
    repo: '공개 GitHub 저장소',
    commit: '커밋',
    commitHint: '40자 전체 해시',
    file: '저장소 기본 브랜치에 있는 그 커밋의 루트에 이 에이전트와 내 지갑을 적은 rxn-agent.json이 있어야 하고, 그 브랜치에 계속 남아 있어야 해요:',
    sign: '서명',
    badRepo: 'GitHub 저장소를 github.com/owner/name 형식으로 적어 주세요.',
    badCommit: '커밋 전체 해시: 0–9와 a–f로 된 40자.',
    fine: '메시지에 서명할 뿐이에요. 트랜잭션도 가스비도 없어요. RXN은 그 파일을 커밋과 기본 브랜치에서 한 번씩 읽고 커밋이 그 브랜치에 있는지 GitHub에 물어볼 뿐, 실행이 어떤 코드를 썼는지는 확인할 수 없어요.',
    done: '서명 완료: {check}.',
    page: '내 제작자 페이지',
    latest: '최신: {repo}의 {commit} · {check}',
  },

  errors: {
    versions: '이 에이전트는 이미 버전 {n}개에 서명했어요: 에이전트 하나가 둘 수 있는 최대치예요.',
    notYours: '이 에이전트를 공개한 지갑만 코드 위치에 서명할 수 있어요.',
  },
} satisfies Messages['creators'];

export default creators;
