import type { Messages } from '../index.ts';

/** rxn.gg/agents/connect: 내 에이전트 연결. 에이전트 키, 한도, 승인, 해지 — 용어집의 단어로. */
const connect = {
  metaTitle: '내 에이전트를 Hyperliquid에 연결 | RXN',
  metaDescription: '내 AI 에이전트를 Hyperliquid 계정에 연결하세요. 에이전트 키는 내 컴퓨터에 남고 출금은 절대 할 수 없어요. 최대 손실, 마켓, 레버리지, 기간을 정하면 에이전트 프로그램이 이를 지켜요. 키는 언제든 Hyperliquid에서 삭제할 수 있어요.',
  eyebrow: '에이전트',
  title: '내 에이전트 연결',
  sub: '에이전트는 내 Hyperliquid 계정으로 거래하고, 에이전트 프로그램이 내가 서명한 한도를 지켜요. 키는 내 컴퓨터에 남고 출금은 절대 할 수 없어요.',

  agent: {
    title: '내 에이전트',
    lead: '에이전트는 자기 컴퓨터에서 키를 만들고 이 페이지로 오는 링크를 출력해요. 여기로 오는 것은 키의 주소뿐이에요.',
    label: '에이전트 키 주소',
    placeholder: '에이전트가 출력한 0x…',
    use: '이 주소 사용',
    change: '변경',
    empty: '에이전트가 출력한 주소를 붙여 넣으세요.',
    key: '이건 개인 키예요. 어디에도 붙여 넣지 마세요. 여기에는 주소만 넣어요: 0x와 40자. 에이전트에게 새 키를 만들어 주세요.',
    keyInLink: '이 링크에 개인 키가 들어 있었어요. 그 키는 노출된 것으로 보고, 에이전트에게 새 키를 만들어 주세요.',
    bad: '주소가 아니에요: 0x와 40자여야 해요.',
    self: '내 지갑 자체의 주소예요. 에이전트에게는 자기만의 키가 필요해요.',
    check: '마지막 {n}자를 터미널이 출력한 주소와 비교하세요:',
    mine: '이 키는 내 컴퓨터에서 내가 직접 만들었어요',
    warn: '한도를 지키는 건 Hyperliquid가 아니라 에이전트 프로그램이에요. 내가 승인한 키를 가진 사람은 한도 없이 이 계정으로 거래할 수 있어요. 남이 보낸 주소는 절대 승인하지 마세요.',
    network: '이 링크는 {network}용이고, 이 사이트는 {here}에서 거래해요. {here}용 링크를 다시 만드세요.',
  },

  wallet: {
    title: '내 지갑',
    lead: '에이전트가 거래할 Hyperliquid 계정의 지갑이에요.',
  },

  approve: {
    title: '키 승인',
    lead: 'Hyperliquid의 API 페이지에서 주소를 붙여 넣고 RXN이 아닌 아무 이름(예: Claude)을 정한 뒤 승인하세요. 지갑은 한 번만 서명해요.',
    open: 'Hyperliquid 열기',
    copy: '주소 복사',
    copied: '복사됨',
    waiting: 'Hyperliquid에 표시되기를 기다리는 중…',
    check: '다시 확인',
    done: '“{name}” 이름으로 {until}까지 승인됨.',
    doneUnnamed: '이름 없이 {until}까지 승인됨.',
    doneNoEnd: '“{name}” 이름으로 승인됨.',
    slots: '계정의 이름 있는 키: {n}/{max}개.',
    full: '이름 있는 키 {max}개가 모두 사용 중이에요. Hyperliquid에서 이 키에 교체할 키의 이름을 주거나, 먼저 아래에서 하나를 삭제하세요.',
    rxnName: '이 키는 RXN이라는 이름으로 승인됐어요. 터미널 자체 키의 이름이에요. 이미 터미널의 키를 대체했고, 터미널에서 거래를 켜면 이 키가 다시 대체돼요. Hyperliquid에서 다른 이름으로 다시 승인하세요.',
  },

  limits: {
    title: '한도',
    loss: '최대 손실',
    other: '직접 입력',
    lossBad: '{min}부터 {max}까지예요.',
    markets: '마켓',
    marketsHint: '최대 {max}개. Hyperliquid 자체의 무기한 선물이에요.',
    leverage: '최대 레버리지',
    days: '기간',
    daysN: '{n, plural, other {#일}}',
    summary: '최대 손실 {loss} — 갭이나 장애 시 더 클 수 있음. 보유 최대 {held}, 레버리지 최대 {lev}배, 마켓 {markets}, {until}까지.',
    sign: '한도 서명',
    busy: '지갑을 기다리는 중…',
    fine: '지갑은 문구에만 서명해요. 아무것도 이동하지 않고 비용도 없어요.',
    needsApproval: '먼저 키를 승인하세요. 한도는 승인과 함께 끝나요.',
    fromLink: '링크에서 한도를 채웠어요. 서명하기 전에 하나씩 확인하세요.',
    refused: '여기서 고를 수 없는 값이라 링크에서 가져오지 않았어요: {what, select, loss {최대 손실} leverage {최대 레버리지} markets {마켓} other {기간}}. 대신: {value}.',
  },

  errors: {
    DECLINED: '지갑에서 거절했어요.',
    ACCOUNT: '지갑에 다른 계정이 열려 있어요. {account}(으)로 바꿔 주세요.',
    CONTRACT_SIGNER: '이 지갑은 컨트랙트로 서명해서 에이전트가 받아들이지 않아요. 계정 자체의 지갑으로 서명하세요.',
    WALLET: '지갑이 응답하지 않았어요. 다시 시도하세요.',
    RULES: '이 한도는 서명할 수 없어요. 확인 후 다시 시도하세요.',
    READ: 'Hyperliquid가 응답하지 않았어요. 다시 시도하는 중…',
  },

  done: {
    title: '에이전트에게 전달',
    lead: '서명 완료. 에이전트가 실행되는 곳에 붙여 넣으세요. 에이전트가 서명을 확인하고 저장해요.',
    command: 'RXN의 MCP 서버 사용 시',
    code: '코드',
    copy: '복사',
    copied: '복사됨',
    download: '{file} 다운로드',
    file: '또는 에이전트 컴퓨터의 ~/.rxn/mandate.json에 파일을 두세요.',
    again: '다른 한도 서명',
  },

  list: {
    title: '내 계정의 키',
    lead: '이 계정으로 거래할 수 있는 모든 키예요. 어느 키도 출금할 수 없어요.',
    empty: '아직 키가 없어요.',
    connectFirst: '지갑을 연결하면 볼 수 있어요.',
    unnamed: '이름 없음',
    mine: '이 에이전트',
    rxn: '브라우저의 RXN',
    until: '{date}까지',
    noEnd: '종료일 없음',
    revoke: 'Hyperliquid에서 삭제',
    revokeHow: 'Hyperliquid의 API 페이지에서 삭제하세요. 주소는 복사되어 있어요. 지갑은 한 번만 서명하고, 이 목록은 자동으로 업데이트돼요.',
    rxnOff: '터미널에서 끄세요.',
  },
} satisfies Messages['connect'];

export default connect;
