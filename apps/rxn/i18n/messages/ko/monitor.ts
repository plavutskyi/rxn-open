import type { Messages } from '../index.ts';

/** 모니터의 「Connect Telegram」, rxn.gg/portfolio: 지갑이 한 번 서명하고 봇이 채팅을 연결해요. */
const monitor = {
  title: '텔레그램 알림',
  line: 'Guard, 청산 위험, 포지션에 불리한 펀딩비를 RXN을 닫아도 채팅으로 받아요.',
  // The «i» beside the title: what the signature is, and the quiet hours.
  about: '텔레그램 알림 안내',
  connect: '텔레그램 연결',
  with: '{name}(으)로 서명',
  signs: '지갑이 메시지에 한 번만 서명해요. 거래도 수수료도 없어요.',
  quiet: '23:00~07:00 무음({zone}). Guard와 청산 알림은 항상 울려요.',
  busy: '지갑에서 확인하세요…',
  open: '텔레그램 열기',
  linked: '{address} 준비 완료. 봇을 열고 시작하면 마무리돼요.',
  plain: '서명 없이 연결',
  plainNote: '이 브라우저에 지갑이 없어요. 채팅은 알림만 받고 봇을 일시정지할 수 없어요.',
  revoke: '서명한 채팅 철회',
  revoked: '서명한 채팅 {count}개를 철회했어요. 알림은 계속 받지만 더 이상 봇을 일시정지할 수 없어요.',
  revokedNone: '이 주소에 서명으로 연결된 채팅이 없어요.',
  errors: {
    declined: '지갑에서 거절했어요.',
    silent: '지갑이 응답하지 않았어요. 다시 시도하세요.',
    noAnswer: '봇이 응답하지 않았어요. 1분 후 다시 시도하세요.',
    busy: '시도가 너무 많아요. 몇 분 후 다시 시도하세요.',
    stale: '서명이 만료됐어요. 다시 시도하세요.',
    signature: '이 서명은 이 주소의 것이 아니에요.',
    off: '여기서는 아직 텔레그램 알림이 켜지지 않았어요.',
  },
} satisfies Messages['monitor'];

export default monitor;
